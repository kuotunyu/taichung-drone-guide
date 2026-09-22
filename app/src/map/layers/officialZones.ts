// 臺中市政府公告禁限飛區圖層(Phase A7;計畫 18 減噪)。資料來自 pipeline(真實 PDF 解析),
// 依 schema.ts 的 officialZoneCollectionSchema 契約直接消費。處數不寫死:一律由 manifest 決定。
//
// 減噪(規格 §6):實測交付資料 514 個圖徵,bbox 面積中位數 0.020 km²、70% 小於 0.1 km²,
// 只有 20 個 >= 5 km²(國道 / 台鐵 / 高鐵 / 快速道路那類走廊)。全市縮放層級把 494 個小場域
// 全部畫成 polygon + 1px 邊,結果就是一片紅色噪點。所以:
//   zoom <  12:小場域(bbox < 5 km²)畫成 centroid 的點;大場域照畫 polygon
//   zoom >= 12:全部畫 polygon
// 五個圖層都掛在 layerToggles 的 official 群組下,一起開關。
import type * as maplibregl from "maplibre-gl";
import type { OfficialZoneCollection } from "../../data/schema.ts";
import { bboxAreaKm2, bboxCenter } from "../dataIndex.ts";
import type { MapPalette } from "../palette.ts";

export const OFFICIAL_ZONES_SOURCE_ID = "official-zones";
export const OFFICIAL_ZONES_DOTS_SOURCE_ID = "official-zones-centroids";
export const OFFICIAL_ZONES_FILL_LAYER_ID = "official-zones-fill";
export const OFFICIAL_ZONES_LINE_LAYER_ID = "official-zones-line";
export const OFFICIAL_ZONES_LARGE_FILL_LAYER_ID = "official-zones-large-fill";
export const OFFICIAL_ZONES_LARGE_LINE_LAYER_ID = "official-zones-large-line";
export const OFFICIAL_ZONES_DOTS_LAYER_ID = "official-zones-dots";
export const OFFICIAL_ZONES_PROMOTE_ID = "id";
/** 這個 zoom 以上畫全部 polygon;以下只畫點與大場域 */
export const ZONE_DETAIL_MINZOOM = 12;
/** bbox 面積(km²)達到這個值的場域在任何 zoom 都畫 polygon */
export const LARGE_ZONE_KM2 = 5;
export const OFFICIAL_ZONE_LAYER_IDS = [
  OFFICIAL_ZONES_FILL_LAYER_ID,
  OFFICIAL_ZONES_LINE_LAYER_ID,
  OFFICIAL_ZONES_LARGE_FILL_LAYER_ID,
  OFFICIAL_ZONES_LARGE_LINE_LAYER_ID,
  OFFICIAL_ZONES_DOTS_LAYER_ID,
] as const;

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

/** 每筆補 areaKm2(圖層 filter 用),並產生 centroid 的點集合(小場域在低 zoom 的替身)。 */
export function withZoneAreas(data: OfficialZoneCollection): {
  zones: GeoJSON.FeatureCollection;
  centroids: GeoJSON.FeatureCollection;
} {
  const zones = {
    type: "FeatureCollection",
    features: data.features.map((feature) => ({
      ...feature,
      properties: { ...feature.properties, areaKm2: bboxAreaKm2(feature) },
    })),
  };
  const centroids = {
    type: "FeatureCollection",
    features: data.features.map((feature) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: bboxCenter(feature) },
      properties: {
        id: feature.properties.id,
        restriction: feature.properties.restriction,
        areaKm2: bboxAreaKm2(feature),
      },
    })),
  };
  return {
    zones: zones as unknown as GeoJSON.FeatureCollection,
    centroids: centroids as unknown as GeoJSON.FeatureCollection,
  };
}

export function addOfficialZonesLayers(
  map: maplibregl.Map,
  data: OfficialZoneCollection,
  palette: MapPalette,
): void {
  const { zones, centroids } = withZoneAreas(data);
  map.addSource(OFFICIAL_ZONES_SOURCE_ID, {
    type: "geojson",
    data: zones,
    promoteId: OFFICIAL_ZONES_PROMOTE_ID,
  });
  map.addSource(OFFICIAL_ZONES_DOTS_SOURCE_ID, {
    type: "geojson",
    data: centroids,
    promoteId: OFFICIAL_ZONES_PROMOTE_ID,
  });

  const selected = ["boolean", ["feature-state", "selected"], false];
  const hover = ["boolean", ["feature-state", "hover"], false];
  const color = zoneColorExpression(palette) as never;
  const fillPaint = {
    "fill-color": color,
    "fill-opacity": ["case", selected, 0.32, hover, 0.2, 0.12] as never,
  };
  const linePaint = {
    "line-color": color,
    "line-width": ["case", selected, 2, 1] as never,
  };
  const isLarge = [">=", ["get", "areaKm2"], LARGE_ZONE_KM2] as never;
  const isSmall = ["<", ["get", "areaKm2"], LARGE_ZONE_KM2] as never;

  map.addLayer({
    id: OFFICIAL_ZONES_FILL_LAYER_ID,
    type: "fill",
    source: OFFICIAL_ZONES_SOURCE_ID,
    minzoom: ZONE_DETAIL_MINZOOM,
    paint: fillPaint,
  });
  map.addLayer({
    id: OFFICIAL_ZONES_LINE_LAYER_ID,
    type: "line",
    source: OFFICIAL_ZONES_SOURCE_ID,
    minzoom: ZONE_DETAIL_MINZOOM,
    paint: linePaint,
  });
  map.addLayer({
    id: OFFICIAL_ZONES_LARGE_FILL_LAYER_ID,
    type: "fill",
    source: OFFICIAL_ZONES_SOURCE_ID,
    maxzoom: ZONE_DETAIL_MINZOOM,
    filter: isLarge,
    paint: fillPaint,
  });
  map.addLayer({
    id: OFFICIAL_ZONES_LARGE_LINE_LAYER_ID,
    type: "line",
    source: OFFICIAL_ZONES_SOURCE_ID,
    maxzoom: ZONE_DETAIL_MINZOOM,
    filter: isLarge,
    paint: linePaint,
  });
  map.addLayer({
    id: OFFICIAL_ZONES_DOTS_LAYER_ID,
    type: "circle",
    source: OFFICIAL_ZONES_DOTS_SOURCE_ID,
    maxzoom: ZONE_DETAIL_MINZOOM,
    filter: isSmall,
    paint: {
      "circle-radius": ["case", selected, 5, hover, 4, 3] as never,
      "circle-color": color,
      "circle-stroke-width": 1,
      "circle-stroke-color": palette.marker.stroke,
    },
  });
}
