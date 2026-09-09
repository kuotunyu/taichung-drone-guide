// 「帶入風險檢查器」:行政區 / 風險標記 / 官方場域三種來源共用面板上同一顆按鈕,
// 依 data-attribute 分流,把選到的東西轉成風險表單的勾選狀態。
// 從 main.ts 抽出(計畫 14)。
import { bindApplyToChecker } from "../controllers/applyToChecker.ts";
import type { MapDataIndex, OfficialZoneProperties } from "../dataIndex.ts";
import { getPrimaryDistrict, inferRiskFlagsFromText } from "../../sections/riskChecker.ts";
import { RESTRICTION_BADGE_CLASS, RESTRICTION_LABELS } from "../badges.ts";
import type { OfficialContext } from "../../types.ts";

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
  /** 官方公告的來源網址(zones-manifest 的 sourceUrl),放進 context 供結果區連出去。 */
  zoneSourceUrl: string;
}

/** 場域 properties → 並列保存的官方限制。徽章的文字與 class 在地圖端決定,
 *  sections/ 不反向依賴 map/。 */
function toOfficialContext(zone: OfficialZoneProperties, sourceUrl: string): OfficialContext {
  return {
    source: "zone",
    // 與側欄清單的 .hit__name 同一份組法(hitList.ts 的 buildZoneHitItem)
    label: `${zone.id} ${zone.name}`,
    restriction: RESTRICTION_LABELS[zone.restriction],
    badgeClass: RESTRICTION_BADGE_CLASS[zone.restriction],
    precision: "selected-zone",
    sourceUrl,
    capturedAt: new Date().toISOString(),
  };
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
      deps.setOfficialContext(toOfficialContext(zone, deps.zoneSourceUrl));
      if (zone.district) deps.setDistrictSelectValue(zone.district);
      applyInferredFlags([zone.name, zone.district, zone.restrictionText].join(" "));
    },
  });
}
