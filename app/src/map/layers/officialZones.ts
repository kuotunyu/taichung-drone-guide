// 臺中市政府公告禁限飛區圖層(Phase A7)。取代 legacy 完全沒有的功能——舊站只有 20 個手繪
// 風險標記,從未呈現官方公告的完整禁限區範圍。資料來自 pipeline(真實 PDF 解析,非樣本),
// 依 schema.ts 的 officialZoneCollectionSchema 契約直接消費,零轉換。處數不寫死在這裡:
// 一律由 zones-manifest.json 決定。
import type maplibregl from "maplibre-gl";
import type { OfficialZoneCollection } from "../../data/schema.ts";
import type { MapPalette } from "../palette.ts";

export const OFFICIAL_ZONES_SOURCE_ID = "official-zones";
export const OFFICIAL_ZONES_FILL_LAYER_ID = "official-zones-fill";
export const OFFICIAL_ZONES_LINE_LAYER_ID = "official-zones-line";
export const OFFICIAL_ZONES_PROMOTE_ID = "id";

// 五種官方法律分類各有自己的顏色,取自 map/palette.ts(含深色變體)。
// 舊版把 altitude 與 conditional 設成同一個 hex,卻在註解裡宣稱兩者有區隔——
// 現在 conditional 是藍綠、event-restricted 是紫,實際上分得開。
export function zoneColorExpression(palette: MapPalette): unknown {
  return [
    "match",
    ["get", "restriction"],
    "prohibited",
    palette.official.prohibited,
    "altitude",
    palette.official.altitude,
    "conditional",
    palette.official.conditional,
    "event-restricted",
    palette.official.eventRestricted,
    palette.official.other,
  ];
}

export function addOfficialZonesLayers(
  map: maplibregl.Map,
  data: OfficialZoneCollection,
  palette: MapPalette,
): void {
  map.addSource(OFFICIAL_ZONES_SOURCE_ID, {
    type: "geojson",
    data: data as unknown as GeoJSON.FeatureCollection,
    promoteId: OFFICIAL_ZONES_PROMOTE_ID,
  });

  map.addLayer({
    id: OFFICIAL_ZONES_FILL_LAYER_ID,
    type: "fill",
    source: OFFICIAL_ZONES_SOURCE_ID,
    paint: {
      "fill-color": zoneColorExpression(palette) as never,
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        0.55,
        ["boolean", ["feature-state", "hover"], false],
        0.4,
        0.22,
      ],
    },
  });

  map.addLayer({
    id: OFFICIAL_ZONES_LINE_LAYER_ID,
    type: "line",
    source: OFFICIAL_ZONES_SOURCE_ID,
    paint: {
      "line-color": zoneColorExpression(palette) as never,
      "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 2.5, 1],
    },
  });
}
