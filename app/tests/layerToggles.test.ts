import { describe, expect, it, vi } from "vitest";
import { LAYER_GROUPS, createLayerToggleController } from "../src/map/controllers/layerToggles.ts";

function fakeMap(existing: readonly string[]) {
  return {
    getLayer: (id: string) => (existing.includes(id) ? { id } : undefined),
    setLayoutProperty: vi.fn(),
  };
}

function mount(caaAvailable = true, saved: Record<string, boolean> = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const map = fakeMap([
    ...LAYER_GROUPS.districts,
    ...LAYER_GROUPS.official,
    ...(caaAvailable ? LAYER_GROUPS.caa : []),
    ...LAYER_GROUPS.markers,
  ]);
  const persist = vi.fn();
  createLayerToggleController(map, { container, caaAvailable, saved, persist });
  return { container, map, persist };
}

describe("createLayerToggleController", () => {
  it("渲染四個開關,預設全開;民航局缺席時該開關 disabled 且不勾", () => {
    const { container } = mount(false);
    const inputs = container.querySelectorAll<HTMLInputElement>("input[data-map-layer]");
    expect(inputs).toHaveLength(4);
    const caa = container.querySelector<HTMLInputElement>('input[data-map-layer="caa"]')!;
    expect(caa.disabled).toBe(true);
    expect(caa.checked).toBe(false);
    expect(container.querySelector<HTMLInputElement>('input[data-map-layer="districts"]')!.checked).toBe(true);
  });

  it("讀取儲存偏好:缺席的鍵視為開啟、false 視為關閉,並套到每個層 id", () => {
    const { container, map } = mount(true, { markers: false });
    expect(container.querySelector<HTMLInputElement>('input[data-map-layer="markers"]')!.checked).toBe(false);
    const calls = map.setLayoutProperty.mock.calls as [string, string, string][];
    expect(calls.some(([id, , value]) => id === LAYER_GROUPS.markers[0] && value === "none")).toBe(true);
    expect(calls.some(([id, , value]) => id === LAYER_GROUPS.official[0] && value === "visible")).toBe(true);
  });

  it("切換 checkbox:更新可見性並持久化完整偏好物件", () => {
    const { container, map, persist } = mount(true, { markers: false });
    const official = container.querySelector<HTMLInputElement>('input[data-map-layer="official"]')!;
    official.checked = false;
    official.dispatchEvent(new Event("change", { bubbles: true }));
    const officialCalls = (map.setLayoutProperty.mock.calls as [string, string, string][]).filter(([id]) =>
      (LAYER_GROUPS.official as readonly string[]).includes(id),
    );
    expect(officialCalls[officialCalls.length - 1]?.[2]).toBe("none");
    expect(persist).toHaveBeenLastCalledWith({ markers: false, official: false });
  });
});
