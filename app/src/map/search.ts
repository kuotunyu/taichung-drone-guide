// 地點搜尋(Phase A10)。legacy 完全沒有這個功能。策略:本地官方場域 + 29 區 + 10 個手動策劃地標
// 優先比對(零延遲、零額外請求),找不到才 fallback Nominatim geocoding API——多數台中在地
// 查詢(如「逢甲夜市」「東海大學」)不需要打外部 API,只有本地清單沒有的地名才會用到網路。
import type { DistrictFeature, OfficialZoneFeature } from "../data/schema.ts";
import { findMatchingFeatures } from "../core/geo.ts";
import { zoneDisplayName } from "./hitList.ts";
import { computeDistrictBounds, computeGeometryBounds, type LngLatBounds } from "./views.ts";

export interface SearchResult {
  name: string;
  source: "landmark" | "district" | "official-zone" | "nominatim";
  lon: number;
  lat: number;
  /** 官方場域結果用來沿用既有選取流程,不代表使用者查詢的實際起降座標。 */
  zoneId?: string;
  /** 行政區與官方場域用 fitBounds 呈現完整範圍。 */
  bounds?: LngLatBounds;
}

/**
 * 10 個手動策劃地標(非 risk-points.geojson 的 20 個區域級風險標記——那些是「一點涵蓋一整片
 * 描述」的複合標題,如「逢甲商圈、東海大學與大肚山西側」,不適合精確地名搜尋比對)。
 * 座標為公開已知地標概略位置,教學用途精度已足夠,非測量級。
 */
export const LANDMARKS: { name: string; lon: number; lat: number }[] = [
  { name: "逢甲夜市", lon: 120.6469, lat: 24.1804 },
  { name: "東海大學", lon: 120.6013, lat: 24.1817 },
  { name: "清泉崗機場", lon: 120.6197, lat: 24.2648 },
  { name: "臺中車站", lon: 120.6849, lat: 24.1367 },
  { name: "高美濕地", lon: 120.5286, lat: 24.3139 },
  { name: "大甲鎮瀾宮", lon: 120.6229, lat: 24.3452 },
  { name: "彩虹眷村", lon: 120.6469, lat: 24.1147 },
  { name: "審計新村", lon: 120.6739, lat: 24.1443 },
  { name: "麗寶樂園", lon: 120.7203, lat: 24.3242 },
  { name: "臺中國家歌劇院", lon: 120.6402, lat: 24.1631 },
];

function districtCenter(bounds: LngLatBounds): [number, number] {
  return [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2];
}

export type SearchOutcome =
  | { status: "ok"; results: SearchResult[] }
  | { status: "empty" }
  | { status: "unavailable" };

function normalizeSearchText(value: string): string {
  return value.trim().normalize("NFKC").replaceAll("台", "臺").toLowerCase();
}

/** 本地比對:官方場域、地標或行政區名稱包含正規化後的查詢字串即命中。找不到回傳空陣列。 */
export function searchLocal(
  query: string,
  districts: DistrictFeature[],
  zones: OfficialZoneFeature[] = [],
): SearchResult[] {
  const needle = normalizeSearchText(query);
  if (!needle) return [];

  const landmarkHits: SearchResult[] = LANDMARKS.filter((landmark) =>
    normalizeSearchText(landmark.name).includes(needle),
  ).map((landmark) => ({ name: landmark.name, source: "landmark", lon: landmark.lon, lat: landmark.lat }));

  const districtHits: SearchResult[] = districts
    .filter((feature) => normalizeSearchText(feature.properties.name).includes(needle))
    .map((feature) => {
      const bounds = computeDistrictBounds(districts, feature.properties.name);
      const [lon, lat] = bounds ? districtCenter(bounds) : [120.9, 24.15];
      return { name: feature.properties.name, source: "district", lon, lat, bounds: bounds ?? undefined };
    });

  const seenOfficialIds = new Set<string>();
  const officialHits = zones
    .map((feature) => {
      const { id, name } = feature.properties;
      const displayName = zoneDisplayName(id, name);
      const terms = [id, name, displayName].map(normalizeSearchText);
      const exact = terms.includes(needle);
      if (!exact && !terms.some((term) => term.includes(needle))) return null;
      if (seenOfficialIds.has(id)) return null;
      const bounds = computeGeometryBounds(feature.geometry);
      if (!bounds) return null;
      seenOfficialIds.add(id);
      const [lon, lat] = districtCenter(bounds);
      return {
        result: { name: displayName, source: "official-zone" as const, zoneId: id, lon, lat, bounds },
        exact,
      };
    })
    .filter((hit): hit is NonNullable<typeof hit> => hit !== null)
    .sort((a, b) => Number(b.exact) - Number(a.exact))
    .map((hit) => hit.result);

  return [...officialHits, ...landmarkHits, ...districtHits];
}

