// 地圖四種資料的 O(1) 查找。接手時 initMap 用 Array.find 掃全部圖徵當 click handler,
// 官方場域有 500+ 個、其中不少是上萬頂點的走廊型幾何,每次點擊、還原、帶入檢查器都線性掃一遍。
//
// 計畫 18 起多存每筆的 HitMeta(嚴重度 / bbox 面積 / 中心):點擊排序要用,而且要在
// 建索引時算一次,不在每次點擊時算。
import type {
  CaaAirspaceCollection,
  DistrictCollection,
  OfficialZoneCollection,
  RiskPointCollection,
} from "../data/schema.ts";
import { featureBbox } from "../core/geo.ts";
import { SEVERITY_BY_CAA, SEVERITY_BY_RESTRICTION, type HitMeta } from "./clickResolver.ts";

export type DistrictProperties = DistrictCollection["features"][number]["properties"];
export type RiskPointProperties = RiskPointCollection["features"][number]["properties"];
export type OfficialZoneProperties = OfficialZoneCollection["features"][number]["properties"];
export type CaaAirspaceProperties = CaaAirspaceCollection["features"][number]["properties"];

type PolygonLike = { geometry: { type: string; coordinates: unknown } };

/** bbox 面積(km²)。台中緯度約 24.2°:經度 1° ≈ 101 km、緯度 1° ≈ 111 km。
 *  只當排序用的代理值,不是精確面積。 */
export function bboxAreaKm2(feature: PolygonLike): number {
  const [minLon, minLat, maxLon, maxLat] = featureBbox(feature);
  return Math.max(0, (maxLon - minLon) * 101 * (maxLat - minLat) * 111);
}

export function bboxCenter(feature: PolygonLike): [number, number] {
  const [minLon, minLat, maxLon, maxLat] = featureBbox(feature);
  return [(minLon + maxLon) / 2, (minLat + maxLat) / 2];
}

export function zoneHitMeta(feature: OfficialZoneCollection["features"][number]): HitMeta {
  return {
    severity: SEVERITY_BY_RESTRICTION[feature.properties.restriction],
    specificity: bboxAreaKm2(feature),
    center: bboxCenter(feature),
  };
}

export function airspaceHitMeta(feature: CaaAirspaceCollection["features"][number]): HitMeta {
  return {
    severity: SEVERITY_BY_CAA[feature.properties.severity],
    specificity: bboxAreaKm2(feature),
    center: bboxCenter(feature),
  };
}

export interface MapDataIndex {
  district(name: string): DistrictProperties | undefined;
  point(id: string): RiskPointProperties | undefined;
  zone(id: string): OfficialZoneProperties | undefined;
  airspace(name: string): CaaAirspaceProperties | undefined;
  zoneMeta(id: string): HitMeta | null;
  airspaceMeta(name: string): HitMeta | null;
}

export function createMapDataIndex(
  districts: DistrictCollection["features"],
  points: RiskPointCollection["features"],
  zones: OfficialZoneCollection["features"],
  airspace: CaaAirspaceCollection["features"] | null,
): MapDataIndex {
  const districtMap = new Map(districts.map((f) => [f.properties.name, f.properties]));
  const pointMap = new Map(points.map((f) => [f.properties.id, f.properties]));
  const zoneMap = new Map(zones.map((f) => [f.properties.id, f.properties]));
  const airspaceMap = new Map((airspace ?? []).map((f) => [f.properties.name, f.properties]));
  const zoneMetaMap = new Map(zones.map((f) => [f.properties.id, zoneHitMeta(f)]));
  const airspaceMetaMap = new Map((airspace ?? []).map((f) => [f.properties.name, airspaceHitMeta(f)]));
  return {
    district: (name) => districtMap.get(name),
    point: (id) => pointMap.get(id),
    zone: (id) => zoneMap.get(id),
    airspace: (name) => airspaceMap.get(name),
    zoneMeta: (id) => zoneMetaMap.get(id) ?? null,
    airspaceMeta: (name) => airspaceMetaMap.get(name) ?? null,
  };
}
