import { describe, expect, it, vi } from "vitest";
import { createTerrainController } from "../src/map/controllers/terrain.ts";

vi.mock("../src/map/layers/terrain.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/map/layers/terrain.ts")>();
  return { ...actual, enableTerrain: vi.fn(), disableTerrain: vi.fn() };
});
import { TERRAIN_SOURCE_ID, disableTerrain, enableTerrain } from "../src/map/layers/terrain.ts";

function fakeMap() {
  const handlers: Record<string, ((event: unknown) => void)[]> = {};
  return {
    on: vi.fn((type: string, handler: (event: unknown) => void) => {
      (handlers[type] ??= []).push(handler);
    }),
    emit(type: string, event: unknown) {
      (handlers[type] ?? []).forEach((h) => h(event));
    },
  };
}

describe("createTerrainController", () => {
  it("初始關閉,aria-pressed=false;點一下開、再點關", () => {
    const map = fakeMap();
    const button = document.createElement("button");
    const controller = createTerrainController(map as never, button);
    expect(controller.isEnabled()).toBe(false);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    button.click();
    expect(enableTerrain).toHaveBeenCalled();
    expect(button.getAttribute("aria-pressed")).toBe("true");
    button.click();
    expect(disableTerrain).toHaveBeenCalled();
    expect(controller.isEnabled()).toBe(false);
  });

  it("地形圖磚錯誤且開啟中:自動退回 2D", () => {
    const map = fakeMap();
    const button = document.createElement("button");
    const controller = createTerrainController(map as never, button);
    button.click();
    map.emit("error", { sourceId: TERRAIN_SOURCE_ID, error: new Error("tile") });
    expect(controller.isEnabled()).toBe(false);
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("其他來源的錯誤不影響地形狀態", () => {
    const map = fakeMap();
    const button = document.createElement("button");
    const controller = createTerrainController(map as never, button);
    button.click();
    map.emit("error", { sourceId: "official-zones", error: new Error("x") });
    expect(controller.isEnabled()).toBe(true);
  });
});
