// data/loader.ts 測試:stub 全域 fetch,驗證「fetch → HTTP 狀態 → zod 驗證」三段的
// 錯誤包裝契約(一律 DataLoadError,保留 url 與 cause 供診斷)。Response 用最小
// duck-type 假物件,不依賴 undici/真網路。
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { DataLoadError, loadValidatedGeoJson } from "../src/data/loader.ts";

const schema = z.object({ ok: z.literal(true) });
const URL_UNDER_TEST = "/data/fake.geojson";

function stubFetch(impl: () => Promise<unknown>): void {
  vi.stubGlobal("fetch", vi.fn(impl));
}

function fakeResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadValidatedGeoJson", () => {
  it("成功:回傳通過 schema 驗證的資料", async () => {
    stubFetch(async () => fakeResponse(200, { ok: true }));
    await expect(loadValidatedGeoJson(URL_UNDER_TEST, schema)).resolves.toEqual({ ok: true });
  });

  it("網路層失敗:包成 DataLoadError,保留原始錯誤與 url", async () => {
    const boom = new Error("網路斷線");
    stubFetch(async () => {
      throw boom;
    });
    const error = await loadValidatedGeoJson(URL_UNDER_TEST, schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataLoadError);
    expect((error as DataLoadError).name).toBe("DataLoadError");
    expect((error as DataLoadError).url).toBe(URL_UNDER_TEST);
    expect((error as DataLoadError).cause).toBe(boom);
  });

  it("HTTP 404:錯誤訊息帶 url,cause 訊息帶狀態碼", async () => {
    stubFetch(async () => fakeResponse(404, {}));
    const error = await loadValidatedGeoJson(URL_UNDER_TEST, schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataLoadError);
    expect((error as DataLoadError).message).toBe(`載入資料失敗:${URL_UNDER_TEST}`);
    expect(((error as DataLoadError).cause as Error).message).toBe("HTTP 404");
  });

  it("200 但 schema 不符:cause 是 ZodError(損毀資料顯式報錯,不默默渲染)", async () => {
    stubFetch(async () => fakeResponse(200, { ok: false }));
    const error = await loadValidatedGeoJson(URL_UNDER_TEST, schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataLoadError);
    expect((error as DataLoadError).cause).toBeInstanceOf(z.ZodError);
  });

  it("已知包裝縫隙(釘現狀):200 但 body 非合法 JSON 時,逸出原始錯誤而非 DataLoadError", async () => {
    // loader.ts 的 response.json() 在 try 區塊之外——此測試忠實記錄現行行為;
    // 若未來把 json() 納入包裝,應同步更新這裡,而不是讓兩種行為並存。
    const parseError = new SyntaxError("Unexpected token");
    stubFetch(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw parseError;
      },
    }));
    const error = await loadValidatedGeoJson(URL_UNDER_TEST, schema).catch((e: unknown) => e);
    expect(error).toBe(parseError);
    expect(error).not.toBeInstanceOf(DataLoadError);
  });
});
