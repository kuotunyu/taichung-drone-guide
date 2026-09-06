// 選取 → 面板 HTML 的對應表。從 main.ts 抽出(計畫 14)。
//
// 這些都是純函式:給一個 id / 名稱,回一段 HTML 或 null(查不到就回 null,由
// selectionCoordinator 決定要不要退回「尚未選取」面板)。抽出來之後 mountMap 那邊
// 只剩「把索引與 metadata 交給誰」,不必再夾著 50 行的 HTML 組裝邏輯。
import type { DemoZone } from "../../types.ts";
import type { MapDataIndex } from "../dataIndex.ts";
import type { SelectionRenderers } from "../selectionCoordinator.ts";
import {
  buildCaaAirspacePanel,
  buildDistrictPanel,
  buildNoSelectionPanel,
  buildOfficialZonePanel,
  buildRiskPointPanel,
} from "../panel.ts";

export interface PanelRendererDeps {
  index: MapDataIndex;
  demoZones: DemoZone[];
  filterZones(zones: DemoZone[], filters: { district: string; zoneType: string; riskLevel: string }): DemoZone[];
  zoneSourceUrl: string;
  officialMapUrl: string;
  /** 函式而非字串:manifest 可能比地圖晚到,每次取用都要看當下的值 */
  zoneCountPhrase(): string;
}

export function createPanelRenderers(deps: PanelRendererDeps): SelectionRenderers {
  return {
    district: (name) => {
      const district = deps.index.district(name);
      if (!district) return null;
      const relatedZones = deps.filterZones(deps.demoZones, { district: name, zoneType: "", riskLevel: "" });
      return buildDistrictPanel(name, district.group, relatedZones);
    },
    point: (id) => {
      const point = deps.index.point(id);
      return point ? buildRiskPointPanel(point) : null;
    },
    zone: (id) => {
      const zone = deps.index.zone(id);
      return zone
        ? buildOfficialZonePanel(zone, deps.zoneSourceUrl, deps.officialMapUrl, deps.zoneCountPhrase())
        : null;
    },
    airspace: (name) => {
      const airspace = deps.index.airspace(name);
      return airspace ? buildCaaAirspacePanel(airspace, deps.officialMapUrl) : null;
    },
    none: buildNoSelectionPanel,
  };
}
