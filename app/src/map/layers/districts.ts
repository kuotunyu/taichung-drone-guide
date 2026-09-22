// 29 區行政區界圖層:fill(hover/selected 用 feature-state 變色)+ line(界線)+ label(區名)。
// 取代 legacy 手繪 mapDistrictLayer/mapDistrictLabelLayer 的 SVG path。
import type * as maplibregl from "maplibre-gl";
import type { MapPalette } from "../palette.ts";
import type { DistrictCollection } from "../../data/schema.ts";

export const DISTRICTS_SOURCE_ID = "districts";
export const DISTRICTS_FILL_LAYER_ID = "districts-fill";
export const DISTRICTS_LINE_LAYER_ID = "districts-line";
export const DISTRICTS_LABEL_LAYER_ID = "districts-label";

/** feature-state 依 code(properties.code)識別,而非 GeoJSON 頂層 id(pipeline 輸出未附加 id)。 */
export const DISTRICTS_PROMOTE_ID = "code";

/** 行政區填色:selected / hover / 平常三態。抽出來讓主題重繪與初始化用同一份。 */
export function districtFillColorExpression(palette: MapPalette): unknown {
  return [
    "case",
    ["boolean", ["feature-state", "selected"], false],
    palette.district.selected,
    ["boolean", ["feature-state", "hover"], false],
    palette.district.hover,
    palette.district.hover,
  ];
}

export function addDistrictsLayers(
  map: maplibregl.Map,
  data: DistrictCollection,
  palette: MapPalette,
): void {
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
      "fill-color": districtFillColorExpression(palette) as never,
      // 減噪(規格 §6):行政區底色平常不畫(0)——它蓋滿全市,任何底色都會壓過
      // 真正要看的禁限飛範圍;hover 與選取時才出現。
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        0.2,
        ["boolean", ["feature-state", "hover"], false],
        0.06,
        0,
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
        palette.district.selected,
        palette.district.line,
      ],
      "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 2, 0.8],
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
      // 舊版寫死近黑色,深色模式下 29 個區名幾乎看不見
      "text-color": palette.district.label,
      "text-halo-color": palette.district.labelHalo,
      "text-halo-width": 1.2,
    },
  });
}
