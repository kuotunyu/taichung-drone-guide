import { beforeEach, describe, expect, it, vi } from "vitest";
import { createViewControls } from "../src/map/controllers/viewControls.ts";

function mount() {
  document.body.innerHTML = '<div id="views"></div><div id="levels"></div><button id="reset"></button>';
  const deps = {
    viewContainer: document.getElementById("views")!,
    levelContainer: document.getElementById("levels")!,
    resetButton: document.getElementById("reset")!,
    fitView: vi.fn(),
    applyLevel: vi.fn(),
    onViewChosen: vi.fn(),
    persist: vi.fn(),
  };
  const controls = createViewControls(deps);
  return { controls, deps };
}

describe("createViewControls", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("渲染 5 個視角按鈕與 4 個等級按鈕", () => {
    mount();
    expect(document.querySelectorAll("[data-map-view]")).toHaveLength(5);
    expect(document.querySelectorAll("[data-map-level]")).toHaveLength(4);
  });

  it("等級群組第一個子元素是群組標籤「教學標記等級」(計畫 23:手機的「⋯」選單靠這個 class 放出它)", () => {
    mount();
    const label = document.getElementById("levels")!.firstElementChild!;
    expect(label.matches("span.map-filter-group__label")).toBe(true);
    expect(label.textContent).toBe("教學標記等級");
  });

  it("點視角:fitView、清選取、標 active、持久化 view 並清空選取欄位", () => {
    const { controls, deps } = mount();
    document.querySelector<HTMLElement>('[data-map-view="coast"]')!.click();
    expect(deps.fitView).toHaveBeenCalledWith("coast");
    expect(deps.onViewChosen).toHaveBeenCalled();
    expect(controls.getView()).toBe("coast");
    expect(document.querySelector('[data-map-view="coast"]')!.classList.contains("active")).toBe(true);
    expect(deps.persist).toHaveBeenLastCalledWith({
      view: "coast",
      selectedDistrict: "",
      selectedPointId: null,
      selectedZoneId: null,
    });
    expect(document.querySelector('[data-map-view="coast"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('[data-map-view="all"]')!.getAttribute("aria-pressed")).toBe("false");
  });

  it("重設:回全臺中視角", () => {
    const { controls, deps } = mount();
    document.getElementById("reset")!.click();
    expect(deps.fitView).toHaveBeenCalledWith("all");
    expect(controls.getView()).toBe("all");
    expect(deps.persist).toHaveBeenLastCalledWith({
      view: "all",
      selectedDistrict: "",
      selectedPointId: null,
      selectedZoneId: null,
    });
  });

  it("點等級:applyLevel、標 active、只持久化 queryLevel", () => {
    const { controls, deps } = mount();
    document.querySelector<HTMLElement>('[data-map-level="極高"]')!.click();
    expect(deps.applyLevel).toHaveBeenCalledWith("極高");
    expect(controls.getLevel()).toBe("極高");
    expect(deps.persist).toHaveBeenLastCalledWith({ queryLevel: "極高" });
    expect(document.querySelector('[data-map-level="極高"]')!.getAttribute("aria-pressed")).toBe("true");
  });

  it("markCustom:視角變自訂,沒有任何視角按鈕 active,不持久化", () => {
    const { controls, deps } = mount();
    controls.markCustom();
    expect(controls.getView()).toBe("custom");
    expect(document.querySelectorAll("[data-map-view].active")).toHaveLength(0);
    expect(document.querySelectorAll('[data-map-view][aria-pressed="true"]')).toHaveLength(0);
    expect(deps.persist).not.toHaveBeenCalled();
  });

  it("restore:套用等級、視角;fitDefault=true 時飛到 all,false 時不動相機", () => {
    const a = mount();
    a.controls.restore({ view: "custom", queryLevel: "高" }, { fitDefault: false });
    expect(a.deps.applyLevel).toHaveBeenCalledWith("高");
    expect(a.deps.fitView).not.toHaveBeenCalled();
    expect(a.controls.getView()).toBe("custom");

    const b = mount();
    b.controls.restore({ view: "all", queryLevel: "all" }, { fitDefault: true });
    expect(b.deps.fitView).toHaveBeenCalledWith("all");
    expect(b.deps.persist).not.toHaveBeenCalled();
  });
});

it("清理選取與版面先於每次 fit，包括重複視角與重設", () => {
  const { deps } = mount();
  const calls: string[] = [];
  deps.onViewChosen.mockImplementation(() => calls.push("clear"));
  deps.fitView.mockImplementation(() => calls.push("fit"));
  document.querySelector<HTMLElement>('[data-map-view="coast"]')!.click();
  document.querySelector<HTMLElement>('[data-map-view="coast"]')!.click();
  deps.resetButton.click();
  expect(calls).toEqual(["clear", "fit", "clear", "fit", "clear", "fit"]);
});
