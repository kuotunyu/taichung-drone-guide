import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createViewportPersistence, restoreCamera } from "../src/map/controllers/viewport.ts";

function fakeMap(center = { lng: 120.6, lat: 24.2 }, zoom = 11) {
  const handlers: (() => void)[] = [];
  return {
    on: vi.fn((_type: "moveend", handler: () => void) => handlers.push(handler)),
    getCenter: () => center,
    getZoom: () => zoom,
    jumpTo: vi.fn(),
    fireMoveEnd: () => handlers.forEach((h) => h()),
  };
}

describe("createViewportPersistence", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("moveend 防抖 200ms 後只持久化一次,寫入 center 與 zoom", () => {
    const map = fakeMap();
    const persist = vi.fn();
    createViewportPersistence(map, { persist });
    map.fireMoveEnd();
    map.fireMoveEnd();
    map.fireMoveEnd();
    expect(persist).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledWith({ center: [120.6, 24.2], zoom: 11 });
  });
});

describe("restoreCamera", () => {
  it("有儲存相機時 jumpTo 並回 true;沒有時回 false 且不動相機", () => {
    const map = fakeMap();
    expect(restoreCamera(map, { center: [120.65, 24.16], zoom: 12 })).toBe(true);
    expect(map.jumpTo).toHaveBeenCalledWith({ center: [120.65, 24.16], zoom: 12 });
    const untouched = fakeMap();
    expect(restoreCamera(untouched, { center: null, zoom: null })).toBe(false);
    expect(untouched.jumpTo).not.toHaveBeenCalled();
  });
});
