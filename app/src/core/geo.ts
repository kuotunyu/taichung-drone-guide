// GPS「我能在這裡飛嗎」判定(Phase A8)的核心幾何比對:純函式,不碰 DOM/MapLibre,
// 好單元測試。legacy 完全沒有這個功能——舊站的 20 個風險標記是預先寫死的區域級提示,
// 從未對任意座標做過真正的 point-in-polygon 比對。
//
// 2026-09-05 兩處改動:
// 1. 加 bbox 預篩。舊版對 500+ 個圖徵無條件跑 booleanPointInPolygon,而其中不少是
//    上萬頂點的走廊型幾何;先用 bounding box 淘汰掉絕大多數,再做精確判定。
// 2. 泛型化,讓市府公告與民航局空域兩份資料共用同一套比對邏輯。
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import type { CaaAirspaceFeature, OfficialZoneFeature } from "../data/schema.ts";

export type LonLat = [number, number];

type PolygonFeature = { geometry: { type: string; coordinates: unknown } };

/** [minLon, minLat, maxLon, maxLat] */
export type Bbox = [number, number, number, number];

export function featureBbox(feature: PolygonFeature): Bbox {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  const rings =
    feature.geometry.type === "Polygon"
      ? (feature.geometry.coordinates as number[][][])
      : (feature.geometry.coordinates as number[][][][]).flat();
  for (const ring of rings) {
    for (const position of ring) {
      const lon = position[0] as number;
      const lat = position[1] as number;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return [minLon, minLat, maxLon, maxLat];
}

function pointInBbox(point: LonLat, bbox: Bbox): boolean {
  return point[0] >= bbox[0] && point[0] <= bbox[2] && point[1] >= bbox[1] && point[1] <= bbox[3];
}

/**
 * 找出座標落在哪些圖徵內。可能有多筆(如同一點同時落在道路兩側範圍與另一場域重疊處),
 * 全部回傳而非只取第一筆——法規適用是聯集,不是擇一。
 */
export function findMatchingFeatures<T extends PolygonFeature>(point: LonLat, features: T[]): T[] {
  return features.filter(
    (feature) =>
      pointInBbox(point, featureBbox(feature)) && booleanPointInPolygon(point, feature.geometry as never),
  );
}

/** 市府公告禁限飛區。 */
export function findMatchingZones(point: LonLat, zones: OfficialZoneFeature[]): OfficialZoneFeature[] {
  return findMatchingFeatures(point, zones);
}

/** 民航局空域(機場周邊、限航區等)。市府公告明文不含這些範圍。 */
export function findMatchingAirspace(
  point: LonLat,
  airspace: CaaAirspaceFeature[],
): CaaAirspaceFeature[] {
  return findMatchingFeatures(point, airspace);
}
