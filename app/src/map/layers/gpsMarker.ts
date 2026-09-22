// GPS 查詢點標記(Phase A8):單一可變動的 Point,顯示使用者定位或點擊查詢的座標。
// 與 markers.ts(20 個固定風險標記)分開成獨立圖層,語意不同——這個點每次查詢都會換位置。
import type * as maplibregl from "maplibre-gl";
import type { MapPalette } from "../palette.ts";

export const GPS_MARKER_SOURCE_ID = "gps-query-point";
export const GPS_MARKER_LAYER_ID = "gps-query-point-circle";

const EMPTY_COLLECTION: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export function addGpsMarkerLayer(map: maplibregl.Map, palette: MapPalette): void {
  map.addSource(GPS_MARKER_SOURCE_ID, { type: "geojson", data: EMPTY_COLLECTION });
  map.addLayer({
    id: GPS_MARKER_LAYER_ID,
    type: "circle",
    source: GPS_MARKER_SOURCE_ID,
    paint: {
      "circle-radius": 9,
      "circle-color": palette.gps.fill,
      "circle-stroke-width": 3,
      "circle-stroke-color": palette.gps.stroke,
    },
  });
}

/** 更新查詢點位置;傳 null 清除標記(尚未查詢或查詢失敗時)。 */
export function setGpsMarkerPoint(map: maplibregl.Map, point: [number, number] | null): void {
  // 底圖未就緒、圖層尚未加入時 source 不存在:GPS 判定照做(它用原始座標),
  // 只是標記畫不出來。這裡安靜退出,不能讓「畫不出標記」把整個判定流程弄壞。
  const source = map.getSource(GPS_MARKER_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
  if (!source) return;
  const collection: GeoJSON.FeatureCollection = point
    ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: point }, properties: {} }] }
    : EMPTY_COLLECTION;
  source.setData(collection);
}
