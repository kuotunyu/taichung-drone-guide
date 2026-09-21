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
  | { status: "unavailable" }
  | { status: "cancelled" };

export interface SearchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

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

// 臺中市概略 bbox(見 schema.ts TAICHUNG_BBOX),用 viewbox+bounded 讓查無關鍵字時
// 優先回傳臺中在地結果,而不是同名的外縣市/外國地點。
const TAICHUNG_VIEWBOX = "120.4,24.5,121.5,23.9"; // left,top,right,bottom(lon,lat)

const MIN_REQUEST_INTERVAL_MS = 1_100;
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_LIMIT = 50;
let queue: Promise<void> = Promise.resolve();
let lastRequestAt = -Infinity;
const cache = new Map<string, { expiresAt: number; results: SearchResult[] }>();

function waitForSlot(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = (): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const now = Date.now();
    const delay = now < lastRequestAt ? 0 : Math.max(0, MIN_REQUEST_INTERVAL_MS - (now - lastRequestAt));
    const timer = setTimeout(finish, delay);
    signal.addEventListener("abort", finish, { once: true });
    if (signal.aborted) finish();
  });
}

export async function searchNominatim(query: string, options: SearchOptions = {}): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const controller = new AbortController();
  const cancel = (): void => controller.abort();
  options.signal?.addEventListener("abort", cancel, { once: true });
  if (options.signal?.aborted) controller.abort();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);

  const stopped = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  });

  async function run(): Promise<SearchResult[]> {
    if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
    const configResponse = await fetch(`${import.meta.env.BASE_URL}search-provider.json`, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!configResponse.ok) throw new Error(`搜尋供應商設定讀取失敗(HTTP ${configResponse.status})`);
    const config = await configResponse.json() as { url?: unknown };
    if (typeof config.url !== "string" || !config.url) throw new Error("搜尋供應商未設定");
    const url = new URL(config.url, window.location.href);
    if (url.protocol !== "https:" && url.origin !== window.location.origin) throw new Error("搜尋供應商網址無效");
    url.searchParams.set("q", trimmed);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "5");
    url.searchParams.set("countrycodes", "tw");
    url.searchParams.set("viewbox", TAICHUNG_VIEWBOX);
    url.searchParams.set("bounded", "1");
    const key = url.toString();

    for (const [entry, value] of cache) if (value.expiresAt <= Date.now()) cache.delete(entry);
    const cached = cache.get(key);
    if (cached) return cached.results.map((result) => ({ ...result }));
    const now = Date.now();
    if (now >= lastRequestAt && now - lastRequestAt < MIN_REQUEST_INTERVAL_MS) await waitForSlot(controller.signal);
    if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
    lastRequestAt = Date.now();
    const response = await fetch(key, { signal: controller.signal });
    if (!response.ok) throw new Error(`Nominatim 查詢失敗(HTTP ${response.status})`);
    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error("Nominatim 回應格式錯誤");
    if (data.length > 0 && !data.some(isValidNominatimItem)) throw new Error("Nominatim 回應格式錯誤");
    if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
    const results = data.filter(isValidNominatimItem).map((item) => ({
      name: item.display_name,
      source: "nominatim" as const,
      lon: Number(item.lon),
      lat: Number(item.lat),
    }));
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, results });
    return results.map((result) => ({ ...result }));
  }

  const predecessor = queue;
  const work = predecessor.then(run);
  const result = Promise.race([work, stopped]);
  queue = predecessor.then(() => result, () => result).then(() => {}, () => {});
  try {
    return await result;
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener("abort", cancel);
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
  options: SearchOptions = {},
): Promise<SearchOutcome> {
  if (options.signal?.aborted) return { status: "cancelled" };
  if (!query.trim()) return { status: "empty" };
  const local = searchLocal(query, districts, zones);
  if (local.length > 0) return { status: "ok", results: local };
  try {
    const external = await searchNominatim(query, options);
    const results = external.filter((result) => findMatchingFeatures([result.lon, result.lat], districts).length > 0);
    return results.length > 0 ? { status: "ok", results } : { status: "empty" };
  } catch (error) {
    if (options.signal?.aborted || (error instanceof DOMException && error.name === "AbortError" && options.signal?.aborted)) {
      return { status: "cancelled" };
    }
    return { status: "unavailable" };
  }
}

/** 舊 caller 的相容入口；互動 UI 必須使用 searchPlaceOutcome 才能保留失敗語意。 */
export async function searchPlace(
  query: string,
  districts: DistrictFeature[],
  zones: OfficialZoneFeature[] = [],
  options: SearchOptions = {},
): Promise<SearchResult[]> {
  const outcome = await searchPlaceOutcome(query, districts, zones, options);
  return outcome.status === "ok" ? outcome.results : [];
}
