// 原本 legacy app.js 的 5 組預設視角(mapViews,SVG viewBox 寫死)於此改為:
// 由行政區群組(A5 從 legacy taichungDistrictMap 抽取的 group 分類)成員 bounds
// 聯集動態算出,取代寫死座標——group 定義變動時視角自動同步,不需手改魔術數字。
import type { DistrictFeature, DistrictGroup } from "../data/schema.ts";

export type ViewKey = "all" | DistrictGroup;

export const VIEW_LABELS: Record<ViewKey, string> = {
  all: "全臺中",
  coast: "海線",
  urban: "都會",
  hills: "山城",
  mountain: "和平",
};

export type LngLatBounds = [[number, number], [number, number]]; // [[minLon,minLat],[maxLon,maxLat]]

/** districts.geojson 與 no-fly-zones.geojson 的幾何形狀結構相同(schema.ts 共用 polygon/multiPolygon 定義),
 * 故 bounds 計算可共用一份實作,不必為官方場域另寫一份。 */
export type SimplePolygonGeometry =
  | { type: "Polygon"; coordinates: [number, number][][] }
  | { type: "MultiPolygon"; coordinates: [number, number][][][] };

function extendBounds(bounds: LngLatBounds | null, lon: number, lat: number): LngLatBounds {
  if (!bounds) return [[lon, lat], [lon, lat]];
  return [
    [Math.min(bounds[0][0], lon), Math.min(bounds[0][1], lat)],
    [Math.max(bounds[1][0], lon), Math.max(bounds[1][1], lat)],
  ];
}

function extendByGeometry(bounds: LngLatBounds | null, geometry: SimplePolygonGeometry): LngLatBounds | null {
  const rings = geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      bounds = extendBounds(bounds, lon, lat);
    }
  }
  return bounds;
}

/** 任意 Polygon/MultiPolygon 幾何(行政區或官方場域皆適用)的 bounds,供 fitBounds 使用。 */
export function computeGeometryBounds(geometry: SimplePolygonGeometry): LngLatBounds | null {
  return extendByGeometry(null, geometry);
}

/** 計算指定視角(all 或某 group)涵蓋全部行政區的聯集 bounds。找不到成員時回傳 null。 */
export function computeViewBounds(districts: DistrictFeature[], view: ViewKey): LngLatBounds | null {
  const members =
    view === "all" ? districts : districts.filter((feature) => feature.properties.group === view);
  let bounds: LngLatBounds | null = null;
  for (const feature of members) {
    bounds = extendByGeometry(bounds, feature.geometry);
  }
  return bounds;
}

/** 計算單一行政區(依名稱)的 bounds,供點選行政區時 fitBounds 使用。找不到回傳 null。 */
export function computeDistrictBounds(districts: DistrictFeature[], name: string): LngLatBounds | null {
  const feature = districts.find((f) => f.properties.name === name);
  return feature ? extendByGeometry(null, feature.geometry) : null;
}

export const ALL_VIEW_KEYS: ViewKey[] = ["all", "coast", "urban", "hills", "mountain"];
