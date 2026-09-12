// 計畫 25 Task 1(02 文件 W03):三個浮動面板互斥、點外側關閉、點地圖那一下不連帶查詢。
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createPanelGroup, detailsPanel, type PanelGroupPanel } from "../src/map/controllers/panelGroup.ts";

function setup(): {
  more: HTMLDetailsElement;
  layers: HTMLDetailsElement;
  nav: PanelGroupPanel;
  navHeader: HTMLElement;
  navButton: HTMLButtonElement;
  map: HTMLElement;
  zoomButton: HTMLElement;
} {
  document.body.innerHTML = [
    '<header class="site-header">',
    '  <button id="navToggle" type="button" aria-expanded="false">選單</button>',
    '  <nav id="siteNav"><a href="#map">地圖</a></nav>',
    "</header>",
    '<div class="map-stage__canvas">',
    '  <div id="map" class="maplibre-container">',
    '    <div class="maplibregl-ctrl maplibregl-ctrl-group"><button id="zoomIn" type="button">+</button></div>',
    "  </div>",
    '  <details class="map-toolbar__more"><summary id="moreSummary">⋯</summary><div><button id="resetView" type="button">重設視角</button></div></details>',
    '  <details id="mapLayersPopover"><summary id="layersSummary">圖層</summary><div><input id="layerToggle" type="checkbox" /></div></details>',
    "</div>",
  ].join("");
  const navHeader = document.querySelector<HTMLElement>(".site-header")!;
  const navButton = document.getElementById("navToggle") as HTMLButtonElement;
  const openListeners: (() => void)[] = [];
  const nav: PanelGroupPanel = {
    element: navHeader,
    isOpen: () => navHeader.classList.contains("is-nav-open"),
    close: () => navHeader.classList.remove("is-nav-open"),
    trigger: () => navButton,
    subscribe: (onOpen) => openListeners.push(onOpen),
  };
  // 測試替身要和 shell.ts 的真品一樣:開啟時通知
  navButton.addEventListener("click", () => {
    navHeader.classList.add("is-nav-open");
    for (const listener of openListeners) listener();
  });
  return {
    more: document.querySelector<HTMLDetailsElement>(".map-toolbar__more")!,
    layers: document.getElementById("mapLayersPopover") as HTMLDetailsElement,
    nav,
    navHeader,
    navButton,
    map: document.getElementById("map")!,
    zoomButton: document.getElementById("zoomIn")!,
  };
}

/** <details> 的 open 由程式設定時 jsdom 不會自己發 toggle,手動補一次(瀏覽器會發) */
function open(details: HTMLDetailsElement): void {
  details.open = true;
  details.dispatchEvent(new Event("toggle"));
}

function pointerDownThenClick(target: HTMLElement): { down: MouseEvent; click: MouseEvent } {
  const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  target.dispatchEvent(down);
  const click = new MouseEvent("click", { bubbles: true, cancelable: true });
  target.dispatchEvent(click);
  return { down, click };
}

describe("createPanelGroup(面板互斥)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("打開一個面板會關掉另一個", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    open(els.more);
    expect(els.more.open).toBe(true);
    open(els.layers);
    expect(els.layers.open).toBe(true);
    expect(els.more.open).toBe(false);
  });

  it("打開頁首選單會關掉地圖的兩個面板", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    open(els.more);
    els.navButton.click();
    expect(els.nav.isOpen()).toBe(true);
    expect(els.more.open).toBe(false);
  });

  it("打開地圖面板會關掉頁首選單", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    els.navButton.click();
    open(els.layers);
    expect(els.nav.isOpen()).toBe(false);
    expect(els.layers.open).toBe(true);
  });

  it("點面板裡面不會關閉面板", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    open(els.more);
    pointerDownThenClick(document.getElementById("resetView")!);
    expect(els.more.open).toBe(true);
  });

  it("點地圖:面板關閉,而且那一次 mousedown 與 click 都不會傳到地圖", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    const mapListener = vi.fn();
    els.map.addEventListener("mousedown", mapListener);
    els.map.addEventListener("click", mapListener);
    open(els.more);
    pointerDownThenClick(els.map);
    expect(els.more.open).toBe(false);
    expect(mapListener).not.toHaveBeenCalled();
  });

  it("第二次點地圖會傳到地圖(面板已經關了)", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    const mapListener = vi.fn();
    els.map.addEventListener("click", mapListener);
    open(els.more);
    pointerDownThenClick(els.map);
    pointerDownThenClick(els.map);
    expect(mapListener).toHaveBeenCalledTimes(1);
  });

  it("觸控也擋得住:touchstart 不會傳到地圖", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    const mapListener = vi.fn();
    els.map.addEventListener("touchstart", mapListener);
    els.map.addEventListener("click", mapListener);
    open(els.more);
    els.map.dispatchEvent(new Event("touchstart", { bubbles: true, cancelable: true }));
    els.map.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(els.more.open).toBe(false);
    expect(mapListener).not.toHaveBeenCalled();
  });

  it("地圖控制項(縮放、署名)只關面板,事件照常送到控制項", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    const zoomListener = vi.fn();
    els.zoomButton.addEventListener("click", zoomListener);
    open(els.more);
    pointerDownThenClick(els.zoomButton);
    expect(els.more.open).toBe(false);
    expect(zoomListener).toHaveBeenCalledTimes(1);
  });

  it("點面板外的非地圖區域:關面板,但不吞事件", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    const outside = document.createElement("button");
    document.body.append(outside);
    const listener = vi.fn();
    outside.addEventListener("click", listener);
    open(els.more);
    pointerDownThenClick(outside);
    expect(els.more.open).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("關閉時焦點若在面板內,還給觸發鈕", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    open(els.layers);
    document.getElementById("layerToggle")!.focus();
    expect(document.activeElement?.id).toBe("layerToggle");
    pointerDownThenClick(els.map);
    expect(els.layers.open).toBe(false);
    expect(document.activeElement?.id).toBe("layersSummary");
  });

  it("焦點不在面板內時不搶焦點", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    const elsewhere = document.createElement("input");
    document.body.append(elsewhere);
    open(els.more);
    elsewhere.focus();
    pointerDownThenClick(els.map);
    expect(els.more.open).toBe(false);
    expect(document.activeElement).toBe(elsewhere);
  });

  it("沒有面板開著時完全不插手地圖點擊", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    const mapListener = vi.fn();
    els.map.addEventListener("click", mapListener);
    pointerDownThenClick(els.map);
    expect(mapListener).toHaveBeenCalledTimes(1);
  });

  it("關閉面板不動圖層勾選狀態", () => {
    const els = setup();
    createPanelGroup([els.nav, detailsPanel(els.more), detailsPanel(els.layers)]);
    const toggle = document.getElementById("layerToggle") as HTMLInputElement;
    open(els.layers);
    toggle.checked = true;
    pointerDownThenClick(els.map);
    expect(els.layers.open).toBe(false);
    expect(toggle.checked).toBe(true);
  });
});
