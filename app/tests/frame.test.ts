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

  it("沒有 requestAnimationFrame 時退回 setTimeout", async () => {
    vi.stubGlobal("requestAnimationFrame", undefined);
    vi.useFakeTimers();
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
