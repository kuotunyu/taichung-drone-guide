// 地圖四種資料的 O(1) 查找。接手時 initMap 用 Array.find 掃全部圖徵當 click handler,
// 官方場域有 500+ 個、其中不少是上萬頂點的走廊型幾何,每次點擊、還原、帶入檢查器都線性掃一遍。
import type {
  CaaAirspaceCollection,
  DistrictCollection,
  OfficialZoneCollection,
  RiskPointCollection,
} from "../data/schema.ts";

export type DistrictProperties = DistrictCollection["features"][number]["properties"];
export type RiskPointProperties = RiskPointCollection["features"][number]["properties"];
export type OfficialZoneProperties = OfficialZoneCollection["features"][number]["properties"];
export type CaaAirspaceProperties = CaaAirspaceCollection["features"][number]["properties"];

export interface MapDataIndex {
  district(name: string): DistrictProperties | undefined;
  point(id: string): RiskPointProperties | undefined;
  zone(id: string): OfficialZoneProperties | undefined;
  airspace(name: string): CaaAirspaceProperties | undefined;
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
  return {
    district: (name) => districtMap.get(name),
    point: (id) => pointMap.get(id),
    zone: (id) => zoneMap.get(id),
    airspace: (name) => airspaceMap.get(name),
  };
}
