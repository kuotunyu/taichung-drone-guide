import { describe, expect, it, vi } from "vitest";
import { afterFirstPaint } from "../src/core/frame.ts";

describe("afterFirstPaint", () => {
  it("等兩次 requestAnimationFrame 才 resolve", async () => {
    const calls: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      calls.push(cb);
      return calls.length;
    });
    let resolved = false;
    void afterFirstPaint().then(() => {
      resolved = true;
    });
    await Promise.resolve();
    expect(calls).toHaveLength(1);
    calls[0]!(0);
    await Promise.resolve();
    expect(resolved).toBe(false);
    expect(calls).toHaveLength(2);
    calls[1]!(16);
    await Promise.resolve();
    expect(resolved).toBe(true);
    vi.unstubAllGlobals();
  });

  it("rAF 一直不觸發時(背景分頁)200 ms 後仍然 resolve", async () => {
    // 這條擋的是真的踩過的狀況:隱藏分頁不觸發 rAF,地圖就永遠停在資料載完但沒掛載。
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    vi.stubGlobal("requestAnimationFrame", () => 1);
    // 只假造 setTimeout:vi.useFakeTimers() 預設連 requestAnimationFrame 一起假造,
    // 會蓋掉上面那個「永遠不回呼」的 stub,測試就測不到背景分頁的情境了。
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let resolved = false;
    void afterFirstPaint().then(() => {
      resolved = true;
    });
    await vi.advanceTimersByTimeAsync(199);
    expect(resolved).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(resolved).toBe(true);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("可見分頁不裝計時器保險(裝了會在 CPU 節流下提前放行,抵銷等第一幀的效益)", async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let resolved = false;
    void afterFirstPaint().then(() => {
      resolved = true;
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(resolved).toBe(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("沒有 requestAnimationFrame 時退回 setTimeout", async () => {
    vi.stubGlobal("requestAnimationFrame", undefined);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let resolved = false;
    void afterFirstPaint().then(() => {
      resolved = true;
    });
    await vi.advanceTimersByTimeAsync(1);
    expect(resolved).toBe(true);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
