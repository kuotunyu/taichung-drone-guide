// 「帶入風險檢查器」:行政區 / 風險標記 / 官方場域三種來源共用面板上同一顆按鈕,
// 依 data-attribute 分流,把選到的東西轉成風險表單的勾選狀態。
// 從 main.ts 抽出(計畫 14)。
import { bindApplyToChecker } from "../controllers/applyToChecker.ts";
import type { CaaAirspaceProperties, MapDataIndex, OfficialZoneProperties } from "../dataIndex.ts";
import { getPrimaryDistrict, inferRiskFlagsFromText } from "../../sections/riskChecker.ts";
import { CAA_BADGE_CLASS, RESTRICTION_BADGE_CLASS, RESTRICTION_LABELS } from "../badges.ts";
import { OFFICIAL_MAP_LINK_TEXT, ZONE_SOURCE_LINK_TEXT } from "../hitList.ts";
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
    // 與側欄清單的 .hit__name 同一份組法(hitList.ts 的 buildZoneHitItem)
    label: `${zone.id} ${zone.name}`,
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

/**
 * 場域帶入時的官方限制。只有當「側欄是點座標查詢,而且被帶入的場域就在那次的幾何命中裡」
 * 才用 point 精確度並帶上全部命中;其他情況(選單、搜尋、點到圖示)一律是 selected-zone。
 */
export function buildZoneContext(
  zone: OfficialZoneProperties,
  source: PanelSource,
  index: MapDataIndex,
  urls: { zoneSourceUrl: string; officialMapUrl: string },
  now: Date = new Date(),
): OfficialContext {
  const capturedAt = now.toISOString();
  if (source.kind === "point" && source.hits.some((hit) => hit.kind === "zone" && hit.id === zone.id)) {
    const entries = source.hits
      .map((hit) => {
        if (hit.kind === "zone") {
          const properties = index.zone(hit.id);
          return properties ? zoneEntry(properties, urls.zoneSourceUrl) : null;
        }
        const properties = index.airspace(hit.id);
        return properties ? airspaceEntry(properties, urls.officialMapUrl) : null;
      })
      .filter((entry): entry is OfficialContextEntry => entry !== null);
    return { precision: "point", point: source.point, entries, capturedAt: source.queriedAt };
  }
  return { precision: "selected-zone", entries: [zoneEntry(zone, urls.zoneSourceUrl)], capturedAt };
}

function checkbox(id: string): HTMLInputElement {
  return document.getElementById(id) as HTMLInputElement;
}

export function wireApplyToChecker(deps: ApplyToCheckerDeps): void {
  function applyInferredFlags(inferenceText: string): void {
    const nightInput = checkbox("nightInput");
    const flags = inferRiskFlagsFromText(inferenceText, nightInput.checked);
    checkbox("airportInput").checked = flags.nearAirport;
    checkbox("crowdInput").checked = flags.nearCrowd;
    checkbox("roadInput").checked = flags.nearRoad;
    checkbox("buildingInput").checked = flags.nearBuilding;
    nightInput.checked = flags.isNight;
    deps.onChanged();
  }

  bindApplyToChecker({
    panel: deps.panel,
    index: deps.index,
    onDistrict: (name) => {
      // 行政區不是官方公告的限制範圍,不能留著上一個場域的 context
      deps.setOfficialContext(null);
      deps.setDistrictSelectValue(name);
      deps.onChanged();
    },
    onPoint: (point) => {
      // 教學標記是 demo 資料(42 筆場域 / 20 個標記),更不能冒充官方限制
      deps.setOfficialContext(null);
      const primaryDistrict = getPrimaryDistrict(point.district);
      if (primaryDistrict) deps.setDistrictSelectValue(primaryDistrict);
      applyInferredFlags([point.title, point.district, point.category, point.reason].join(" "));
    },
    onZone: (zone) => {
      deps.setOfficialContext(
        buildZoneContext(zone, deps.getPanelSource(), deps.index, {
          zoneSourceUrl: deps.zoneSourceUrl,
          officialMapUrl: deps.officialMapUrl,
        }),
      );
      if (zone.district) deps.setDistrictSelectValue(zone.district);
      applyInferredFlags([zone.name, zone.district, zone.restrictionText].join(" "));
    },
  });
}
