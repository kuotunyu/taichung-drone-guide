import { describe, expect, it, vi } from "vitest";
import { populateLandmarkSelect } from "../src/map/controllers/landmarkSelect.ts";

const points = [
  { properties: { id: "map-001", title: "清泉崗機場" } },
  { properties: { id: "map-002", title: "逢甲夜市" } },
] as never;

describe("populateLandmarkSelect", () => {
  it("在既有的第一個 option 之後加入所有地標,change 時回呼 id", () => {
    const select = document.createElement("select");
    select.innerHTML = '<option value="">選擇地標…</option>';
    const onChoose = vi.fn();
    populateLandmarkSelect(select, points, onChoose);
    expect(select.options).toHaveLength(3);
    expect(select.options[1]!.value).toBe("map-001");
    select.value = "map-002";
    select.dispatchEvent(new Event("change"));
    expect(onChoose).toHaveBeenCalledWith("map-002");
  });

  it("選回空白選項時不回呼", () => {
    const select = document.createElement("select");
    select.innerHTML = '<option value="">選擇地標…</option>';
    const onChoose = vi.fn();
    populateLandmarkSelect(select, points, onChoose);
    select.value = "";
    select.dispatchEvent(new Event("change"));
    expect(onChoose).not.toHaveBeenCalled();
  });
});
