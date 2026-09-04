// 交通部民航局空域圖層。
//
// 這一層補的是專案原本宣稱「無法取得」的資料:市府公告的 517 處明文不含禁航區、限航區
// 及機場/飛行場四周範圍。站在清泉崗跑道旁,只比對市府圖層會回「未落在公告範圍內」,
// 而那裡的罰則是 30 萬至 150 萬。資料來自 pipeline/fetch_caa.py + assemble_caa.py,
// 直接查民航局 dronegis 的公開 ArcGIS FeatureServer。
//
// 視覺上刻意與市府圖層區隔:色系更「燙」(洋紅/橙),外框用虛線,
// 讓使用者一眼看出這是另一個主管機關、另一個罰則級距的範圍。
import type maplibregl from "maplibre-gl";
import type { CaaAirspaceCollection } from "../../data/schema.ts";
import type { MapPalette } from "../palette.ts";

export const CAA_AIRSPACE_SOURCE_ID = "caa-airspace";
export const CAA_AIRSPACE_FILL_LAYER_ID = "caa-airspace-fill";
export const CAA_AIRSPACE_LINE_LAYER_ID = "caa-airspace-line";
export const CAA_AIRSPACE_PROMOTE_ID = "name";

export function caaColorExpression(palette: MapPalette): unknown {
  return [
    "match",
    ["get", "severity"],
    "prohibited",
    palette.caa.prohibited,
    "altitude",
    palette.caa.altitude,
    palette.caa.other,
  ];
}

export function addCaaAirspaceLayers(
  map: maplibregl.Map,
  data: CaaAirspaceCollection,
  palette: MapPalette,
): void {
  map.addSource(CAA_AIRSPACE_SOURCE_ID, {
    type: "geojson",
    data: data as unknown as GeoJSON.FeatureCollection,
    promoteId: CAA_AIRSPACE_PROMOTE_ID,
  });

  map.addLayer({
    id: CAA_AIRSPACE_FILL_LAYER_ID,
    type: "fill",
    source: CAA_AIRSPACE_SOURCE_ID,
    paint: {
      "fill-color": caaColorExpression(palette) as never,
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        0.5,
        ["boolean", ["feature-state", "hover"], false],
        0.36,
        0.2,
      ],
    },
  });

  map.addLayer({
    id: CAA_AIRSPACE_LINE_LAYER_ID,
    type: "line",
    source: CAA_AIRSPACE_SOURCE_ID,
    paint: {
      "line-color": caaColorExpression(palette) as never,
      "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 3, 1.8],
      // 虛線是與市府圖層(實線)最直接的區別,即使色盲使用者也分得出兩層
      "line-dasharray": [2, 1.5],
    },
  });
}

export function repaintCaaAirspaceLayers(map: maplibregl.Map, palette: MapPalette): void {
  if (!map.getLayer(CAA_AIRSPACE_FILL_LAYER_ID)) return;
  map.setPaintProperty(CAA_AIRSPACE_FILL_LAYER_ID, "fill-color", caaColorExpression(palette) as never);
  map.setPaintProperty(CAA_AIRSPACE_LINE_LAYER_ID, "line-color", caaColorExpression(palette) as never);
}
