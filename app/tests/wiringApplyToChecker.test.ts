// 「帶入風險檢查器」:面板上的按鈕依 data-attribute 分流,把選到的東西轉成
// 風險表單的勾選狀態。這一層的價值在於「選了機場旁的場域,表單就自動勾起近機場」——
// 錯了使用者會拿到一個與他實際情境無關的分數。
import { describe, expect, it, vi } from "vitest";
import { wireApplyToChecker } from "../src/map/wiring/applyToChecker.ts";

function setupDom(): HTMLElement {
  document.body.innerHTML = `
    <div id="panel"></div>
    <input type="checkbox" id="nightInput">
    <input type="checkbox" id="airportInput">
    <input type="checkbox" id="crowdInput">
    <input type="checkbox" id="roadInput">
    <input type="checkbox" id="buildingInput">
  `;
  return document.getElementById("panel") as HTMLElement;
}

const index = {
  district: vi.fn(() => undefined),
  point: vi.fn((id: string) =>
    id === "p1"
      ? { id, title: "清泉崗機場旁", district: "西屯區", category: "機場", reason: "靠近機場", level: "極高" }
      : undefined,
  ),
  zone: vi.fn(() => undefined),
  airspace: vi.fn(() => undefined),
};

describe("wireApplyToChecker", () => {
  it("選到「機場」相關的標記時,自動勾起近機場,並通知呼叫端重算", () => {
    const panel = setupDom();
    const onChanged = vi.fn();
    const setDistrictSelectValue = vi.fn();
    wireApplyToChecker({ panel, index: index as never, onChanged, setDistrictSelectValue });

    panel.innerHTML = '<button data-apply-map-point="p1">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-point]")!.click();

    expect(setDistrictSelectValue).toHaveBeenCalledWith("西屯區");
    expect((document.getElementById("airportInput") as HTMLInputElement).checked).toBe(true);
    expect(onChanged).toHaveBeenCalled();
  });

  it("點面板上其他地方不會誤觸", () => {
    const panel = setupDom();
    const onChanged = vi.fn();
    wireApplyToChecker({
      panel,
      index: index as never,
      onChanged,
      setDistrictSelectValue: vi.fn(),
    });
    panel.innerHTML = "<p>沒有按鈕</p>";
    panel.querySelector("p")!.click();
    expect(onChanged).not.toHaveBeenCalled();
  });
});
