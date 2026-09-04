// GPS「我能在這裡飛嗎」判定(Phase A8)的核心幾何比對:純函式,不碰 DOM/MapLibre,
// 好單元測試。legacy 完全沒有這個功能——舊站的 20 個風險標記是預先寫死的區域級提示,
// 從未對任意座標做過真正的 point-in-polygon 比對。
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import type { OfficialZoneFeature } from "../data/schema.ts";

export type LonLat = [number, number];

/**
 * 找出座標落在哪些官方場域內。可能有多筆(如同一點同時落在道路兩側範圍與另一場域重疊處),
 * 全部回傳而非只取第一筆——法規適用是聯集,不是擇一。
 */
export function findMatchingZones(point: LonLat, zones: OfficialZoneFeature[]): OfficialZoneFeature[] {
  return zones.filter((zone) => booleanPointInPolygon(point, zone.geometry as never));
}
