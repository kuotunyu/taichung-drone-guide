// 側欄面板的「帶入風險檢查器」按鈕分流(行政區 / 風險標記 / 官方場域共用同一個面板,
// 依 data-attribute 判斷是哪一種)。
import type { MapDataIndex, OfficialZoneProperties, RiskPointProperties } from "../dataIndex.ts";

export interface ApplyToCheckerDeps {
  panel: HTMLElement;
  index: MapDataIndex;
  onDistrict(name: string): void;
  onPoint(point: RiskPointProperties): void;
  onZone(zone: OfficialZoneProperties): void;
  onQuery(): void;
}

const APPLIED_LABEL = "已帶入檢查器";

export function bindApplyToChecker(deps: ApplyToCheckerDeps): void {
  deps.panel.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;

    const queryButton = target.closest<HTMLElement>("[data-apply-map-query]");
    if (queryButton) {
      deps.onQuery();
      queryButton.textContent = APPLIED_LABEL;
      return;
    }

    const districtButton = target.closest<HTMLElement>("[data-apply-map-district]");
    if (districtButton) {
      const name = districtButton.getAttribute("data-apply-map-district");
      if (!name) return;
      deps.onDistrict(name);
      districtButton.textContent = APPLIED_LABEL;
      return;
    }

    const pointButton = target.closest<HTMLElement>("[data-apply-map-point]");
    if (pointButton) {
      const point = deps.index.point(pointButton.getAttribute("data-apply-map-point") ?? "");
      if (!point) return;
      deps.onPoint(point);
      pointButton.textContent = APPLIED_LABEL;
      return;
    }

    const zoneButton = target.closest<HTMLElement>("[data-apply-map-zone]");
    if (zoneButton) {
      const zone = deps.index.zone(zoneButton.getAttribute("data-apply-map-zone") ?? "");
      if (!zone) return;
      deps.onZone(zone);
      zoneButton.textContent = APPLIED_LABEL;
    }
  });
}
