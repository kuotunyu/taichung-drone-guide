// 「帶入風險檢查器」:行政區 / 風險標記 / 官方場域三種來源共用面板上同一顆按鈕,
// 依 data-attribute 分流,把選到的地點帶進風險表單。
// 從 main.ts 抽出(計畫 14)。
//
// 計畫 22(A03):**不再替使用者勾環境條件。** 改前把推測結果直接寫進勾選框,而場域的推測
// 文字包含公告原文「本區禁止遙控無人機飛航活動」——514 個場域 100% 被勾「靠近人群」。
// 現在推測只產生「建議確認」,由使用者確認現場之後自己勾。
import { bindApplyToChecker } from "../controllers/applyToChecker.ts";
import type { CaaAirspaceProperties, MapDataIndex, OfficialZoneProperties } from "../dataIndex.ts";
import {
  getPrimaryDistrict,
  inferRiskFlagsFromText,
  suggestionFields,
  type RiskSuggestion,
} from "../../sections/riskChecker.ts";
import { CAA_BADGE_CLASS, RESTRICTION_BADGE_CLASS, RESTRICTION_LABELS } from "../badges.ts";
import { OFFICIAL_MAP_LINK_TEXT, ZONE_SOURCE_LINK_TEXT, zoneDisplayName } from "../hitList.ts";
import type { OfficialContext, OfficialContextEntry } from "../../types.ts";

/**
 * 計畫 22(A01):側欄目前顯示的是什麼。「帶入」時據此決定官方限制的精確度。
 *
 * - point:點地圖或 GPS 定位的結果。hits 只收**幾何命中**(座標真的落在範圍內)——
 *   低 zoom 點到的場域圖示(ClickHit.via === "icon")座標不在範圍內,不能算進「此查詢點命中」。
 * - selected:選單、搜尋、行政區點選等其他任何來源。
 *
 * 由 main.ts 維護:每一次側欄換內容都先重設成 selected,只有點座標查詢完成時才設成 point——
 * 這樣任何新的入口預設就是保守的「已選場域資訊」,不會有入口漏改而冒充座標比對(規則 20)。
 */
export type PanelSource =
  | {
      kind: "point";
      /** [lon, lat] */
      point: [number, number];
      /** 依側欄清單的排序(嚴重度 → 面積小者優先) */
      hits: { kind: "zone" | "airspace"; id: string }[];
      queriedAt: string;
      /** 同一次點位查詢的實際行政區；界外或無法辨識時為 null */
      district: string | null;
    }
  | { kind: "selected" };

export interface ApplyToCheckerDeps {
  panel: HTMLElement;
  index: MapDataIndex;
  /** 表單值變了之後由呼叫端重算風險與重繪(KPI / 結果 / 洞察) */
  onChanged(): void;
  setDistrictSelectValue(name: string): void;
  /**
   * 計畫 21(U02):把官方限制與教學分數分開保存。場域帶入時給 context,
   * 行政區與教學標記帶入時給 null——它們不是官方公告的限制。
   */
  setOfficialContext(context: OfficialContext | null): void;
  /** 計畫 22(A01):側欄目前的內容是點座標查詢還是選了某一個東西 */
  getPanelSource(): PanelSource;
  /** 官方公告的來源網址(zones-manifest 的 sourceUrl) */
  zoneSourceUrl: string;
  /** 民航局即時狀態的網址(民航局空域沒有逐筆公告頁,連到官方查詢系統) */
  officialMapUrl: string;
  /** 計畫 22(A03):推測出的環境條件只當建議,交給呼叫端畫在表單上;null = 清掉 */
  setSuggestions(suggestion: RiskSuggestion | null): void;
}

const TIMING_BY_RESTRICTION: Record<OfficialZoneProperties["restriction"], OfficialContextEntry["timing"]> = {
  prohibited: "always",
  altitude: "always",
  other: "always",
  conditional: "conditional",
  "event-restricted": "event",
};

function zoneEntry(zone: OfficialZoneProperties, sourceUrl: string): OfficialContextEntry {
  return {
    source: "zone",
    // 與側欄清單的 .hit__name 同一份組法
    label: zoneDisplayName(zone.id, zone.name),
    restriction: RESTRICTION_LABELS[zone.restriction],
    badgeClass: RESTRICTION_BADGE_CLASS[zone.restriction],
    sourceUrl,
    sourceLabel: ZONE_SOURCE_LINK_TEXT,
    timing: TIMING_BY_RESTRICTION[zone.restriction],
  };
}

function airspaceEntry(space: CaaAirspaceProperties, officialMapUrl: string): OfficialContextEntry {
  return {
    source: "airspace",
    label: space.name,
    // 與側欄清單的徽章同一份(hitList.ts 的 buildAirspaceHitItem:badgeLabel = color)
    restriction: space.color,
    badgeClass: CAA_BADGE_CLASS[space.severity],
    sourceUrl: officialMapUrl,
    sourceLabel: OFFICIAL_MAP_LINK_TEXT,
    // 民航局的紅區/黃區是常設空域;黃區的「200 呎以上」寫在名稱裡,不是時段條件
    timing: "always",
  };
}

