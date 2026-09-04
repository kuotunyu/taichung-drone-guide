// 20 個風險標記圖層:依風險等級分色的 circle layer,支援等級篩選(setFilter)。
// 取代 legacy mapMarkerLayer 的 SVG circle + text 手繪標記。
import type maplibregl from "maplibre-gl";
import type { RiskPointCollection } from "../../data/schema.ts";

export const MARKERS_SOURCE_ID = "risk-points";
export const MARKERS_LAYER_ID = "risk-points-circle";
export const MARKERS_PROMOTE_ID = "id";

// 與 badgeClass()(core/utils.ts)的 danger/high/medium/low 語意配色一致
const COLOR_EXTREME = "#c63e35";
const COLOR_HIGH = "#bd770f";
const COLOR_MEDIUM = "#008b7a";
const COLOR_LOW = "#546461";

export function addMarkersLayer(map: maplibregl.Map, data: RiskPointCollection): void {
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
      "circle-color": [
        "match",
        ["get", "level"],
        "極高",
        COLOR_EXTREME,
        "高",
        COLOR_HIGH,
        "中",
        COLOR_MEDIUM,
        COLOR_LOW,
      ],
      "circle-stroke-width": ["case", ["boolean", ["feature-state", "selected"], false], 3, 1.5],
      "circle-stroke-color": "#ffffff",
    },
  });
}

/** 等級篩選(all/極高/高/中)對應 legacy data-map-level 按鈕群。 */
export function applyLevelFilter(map: maplibregl.Map, level: string): void {
  map.setFilter(MARKERS_LAYER_ID, level === "all" ? null : ["==", ["get", "level"], level]);
}
