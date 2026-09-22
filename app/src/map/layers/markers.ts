// 20 個風險標記圖層:依風險等級分色的 circle layer,支援等級篩選(setFilter)。
// 取代 legacy mapMarkerLayer 的 SVG circle + text 手繪標記。
import type * as maplibregl from "maplibre-gl";
import type { RiskPointCollection } from "../../data/schema.ts";
import type { MapPalette } from "../palette.ts";

export const MARKERS_SOURCE_ID = "risk-points";
export const MARKERS_LAYER_ID = "risk-points-circle";
export const MARKERS_PROMOTE_ID = "id";

// 這 20 個標記是**教學示意**,不是官方法律範圍。舊版用的紅色與官方禁飛區完全相同
// (兩邊都是 #c63e35),使用者無從分辨哪個有法律效力。現在改用石板藍單一色系、
// 以深淺表示等級,把紅色留給真正有罰則的官方圖層。
export function markerColorExpression(palette: MapPalette): unknown {
  return [
    "match",
    ["get", "level"],
    "極高",
    palette.marker.extreme,
    "高",
    palette.marker.high,
    "中",
    palette.marker.medium,
    palette.marker.low,
  ];
}

export function addMarkersLayer(
  map: maplibregl.Map,
  data: RiskPointCollection,
  palette: MapPalette,
): void {
  map.addSource(MARKERS_SOURCE_ID, {
    type: "geojson",
    data: data as unknown as GeoJSON.FeatureCollection,
    promoteId: MARKERS_PROMOTE_ID,
  });

  map.addLayer({
    id: MARKERS_LAYER_ID,
    type: "circle",
    source: MARKERS_SOURCE_ID,
    paint: {
      "circle-radius": ["case", ["boolean", ["feature-state", "selected"], false], 10, 7],
      "circle-color": markerColorExpression(palette) as never,
      "circle-stroke-width": ["case", ["boolean", ["feature-state", "selected"], false], 3, 1.5],
      "circle-stroke-color": palette.marker.stroke,
    },
  });
}

/** 等級篩選(all/極高/高/中)對應 legacy data-map-level 按鈕群。 */
export function applyLevelFilter(map: maplibregl.Map, level: string): void {
  map.setFilter(MARKERS_LAYER_ID, level === "all" ? null : ["==", ["get", "level"], level]);
}