/** 單一場域卡的官方限制；它不代表已查詢實際起降點，固定是 selected-zone。 */
export function buildZoneContext(
  zone: OfficialZoneProperties,
  _source: PanelSource,
  _index: MapDataIndex,
  urls: { zoneSourceUrl: string; officialMapUrl: string },
  now: Date = new Date(),
): OfficialContext {
  const capturedAt = now.toISOString();
  // district 與 onZone 填進表單的是同一個值(zone.district;schema 保證非空)
  return {
    precision: "selected-zone",
    entries: [zoneEntry(zone, urls.zoneSourceUrl)],
    capturedAt,
    district: zone.district,
  };
}

/**
 * 點位查詢的完整快照。只有市界內、行政區可辨識且至少一筆官方命中才能帶入；
 * 查無資料不能製造空的官方 context。
 */
export function buildPointContext(
  source: PanelSource,
  index: MapDataIndex,
  urls: { zoneSourceUrl: string; officialMapUrl: string },
): OfficialContext | null {
  if (source.kind !== "point" || !source.district) return null;
  const seen = new Set<string>();
  const entries = source.hits
    .filter((hit) => {
      const key = `${hit.kind}:${hit.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((hit) => {
      if (hit.kind === "zone") {
        const properties = index.zone(hit.id);
        return properties ? zoneEntry(properties, urls.zoneSourceUrl) : null;
      }
      const properties = index.airspace(hit.id);
      return properties ? airspaceEntry(properties, urls.officialMapUrl) : null;
    })
    .filter((entry): entry is OfficialContextEntry => entry !== null);
  if (entries.length === 0) return null;
  return {
    precision: "point",
    point: source.point,
    entries,
    capturedAt: source.queriedAt,
    district: source.district,
  };
}

/**
 * 描述「地點」的四個勾選框。換了地點,上一個地點的「靠近人群」等描述就不再適用——
 * 舊版帶入時同樣會覆寫這四個(寫成推測值),現在改成清空、再列建議。
 * 夜間與法人用途跟地點無關,不動(舊版也從不清它們)。
 */
const LOCATION_FIELDS = ["crowdInput", "buildingInput", "roadInput", "airportInput"] as const;

function checkbox(id: string): HTMLInputElement {
  return document.getElementById(id) as HTMLInputElement;
}

/**
 * 推測 → 建議。legacy 的 inferRiskFlagsFromText 一個字都不改(riskCheckerInference.test.ts 鎖著),
 * 改的是「餵它什麼」與「結果怎麼用」。previousNight 傳 false:要的是文字本身推測出什麼,
 * 不是「保留原本的夜間勾選」。
 */
export function suggestFrom(text: string, basis: string): RiskSuggestion {
  return { fields: suggestionFields(inferRiskFlagsFromText(text, false)), basis };
}

export function wireApplyToChecker(deps: ApplyToCheckerDeps): void {
  function resetLocationFields(): void {
    LOCATION_FIELDS.forEach((id) => {
      checkbox(id).checked = false;
    });
  }

  bindApplyToChecker({
    panel: deps.panel,
    index: deps.index,
    onQuery: () => {
      const context = buildPointContext(deps.getPanelSource(), deps.index, {
        zoneSourceUrl: deps.zoneSourceUrl,
        officialMapUrl: deps.officialMapUrl,
      });
      if (!context) return;
      deps.setOfficialContext(context);
      deps.setDistrictSelectValue(context.district);
      resetLocationFields();
      deps.setSuggestions(null);
      deps.onChanged();
    },
    onDistrict: (name) => {
      // 行政區不是官方公告的限制範圍,不能留著上一個場域的 context。
      // 舊版帶入行政區時不碰勾選框,這裡照舊,只清掉上一次的建議。
      deps.setOfficialContext(null);
      deps.setSuggestions(null);
      deps.setDistrictSelectValue(name);
      deps.onChanged();
    },
    onPoint: (point) => {
      // 教學標記是 demo 資料(42 筆場域 / 20 個標記),更不能冒充官方限制
      deps.setOfficialContext(null);
      const primaryDistrict = getPrimaryDistrict(point.district);
      if (primaryDistrict) deps.setDistrictSelectValue(primaryDistrict);
      resetLocationFields();
      deps.setSuggestions(
        suggestFrom(
          [point.title, point.district, point.category, point.reason].join(" "),
          `依教學標記「${point.title}」的描述推測`,
        ),
      );
      deps.onChanged();
    },
    onZone: (zone) => {
      deps.setOfficialContext(
        buildZoneContext(zone, deps.getPanelSource(), deps.index, {
          zoneSourceUrl: deps.zoneSourceUrl,
          officialMapUrl: deps.officialMapUrl,
        }),
      );
      if (zone.district) deps.setDistrictSelectValue(zone.district);
      resetLocationFields();
      // **只餵名稱與行政區,不餵公告原文**:公告原文幾乎都是「本區禁止遙控無人機飛航活動」,
      // 「活動」會讓 legacy 正規表示式推測成靠近人群(批次 0 實測 514 個場域 100% 命中)。
      deps.setSuggestions(
        suggestFrom([zone.name, zone.district].join(" "), `依場域「${zoneDisplayName(zone.id, zone.name)}」的名稱推測`),
      );
      deps.onChanged();
    },
  });
}
