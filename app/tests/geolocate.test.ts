// A8 Geolocation 包裝測試:mock navigator.geolocation(jsdom 預設沒有實作這個 API),
// 驗證成功/三種錯誤 code/不支援環境四條分支,不需要真的觸發瀏覽器定位權限對話框。
import { afterEach, describe, expect, it, vi } from "vitest";
import { geolocationErrorMessage, getCurrentPosition } from "../src/map/geolocate.ts";

const originalGeolocation = navigator.geolocation as Geolocation | undefined;

afterEach(() => {
  Object.defineProperty(navigator, "geolocation", { value: originalGeolocation, configurable: true });
});

function mockGeolocation(
  impl: (
    success: PositionCallback,
    error?: PositionErrorCallback,
  ) => void,
): void {
  Object.defineProperty(navigator, "geolocation", {
    value: { getCurrentPosition: vi.fn(impl) },
    configurable: true,
  });
}

describe("getCurrentPosition", () => {
  it("成功時回傳 lon/lat/accuracy", async () => {
    mockGeolocation((success) => {
      success({
        coords: { longitude: 120.65, latitude: 24.16, accuracy: 12 },
      } as GeolocationPosition);
    });
    const result = await getCurrentPosition();
    expect(result).toEqual({ lon: 120.65, lat: 24.16, accuracy: 12 });
  });

  it("使用者拒絕權限(code 1)時 reject", async () => {
    mockGeolocation((_success, error) => {
      error?.({ code: 1, message: "denied" } as GeolocationPositionError);
    });
    await expect(getCurrentPosition()).rejects.toMatchObject({ code: 1 });
  });

  it("環境不支援 geolocation 時 reject 且不呼叫任何瀏覽器 API", async () => {
    Object.defineProperty(navigator, "geolocation", { value: undefined, configurable: true });
    await expect(getCurrentPosition()).rejects.toThrow("不支援定位功能");
  });
});

describe("geolocationErrorMessage", () => {
  it("code 1(拒絕權限)給出對應且不含技術術語的訊息", () => {
    expect(geolocationErrorMessage({ code: 1 })).toContain("拒絕了定位權限");
  });

  it("code 2(訊號不足)/code 3(逾時)/未知 code 各自給出不同訊息", () => {
    expect(geolocationErrorMessage({ code: 2 })).toContain("無法取得您的位置");
    expect(geolocationErrorMessage({ code: 3 })).toContain("逾時");
    expect(geolocationErrorMessage({ code: 99 })).toContain("未知錯誤");
  });

  it("非 GeolocationPositionError 的一般 Error(如不支援環境)直接沿用其 message", () => {
    expect(geolocationErrorMessage(new Error("此瀏覽器不支援定位功能,請改用點擊地圖查詢。"))).toBe(
      "此瀏覽器不支援定位功能,請改用點擊地圖查詢。",
    );
  });

  it("所有錯誤訊息都引導使用者改用點擊地圖查詢(降級路徑)", () => {
    expect(geolocationErrorMessage({ code: 1 })).toContain("點擊地圖查詢");
    expect(geolocationErrorMessage({ code: 2 })).toContain("點擊地圖查詢");
    expect(geolocationErrorMessage({ code: 3 })).toContain("點擊地圖查詢");
  });
});
