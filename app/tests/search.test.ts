// A10 地點搜尋測試:searchLocal 用真實 29 區資料驗證(純函式,無網路);
// searchNominatim/searchPlace mock global fetch,不打真實 API。
//
// 注意:searchNominatim 內建 1.1 秒節流(throttle,見 search.ts 註解——Nominatim usage
// policy 要求),同檔案內第二次之後呼叫會真的等待。測過用 vi.useFakeTimers() 加速,
// 但 module-level lastRequestAt 用真實 Date.now() 記錄、每個測試各自全新安裝的假時鐘
// 又會重置到「當下真實時間」,兩者交互會讓假時鐘與真實時間戳記脫節、進位邏輯算出負值
// 而導致下一次呼叫的等待時間暴增、測試逾時——換句話說,假計時器在這裡比直接等待更不可靠。
// 故此處直接接受真實等待(全檔案總共多個幾秒鐘),不用假計時器。
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { districtCollectionSchema } from "../src/data/schema.ts";
import { LANDMARKS, searchLocal, searchNominatim, searchPlace } from "../src/map/search.ts";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/districts.geojson"), "utf-8");
const districts = districtCollectionSchema.parse(JSON.parse(raw)).features;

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
      expect(calledUrl.hostname).toBe("nominatim.openstreetmap.org");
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
    "本地找不到時 fallback 呼叫 Nominatim",
    async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ display_name: "遠方某地", lon: "121.0", lat: "25.0" }],
      }) as unknown as typeof fetch;
      const results = await searchPlace("這個地名本地清單絕對沒有xyz", districts);
      expect(results).toEqual([{ name: "遠方某地", source: "nominatim", lon: 121, lat: 25 }]);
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
