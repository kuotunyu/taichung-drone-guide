// 一個座標對三份官方資料的點位比對,共用入口(計畫 21 Task 1)。
//
// 在這之前有兩條語意不同的路:GPS 走 geo.ts 的純幾何 point-in-polygon;地圖點擊走
// MapLibre 的 queryRenderedFeatures——後者只看「畫出來的」圖層,使用者關掉「民航局空域」
// 開關,同一點的命中就少一項(2026-09-09 實測中科點 ON 4 項 / OFF 3 項),關掉「市府公告」
// 517 處全部消失。法律範圍不會因為圖層被關掉而消失,查詢不能取決於繪製。
//
// 這個檔案**沒有新的幾何邏輯**,只是把 geo.ts 的三個函式包成一次呼叫,讓點擊、GPS、
// 搜尋落點三條路呼叫同一個東西。圖層開關從此只影響繪製。
import { findMatchingAirspace, findMatchingFeatures, findMatchingZones, type LonLat } from "./geo.ts";
import type { CaaAirspaceFeature, DistrictFeature, OfficialZoneFeature } from "../data/schema.ts";

export interface PointQueryData {
  zones: OfficialZoneFeature[];
  /** null = 民航局圖層未載入。這和「載入了但沒命中」是兩件事,UI 必須分開講(MAINTENANCE 規則 5)。 */
  airspace: CaaAirspaceFeature[] | null;
  districts: DistrictFeature[];
}

export interface PointQueryResult {
  zones: OfficialZoneFeature[];
  airspace: CaaAirspaceFeature[];
  /** 29 區互不重疊,最多一個;點在市界外是 null。 */
  district: DistrictFeature | null;
  caaAvailable: boolean;
}

export function queryPoint(point: LonLat, data: PointQueryData): PointQueryResult {
  // 行政區界線上理論上可能同時命中兩區(共用邊);取第一個,29 區的順序來自交付檔,穩定。
  const district = findMatchingFeatures(point, data.districts)[0] ?? null;
  return {
    zones: findMatchingZones(point, data.zones),
    airspace: data.airspace ? findMatchingAirspace(point, data.airspace) : [],
    district,
    caaAvailable: data.airspace !== null,
  };
}
