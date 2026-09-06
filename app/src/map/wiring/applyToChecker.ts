// 「帶入風險檢查器」:行政區 / 風險標記 / 官方場域三種來源共用面板上同一顆按鈕,
// 依 data-attribute 分流,把選到的東西轉成風險表單的勾選狀態。
// 從 main.ts 抽出(計畫 14)。
import { bindApplyToChecker } from "../controllers/applyToChecker.ts";
import type { MapDataIndex } from "../dataIndex.ts";
import { getPrimaryDistrict, inferRiskFlagsFromText } from "../../sections/riskChecker.ts";

export interface ApplyToCheckerDeps {
  panel: HTMLElement;
  index: MapDataIndex;
  /** 表單值變了之後由呼叫端重算風險與重繪(KPI / 結果 / 洞察) */
  onChanged(): void;
  setDistrictSelectValue(name: string): void;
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
      deps.setDistrictSelectValue(name);
      deps.onChanged();
    },
    onPoint: (point) => {
      const primaryDistrict = getPrimaryDistrict(point.district);
      if (primaryDistrict) deps.setDistrictSelectValue(primaryDistrict);
      applyInferredFlags([point.title, point.district, point.category, point.reason].join(" "));
    },
    onZone: (zone) => {
      if (zone.district) deps.setDistrictSelectValue(zone.district);
      applyInferredFlags([zone.name, zone.district, zone.restrictionText].join(" "));
    },
  });
}
