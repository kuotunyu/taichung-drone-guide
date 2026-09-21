// 窄螢幕時工具列的下拉與等級篩選要搬進「⋯」選單,不是被藏掉(規格 §8)。
import { describe, expect, it, vi } from "vitest";
import { createToolbarLayout, TOOLBAR_COMPACT_QUERY } from "../src/map/controllers/toolbarLayout.ts";

function mount() {
  document.body.innerHTML = `
    <div class="map-toolbar">
      <form id="f"></form>
      <select id="point"></select>
      <select id="zone"></select>
      <div id="level"></div>
      <details class="more"><div class="menu"><div id="view"></div><button id="terrain"></button></div></details>
      <button id="gps"></button>
    </div>`;
  const items = ["point", "zone", "level"].map((id) => document.getElementById(id)!);
  return {
    items,
    anchor: document.querySelector(".more")!,
    menuAnchor: document.getElementById("view")!,
    ids: (selector: string) => Array.from(document.querySelectorAll(`${selector} > *`)).map((e) => e.id || e.className),
  };
}

function fakeMql(matches: boolean) {
  const handlers: (() => void)[] = [];
  return {
    matches,
    addEventListener: vi.fn((_type: "change", h: () => void) => handlers.push(h)),
    fire(next: boolean) {
      this.matches = next;
      handlers.forEach((h) => h());
    },
  };
}

describe("createToolbarLayout", () => {
  it("工具列收納斷點獨立於 820px 手機抽屜斷點", () => {
    expect(TOOLBAR_COMPACT_QUERY).toBe("(max-width: 1366px)");
  });
  it("寬螢幕:三個元素留在工具列、插在「⋯」之前", () => {
    const { items, anchor, menuAnchor, ids } = mount();
    createToolbarLayout(fakeMql(false), { anchor, menuAnchor, items });
    expect(ids(".map-toolbar")).toEqual(["f", "point", "zone", "level", "more", "gps"]);
    expect(ids(".menu")).toEqual(["view", "terrain"]);
  });

  it("窄螢幕:三個元素搬進「⋯」選單,排在視角按鈕之前,順序不變", () => {
    const { items, anchor, menuAnchor, ids } = mount();
    createToolbarLayout(fakeMql(true), { anchor, menuAnchor, items });
    expect(ids(".map-toolbar")).toEqual(["f", "more", "gps"]);
    expect(ids(".menu")).toEqual(["point", "zone", "level", "view", "terrain"]);
  });

  it("斷點變化時來回搬,且不會複製節點(同一個元素只會有一份)", () => {
    const { items, anchor, menuAnchor, ids } = mount();
    const mql = fakeMql(false);
    createToolbarLayout(mql, { anchor, menuAnchor, items });
    mql.fire(true);
    expect(ids(".menu")).toEqual(["point", "zone", "level", "view", "terrain"]);
    mql.fire(false);
    expect(ids(".map-toolbar")).toEqual(["f", "point", "zone", "level", "more", "gps"]);
    expect(document.querySelectorAll("#zone")).toHaveLength(1);
  });

  it("重複套用是冪等的", () => {
    const { items, anchor, menuAnchor, ids } = mount();
    const layout = createToolbarLayout(fakeMql(true), { anchor, menuAnchor, items });
    layout.apply();
    layout.apply();
    expect(ids(".menu")).toEqual(["point", "zone", "level", "view", "terrain"]);
  });
});
