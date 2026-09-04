// 29 區行政區界圖層:fill(hover/selected 用 feature-state 變色)+ line(界線)+ label(區名)。
// 取代 legacy 手繪 mapDistrictLayer/mapDistrictLabelLayer 的 SVG path。
import type maplibregl from "maplibre-gl";
import type { DistrictCollection } from "../../data/schema.ts";

export const DISTRICTS_SOURCE_ID = "districts";
export const DISTRICTS_FILL_LAYER_ID = "districts-fill";
export const DISTRICTS_LINE_LAYER_ID = "districts-line";
export const DISTRICTS_LABEL_LAYER_ID = "districts-label";

/** feature-state 依 code(properties.code)識別,而非 GeoJSON 頂層 id(pipeline 輸出未附加 id)。 */
export const DISTRICTS_PROMOTE_ID = "code";

export function addDistrictsLayers(map: maplibregl.Map, data: DistrictCollection): void {
  map.addSource(DISTRICTS_SOURCE_ID, {
    type: "geojson",
    data: data as unknown as GeoJSON.FeatureCollection,
    promoteId: DISTRICTS_PROMOTE_ID,
  });

  map.addLayer({
    id: DISTRICTS_FILL_LAYER_ID,
    type: "fill",
    source: DISTRICTS_SOURCE_ID,
    paint: {
      "fill-color": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        "#008b7a",
        ["boolean", ["feature-state", "hover"], false],
        "#42d9bd",
        "#42d9bd",
      ],
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        0.45,
        ["boolean", ["feature-state", "hover"], false],
        0.28,
        0.08,
      ],
    },
  });

  map.addLayer({
    id: DISTRICTS_LINE_LAYER_ID,
    type: "line",
    source: DISTRICTS_SOURCE_ID,
    paint: {
      "line-color": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        "#008b7a",
        "#496164",
      ],
      "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 2.5, 1],
    },
  });

  map.addLayer({
    id: DISTRICTS_LABEL_LAYER_ID,
    type: "symbol",
    source: DISTRICTS_SOURCE_ID,
    layout: {
      "text-field": ["get", "name"],
      "text-size": 12,
      "text-font": ["Noto Sans Regular"],
    },
    paint: {
      "text-color": "#101918",
      "text-halo-color": "#ffffff",
      "text-halo-width": 1.2,
    },
  });
}