const NOMINATIM_ENDPOINT = "https://nominatim.openstreetmap.org/search";
// 臺中市概略 bbox(見 schema.ts TAICHUNG_BBOX),用 viewbox+bounded 讓查無關鍵字時
// 優先回傳臺中在地結果,而不是同名的外縣市/外國地點。
const TAICHUNG_VIEWBOX = "120.4,24.5,121.5,23.9"; // left,top,right,bottom(lon,lat)

let lastRequestAt = 0;
/**
 * Nominatim usage policy 要求最多每秒 1 次請求,且瀏覽器端 fetch 無法自訂 User-Agent
 * (瀏覽器會強制覆蓋這個 header,這是 Fetch 規範的安全限制,不是我們沒做);改以瀏覽器
 * 自動附上的 Referer 讓 Nominatim 端可辨識來源,並嚴格遵守請求頻率上限作為補償。
 */
async function throttle(): Promise<void> {
  const elapsed = Date.now() - lastRequestAt;
  const minInterval = 1100;
  if (elapsed < minInterval) {
    await new Promise((resolve) => setTimeout(resolve, minInterval - elapsed));
  }
  lastRequestAt = Date.now();
}

export async function searchNominatim(query: string): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  await throttle();
  const url = new URL(NOMINATIM_ENDPOINT);
  url.searchParams.set("q", trimmed);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("countrycodes", "tw");
  url.searchParams.set("viewbox", TAICHUNG_VIEWBOX);
  url.searchParams.set("bounded", "1");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url.toString(), { signal: controller.signal });
    if (!response.ok) throw new Error(`Nominatim 查詢失敗(HTTP ${response.status})`);
    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error("Nominatim 回應格式錯誤");
    if (data.length > 0 && !data.some(isValidNominatimItem)) throw new Error("Nominatim 回應格式錯誤");
    return data
      .filter(isValidNominatimItem)
      .map((item) => ({
        name: item.display_name,
        source: "nominatim" as const,
        lon: Number(item.lon),
        lat: Number(item.lat),
      }));
  } finally {
    clearTimeout(timeoutId);
  }
}

function isValidNominatimItem(item: unknown): item is { display_name: string; lon: string | number; lat: string | number } {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.display_name === "string" &&
    candidate.display_name.trim().length > 0 &&
    isFiniteCoordinate(candidate.lon) &&
    isFiniteCoordinate(candidate.lat)
  );
}

function isFiniteCoordinate(value: unknown): value is string | number {
  return (typeof value === "number" || (typeof value === "string" && value.trim().length > 0)) && Number.isFinite(Number(value));
}

/** 本地優先、找不到才打 API；保留成功、零筆與服務失敗三種語意。 */
export async function searchPlaceOutcome(
  query: string,
  districts: DistrictFeature[],
  zones: OfficialZoneFeature[] = [],
): Promise<SearchOutcome> {
  if (!query.trim()) return { status: "empty" };
  const local = searchLocal(query, districts, zones);
  if (local.length > 0) return { status: "ok", results: local };
  try {
    const external = await searchNominatim(query);
    const results = external.filter((result) => findMatchingFeatures([result.lon, result.lat], districts).length > 0);
    return results.length > 0 ? { status: "ok", results } : { status: "empty" };
  } catch {
    return { status: "unavailable" };
  }
}

/** 舊 caller 的相容入口；互動 UI 必須使用 searchPlaceOutcome 才能保留失敗語意。 */
export async function searchPlace(
  query: string,
  districts: DistrictFeature[],
  zones: OfficialZoneFeature[] = [],
): Promise<SearchResult[]> {
  const outcome = await searchPlaceOutcome(query, districts, zones);
  return outcome.status === "ok" ? outcome.results : [];
}
