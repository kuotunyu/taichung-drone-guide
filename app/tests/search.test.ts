// A10 地點搜尋測試:searchLocal 用真實 29 區資料驗證(純函式,無網路);
// searchNominatim/searchPlace mock global fetch,不打真實 API。
//
// 注意:searchNominatim 內建 1.1 秒節流(throttle,見 search.ts 註解——Nominatim usage
// policy 要求),同檔案內第二次之後呼叫會真的等待。一般案例不用 vi.useFakeTimers(),
// 但 module-level lastRequestAt 用真實 Date.now() 記錄、每個測試各自全新安裝的假時鐘
// 又會重置到「當下真實時間」,兩者交互會讓假時鐘與真實時間戳記脫節、進位邏輯算出負值
// 而導致下一次呼叫的等待時間暴增、測試逾時——換句話說,假計時器在這裡比直接等待更不可靠。
// 故一般案例接受真實等待；只有 8 秒 timeout 案例分段推進假時鐘,不做真實等待。
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { districtCollectionSchema, officialZoneCollectionSchema } from "../src/data/schema.ts";
import { LANDMARKS, searchLocal, searchNominatim, searchPlace, searchPlaceOutcome } from "../src/map/search.ts";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/districts.geojson"), "utf-8");
const districts = districtCollectionSchema.parse(JSON.parse(raw)).features;
const zonesRaw = readFileSync(resolve(here, "../public/data/no-fly-zones.geojson"), "utf-8");
const zones = officialZoneCollectionSchema.parse(JSON.parse(zonesRaw)).features;

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

describe("searchLocal", () => {
  it.each(["逢甲夜市", "東海大學", "清泉崗"])("驗收案例:「%s」精確命中本地地標,不需打 API", (query) => {
    const results = searchLocal(query, districts);
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.some((r) => r.source === "landmark")).toBe(true);
  });

  it("行政區名稱搜尋命中,附帶 bounds 供 fitBounds", () => {
    const results = searchLocal("西屯", districts);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ name: "西屯區", source: "district" });
    expect(results[0]!.bounds).toBeDefined();
  });

  it("查無資料時回傳空陣列", () => {
    expect(searchLocal("這個地方不存在xyz", districts)).toEqual([]);
  });

  it("空字串查詢回傳空陣列,不做全量比對", () => {
    expect(searchLocal("", districts)).toEqual([]);
    expect(searchLocal("   ", districts)).toEqual([]);
  });

  it("10 個地標名稱互不重複", () => {
    const names = new Set(LANDMARKS.map((l) => l.name));
    expect(names.size).toBe(LANDMARKS.length);
    expect(LANDMARKS.length).toBe(10);
  });

  it.each(["大甲淨水廠", "  大甲淨水廠  ", "中303"])("官方搜尋 %s", async (query) => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    const hits = await searchPlace(query, districts, zones);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ source: "official-zone", zoneId: "中303" });
    expect(hits[0]!.bounds).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("官方名稱可部分比對且不自選成單筆", () => {
    const hits = searchLocal("淨水", districts, zones);
    expect(hits.length).toBeGreaterThan(1);
    expect(hits.some((hit) => hit.zoneId === "中303")).toBe(true);
  });

  it("NFKC、台/臺正規化一致,同一官方場域只出現一次", () => {
    const fullWidth = searchLocal("中３０３", districts, zones);
    expect(fullWidth.filter((hit) => hit.zoneId === "中303")).toHaveLength(1);
    expect(searchLocal("台中", districts, zones)).toEqual(searchLocal("臺中", districts, zones));
  });

  it("同來源同 id 的官方場域結果去重", () => {
    const zone = zones.find((feature) => feature.properties.id === "中303")!;
    const hits = searchLocal("中303", districts, [zone, zone]);
    expect(hits.filter((hit) => hit.source === "official-zone" && hit.zoneId === "中303")).toHaveLength(1);
  });

  it("同 id 的無效幾何不會遮住後續有效場域", () => {
    const zone = zones.find((feature) => feature.properties.id === "中303")!;
    const invalid = { ...zone, geometry: { type: "Polygon", coordinates: [] } } as typeof zone;
    const hits = searchLocal("中303", districts, [invalid, zone]);
    expect(hits.filter((hit) => hit.zoneId === "中303")).toHaveLength(1);
  });
});

