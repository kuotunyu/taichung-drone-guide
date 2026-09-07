// 選取 → 面板內容的對應表。從 main.ts 抽出(計畫 14);計畫 18 起輸出「標題 + 清單 body」。
// 純函式:給 id / 名稱 / 命中陣列,回 PanelContent 或 null(查不到就回 null,由
// selectionCoordinator 決定要不要退回「尚未選取」)。
//
// 為什麼單選也走清單:下拉、搜尋、點擊三條路徑以前各自組一份不同的 HTML,同一個場域
// 從不同入口進來長得不一樣。現在單選就是「只有一項的清單」,三條路徑輸出一致。
import type { DemoZone } from "../../types.ts";
import type { MapDataIndex } from "../dataIndex.ts";
import {
  buildAirspaceHitItem,
  buildHitListHtml,
  buildMarkerHitItem,
  buildZoneHitItem,
  type HitListItem,
} from "../hitList.ts";
import { buildDistrictPanel } from "../panel.ts";
import type { PanelContent, SelectionRenderers } from "../selectionCoordinator.ts";

export interface PanelRendererDeps {
  index: MapDataIndex;
  demoZones: DemoZone[];
  filterZones(zones: DemoZone[], filters: { district: string; zoneType: string; riskLevel: string }): DemoZone[];
  zoneSourceUrl: string;
  officialMapUrl: string;
  /** 民航局圖層沒載入時,清單頂端要有「未能比對」(規格 §5.2、ROADMAP 規則 5) */
  hasCaaLayer: boolean;
}

export function createPanelRenderers(deps: PanelRendererDeps): SelectionRenderers {
  const listOptions = { caaUnavailable: !deps.hasCaaLayer };

  function zoneItem(id: string): HitListItem | null {
    const zone = deps.index.zone(id);
    const meta = deps.index.zoneMeta(id);
    return zone && meta ? buildZoneHitItem(zone, meta, deps.zoneSourceUrl, deps.officialMapUrl) : null;
  }
  function airspaceItem(name: string): HitListItem | null {
    const airspace = deps.index.airspace(name);
    const meta = deps.index.airspaceMeta(name);
    return airspace && meta ? buildAirspaceHitItem(airspace, meta, deps.officialMapUrl) : null;
  }
  function markerItem(id: string): HitListItem | null {
    const point = deps.index.point(id);
    return point ? buildMarkerHitItem(point) : null;
  }
  function single(item: HitListItem | null, subtitle: string | null = null): PanelContent | null {
    return item ? { kind: "content", title: item.name, subtitle, body: buildHitListHtml([item], listOptions) } : null;
  }

  return {
    district: (name) => {
      const district = deps.index.district(name);
      if (!district) return null;
      const relatedZones = deps.filterZones(deps.demoZones, { district: name, zoneType: "", riskLevel: "" });
      return { kind: "content", title: name, body: buildDistrictPanel(name, district.group, relatedZones) };
    },
    point: (id) => single(markerItem(id)),
    zone: (id) => single(zoneItem(id)),
    airspace: (name) => single(airspaceItem(name)),
    hits: (hits, district) => {
      const items = hits
        .map((hit) =>
          hit.kind === "zone" ? zoneItem(hit.id) : hit.kind === "airspace" ? airspaceItem(hit.id) : markerItem(hit.id),
        )
        .filter((item): item is HitListItem => item !== null);
      const first = items[0];
      if (!first) return null;
      return { kind: "content", title: first.name, subtitle: district, body: buildHitListHtml(items, listOptions) };
    },
    none: () => ({ kind: "empty" }),
  };
}
