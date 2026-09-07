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
      // 黃區(200 呎以上限高)涵蓋 22 個區、bbox 480 km²:填色會塗掉半張地圖,
      // 平常只留虛線(0),hover 才淡淡帶出,選到才填(規格 §6)。紅區維持有填色但降到 0.12。
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        ["match", ["get", "severity"], "altitude", 0.2, 0.3],
        ["boolean", ["feature-state", "hover"], false],
        ["match", ["get", "severity"], "altitude", 0.08, 0.2],
        ["match", ["get", "severity"], "altitude", 0, 0.12],
      ],
    },
  });

  map.addLayer({
    id: CAA_AIRSPACE_LINE_LAYER_ID,
    type: "line",
    source: CAA_AIRSPACE_SOURCE_ID,
    paint: {
      "line-color": caaColorExpression(palette) as never,
      "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 2.5, 1.5],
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
