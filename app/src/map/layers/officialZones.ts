// 官方 515 處禁限飛區圖層(Phase A7)。取代 legacy 完全沒有的功能——舊站只有 20 個手繪風險標記,
// 從未呈現官方公告的完整禁限區範圍。資料來自 pipeline B0–B4(真實 PDF 解析,非樣本),
// 依 schema.ts 的 officialZoneCollectionSchema 契約直接消費,零轉換。
import type maplibregl from "maplibre-gl";
import type { OfficialZoneCollection } from "../../data/schema.ts";

export const OFFICIAL_ZONES_SOURCE_ID = "official-zones";
export const OFFICIAL_ZONES_FILL_LAYER_ID = "official-zones-fill";
export const OFFICIAL_ZONES_LINE_LAYER_ID = "official-zones-line";
export const OFFICIAL_ZONES_PROMOTE_ID = "id";

// 禁止=紅、限高/有條件=琥珀、其他=灰——與 A6 風險標記的 危險/警示 語意呼應,但這裡是
// 官方法律效力分類(restriction),不是教學推估的風險等級,顏色故意選用不同飽和度以區隔。
const COLOR_PROHIBITED = "#c63e35";
const COLOR_ALTITUDE = "#bd770f";
const COLOR_CONDITIONAL = "#bd770f";
const COLOR_OTHER = "#7a8785";

export function addOfficialZonesLayers(map: maplibregl.Map, data: OfficialZoneCollection): void {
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
      "fill-color": [
        "match",
        ["get", "restriction"],
        "prohibited",
        COLOR_PROHIBITED,
        "altitude",
        COLOR_ALTITUDE,
        "conditional",
        COLOR_CONDITIONAL,
        COLOR_OTHER,
      ],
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
      "line-color": [
        "match",
        ["get", "restriction"],
        "prohibited",
        COLOR_PROHIBITED,
        "altitude",
        COLOR_ALTITUDE,
        "conditional",
        COLOR_CONDITIONAL,
        COLOR_OTHER,
      ],
      "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 2.5, 1],
    },
  });
}
