import { describe, expect, it, vi } from "vitest";
import { CAA_OPTION_PREFIX, bindZoneSelect } from "../src/map/controllers/zoneSelect.ts";

function mount() {
  const select = document.createElement("select");
  select.innerHTML =
    '<option value="">選擇…</option><option value="中1">中1</option>' +
    `<option value="${CAA_OPTION_PREFIX}紅區A">紅區A</option>`;
  const deps = { onZone: vi.fn(), onAirspace: vi.fn() };
  bindZoneSelect(select, deps);
  return { select, deps };
}

describe("bindZoneSelect", () => {
  it("選場域 → onZone(id);選民航局 → onAirspace(name);選空白不回呼", () => {
    const { select, deps } = mount();
    select.value = "中1";
    select.dispatchEvent(new Event("change"));
    expect(deps.onZone).toHaveBeenCalledWith("中1");
    select.value = `${CAA_OPTION_PREFIX}紅區A`;
    select.dispatchEvent(new Event("change"));
    expect(deps.onAirspace).toHaveBeenCalledWith("紅區A");
    select.value = "";
    select.dispatchEvent(new Event("change"));
    expect(deps.onZone).toHaveBeenCalledTimes(1);
    expect(deps.onAirspace).toHaveBeenCalledTimes(1);
  });
});
