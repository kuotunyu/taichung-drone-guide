import { describe, expect, it, vi } from "vitest";
import { wireZoneBrowser } from "../src/map/wiring/zoneBrowser.ts";

describe("wireZoneBrowser", () => {
  it("填入 optgroup,選場域回 id、選民航局回整個 feature", () => {
    const select = document.createElement("select");
    select.innerHTML = '<option value="">選擇…</option>';
    const airspaceFeature = {
      properties: { name: "紅區A", color: "紅區", category: "機場四周禁止施放範圍" },
      geometry: {
        type: "Polygon",
        coordinates: [[[120.5, 24.1], [120.7, 24.1], [120.7, 24.3], [120.5, 24.1]]],
      },
    };
    const onZone = vi.fn();
    const onAirspace = vi.fn();
    wireZoneBrowser({
      select,
      zones: [{ properties: { id: "中1", name: "甲", district: "西屯區" } }] as never,
      airspace: [airspaceFeature] as never,
      onZone,
      onAirspace,
    });
    expect(select.querySelectorAll("optgroup").length).toBeGreaterThanOrEqual(2);

    select.value = "中1";
    select.dispatchEvent(new Event("change"));
    expect(onZone).toHaveBeenCalledWith("中1");

    select.value = "caa:紅區A";
    select.dispatchEvent(new Event("change"));
    expect(onAirspace).toHaveBeenCalledWith(airspaceFeature);
  });

  it("民航局名稱對不到 feature 時不呼叫 onAirspace(不猜)", () => {
    const select = document.createElement("select");
    select.innerHTML = '<option value="">選擇…</option><option value="caa:不存在">x</option>';
    const onAirspace = vi.fn();
    wireZoneBrowser({ select, zones: [] as never, airspace: [] as never, onZone: vi.fn(), onAirspace });
    select.value = "caa:不存在";
    select.dispatchEvent(new Event("change"));
    expect(onAirspace).not.toHaveBeenCalled();
  });
});