describe("searchNominatim", () => {
  it("空字串查詢不呼叫 fetch(唯一不受節流影響、可以放心排第一個跑的案例)", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    expect(await searchNominatim("")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it(
    "成功時解析 display_name/lon/lat",
    async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ display_name: "某地標, 臺中市, 台灣", lon: "120.7", lat: "24.2" }],
      }) as unknown as typeof fetch;
      const results = await searchNominatim("某地標");
      expect(results).toEqual([{ name: "某地標, 臺中市, 台灣", source: "nominatim", lon: 120.7, lat: 24.2 }]);
    },
    10000,
  );

  it(
    "HTTP 錯誤時拋錯(由 searchPlace 吸收,不外洩給呼叫端)",
    async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 }) as unknown as typeof fetch;
      await expect(searchNominatim("x")).rejects.toThrow(/503/);
    },
    10000,
  );

  it(
    "查詢字串正確帶上 countrycodes=tw 與台中 viewbox(避免搜到同名外縣市地點)",
    async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
      global.fetch = fetchMock as unknown as typeof fetch;
      await searchNominatim("測試");
      const calledUrl = new URL(fetchMock.mock.calls[0]![0] as string);
      expect(calledUrl.searchParams.get("countrycodes")).toBe("tw");
      expect(calledUrl.searchParams.get("viewbox")).toBeTruthy();
      expect(calledUrl.searchParams.get("bounded")).toBe("1");
      expect(calledUrl.hostname).toBe("nominatim.openstreetmap.org");
    },
    10000,
  );

  it(
    "排除非有限經緯度",
    async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          { display_name: "有效", lon: "120.7", lat: "24.2" },
          { display_name: "無效經度", lon: "NaN", lat: "24.2" },
          { display_name: "無效緯度", lon: "120.7", lat: "Infinity" },
        ],
      }) as unknown as typeof fetch;
      await expect(searchNominatim("有限值測試")).resolves.toEqual([
        { name: "有效", source: "nominatim", lon: 120.7, lat: 24.2 },
      ]);
    },
    10000,
  );
});

describe("searchPlace(本地優先,找不到才 fallback API)", () => {
  it("本地有結果時完全不呼叫 fetch", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    const results = await searchPlace("清泉崗", districts);
    expect(results.length).toBeGreaterThan(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it(
    "本地找不到時呼叫 Nominatim,並排除臺中市界外結果",
    async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ display_name: "遠方某地", lon: "121.0", lat: "25.0" }],
      }) as unknown as typeof fetch;
      const results = await searchPlace("這個地名本地清單絕對沒有xyz", districts, zones);
      expect(results).toEqual([]);
    },
    10000,
  );

  it(
    "只保留實際落在臺中市界內的外部結果",
    async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          { display_name: "臺中市內", lon: "120.6849", lat: "24.1367" },
          { display_name: "bbox 內但市界外", lon: "120.41", lat: "24.49" },
          { display_name: "臺東長濱", lon: "121.451", lat: "23.315" },
        ],
      }) as unknown as typeof fetch;
      const results = await searchPlace("外部邊界測試", districts, zones);
      expect(results).toEqual([{ name: "臺中市內", source: "nominatim", lon: 120.6849, lat: 24.1367 }]);
    },
    10000,
  );

  it(
    "Nominatim 失敗時不拋錯,回傳空陣列",
    async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error("network down")) as unknown as typeof fetch;
      await expect(searchPlace("找不到的地名xyz", districts)).resolves.toEqual([]);
    },
    10000,
  );
});

describe("searchPlaceOutcome", () => {
  it("503 是搜尋服務失敗", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    try {
      expect(await searchPlaceOutcome("外部地址XYZ", districts, [])).toEqual({ status: "unavailable" });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([["非陣列 JSON", { unexpected: true }], ["完全無效的陣列 schema", [{ display_name: 42, lon: null, lat: {} }]]])(
    "%s 是搜尋服務失敗",
    async (_label, payload) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => payload }));
      try {
        expect(await searchPlaceOutcome("外部格式XYZ", districts, [])).toEqual({ status: "unavailable" });
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );

  it("有效陣列內的無效項目會丟棄,全部在市界外仍是查無", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [
      { display_name: "無效", lon: "NaN", lat: "24.2" },
      { display_name: "市界外", lon: "121.0", lat: "25.0" },
    ] }));
    try {
      expect(await searchPlaceOutcome("外部邊界XYZ", districts, [])).toEqual({ status: "empty" });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("8 秒逾時會中止請求並回傳服務失敗", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const outcome = searchPlaceOutcome("逾時地址XYZ", districts, []);
      await vi.advanceTimersByTimeAsync(1_100);
      await vi.advanceTimersByTimeAsync(8_000);
      await expect(outcome).resolves.toEqual({ status: "unavailable" });
      expect((fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.signal?.aborted).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
