// 側欄三段式控制器(規格 §4.2、§8;計畫 23 規格 S4 三態)。head / foot 是固定子節點,所有寫面板的路徑都經過這裡,
// 不再有 setHtml("mapDetailPanel") 整個換 innerHTML(那會把 head / foot 一起清掉)。
// jsdom 沒有版面:高度一律 0、沒有 ResizeObserver,鎖的是狀態、屬性、文字與 inert;高度由 e2e/mapSheet.spec.ts 量。
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMapSheet,
  MOBILE_QUERY,
  SHEET_COLLAPSED_HEIGHT,
  SHEET_DESKTOP_GAP,
  SHEET_HALF_RATIO,
  SHEET_SIZE_LABEL,
  SHEET_TOGGLE_LABEL,
} from "../src/map/sheet.ts";

function mount(mobile = false, onLayoutChange?: (state: string) => void) {
  document.body.innerHTML = `
    <div id="stage" class="map-stage">
    <aside id="root" class="map-sheet">
      <header class="map-sheet__head">
        <div class="map-sheet__titles"><h3 id="title" class="map-sheet__title"></h3><p id="sub" class="map-sheet__subtitle"></p></div>
        <button id="toggle" type="button" aria-expanded="false"><span class="map-sheet__handle-label">展開結果</span><span class="map-sheet__handle-icon" aria-hidden="true">⌃</span></button>
        <button id="size" type="button" hidden>完整結果</button>
      </header>
      <div id="body" class="map-sheet__body"><div id="hits"></div><section id="gps"></section></div>
      <footer class="map-sheet__foot"><p id="status"></p></footer>
    </aside>
    </div>`;
  window.matchMedia = vi.fn((query: string) => ({ matches: mobile && query === MOBILE_QUERY }) as MediaQueryList);
  const sheet = createMapSheet(
    {
      root: document.getElementById("root")!,
      body: document.getElementById("body")!,
      title: document.getElementById("title")!,
      subtitle: document.getElementById("sub")!,
      hitList: document.getElementById("hits")!,
      gps: document.getElementById("gps")!,
      toggle: document.getElementById("toggle") as HTMLButtonElement,
      size: document.getElementById("size") as HTMLButtonElement,
    },
    { emptyHtml: "<p>空</p>", gpsPromptHtml: () => "<p>尚未查詢</p>", onLayoutChange },
  );
  return { sheet, q: (id: string) => document.getElementById(id)! };
}

afterEach(() => {
  document.body.innerHTML = "";
});

it("等待過場與連續兩幀相同的實際版面才允許導航，取消不留下回呼", async () => {
  const { sheet, q } = mount(true);
  let height = 350;
  let running = true;
  q("root").getBoundingClientRect = () => ({ height, width: 390 }) as DOMRect;
  q("root").getAnimations = () => running ? [{ playState: "running" } as Animation] : [];
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frames.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => frames.delete(key));
  const frame = async () => {
    const callbacks = [...frames.values()]; frames.clear();
    callbacks.forEach(callback => callback(0));
    await Promise.resolve();
  };
  try {
    let ready = false;
    const controller = new AbortController();
    const wait = sheet.whenLayoutSettled(controller.signal).then(value => { ready = value; });
    await frame();
    height = 132;
    await frame();
    expect(ready).toBe(false);
    running = false;
    await frame();
    await frame();
    await wait;
    expect(ready).toBe(true);
    const cancelled = new AbortController();
    const pending = sheet.whenLayoutSettled(cancelled.signal);
    cancelled.abort();
    expect(await pending).toBe(false);
    expect(frames.size).toBe(0);
  } finally { vi.unstubAllGlobals(); }
});

describe("createMapSheet", () => {
  it("reset:預設標題、空狀態進 hitList、GPS 提示進 gps;head / foot 都還在", () => {
    const { sheet, q } = mount();
    sheet.reset();
    expect(q("title").textContent).toBe("點地圖任一處查詢");
    expect(q("hits").innerHTML).toBe("<p>空</p>");
    expect(q("gps").innerHTML).toBe("<p>尚未查詢</p>");
    expect(q("status")).toBeTruthy();
  });

  it("showHits 清掉 GPS 結果;showGps 清掉清單並把標題改成「定位查詢」——兩者互斥", () => {
    const { sheet, q } = mount();
    sheet.reset();
    sheet.setTitle("中1 臺中國家歌劇院", "西區");
    sheet.showHits("<p>清單</p>");
    expect(q("hits").innerHTML).toBe("<p>清單</p>");
    expect(q("gps").innerHTML).toBe("");
    expect(q("sub").textContent).toBe("西區");
    sheet.showGps();
    expect(q("hits").innerHTML).toBe("");
    expect(q("title").textContent).toBe("定位查詢");
    expect(q("sub").textContent).toBe("");
  });

  it("measurePadding:桌機回側欄寬 + 間距在 right;手機 peek 回收合高在 bottom(jsdom 量不到實高用後備值)", () => {
    const desktop = mount(false).sheet.measurePadding();
    expect(desktop).toEqual({ top: 0, right: SHEET_DESKTOP_GAP, bottom: 0, left: 0 }); // jsdom 的寬是 0
    const mobile = mount(true).sheet.measurePadding();
    expect(mobile).toEqual({ top: 0, right: 0, bottom: SHEET_COLLAPSED_HEIGHT, left: 0 });
  });
});

// 計畫 23 規格 S4(規格變更,02 文件 A04):二態 setExpanded / isExpanded 改成三態與兩顆具名鈕。
describe("createMapSheet 三態(手機)", () => {
  it("建立時是 peek:aria-expanded false、「展開結果」、完整結果鈕 hidden、body 與 foot inert", () => {
    const { sheet, q } = mount(true);
    expect(sheet.getState()).toBe("peek");
    expect(q("root").dataset.sheetState).toBe("peek");
    expect(q("toggle").getAttribute("aria-expanded")).toBe("false");
    expect(q("toggle").textContent).toContain(SHEET_TOGGLE_LABEL.collapsed);
    expect((q("size") as HTMLButtonElement).hidden).toBe(true);
    expect(q("body").inert).toBe(true);
    expect(q("root").querySelector<HTMLElement>(".map-sheet__foot")!.inert).toBe(true);
  });

  it("setState 同步 data-sheet-state / aria-expanded / 兩顆鈕的文字與 hidden / inert;圖示 span 留著", () => {
    const { sheet, q } = mount(true);
    sheet.setState("half");
    expect(q("root").dataset.sheetState).toBe("half");
    expect(q("toggle").getAttribute("aria-expanded")).toBe("true");
    expect(q("toggle").querySelector(".map-sheet__handle-label")!.textContent).toBe(SHEET_TOGGLE_LABEL.expanded);
    expect(q("toggle").querySelector(".map-sheet__handle-icon"), "換文字不能把圖示 span 換掉").not.toBeNull();
    expect((q("size") as HTMLButtonElement).hidden).toBe(false);
    expect(q("size").textContent).toBe(SHEET_SIZE_LABEL.half);
    expect(q("body").inert).toBe(false);
    sheet.setState("full");
    expect(q("size").textContent).toBe(SHEET_SIZE_LABEL.full);
    expect(q("toggle").getAttribute("aria-expanded")).toBe("true");
    sheet.setState("peek");
    expect((q("size") as HTMLButtonElement).hidden).toBe(true);
    expect(q("body").inert).toBe(true);
  });

  it("展開結果鈕:peek → half → peek;完整結果鈕:half → full → half;從 full 收合再展開回到 full(記住上次)", () => {
    const { sheet, q } = mount(true);
    q("toggle").click();
    expect(sheet.getState()).toBe("half");
    q("size").click();
    expect(sheet.getState()).toBe("full");
    q("size").click();
    expect(sheet.getState()).toBe("half");
    q("size").click();
    q("toggle").click();
    expect(sheet.getState()).toBe("peek");
    q("toggle").click();
    expect(sheet.getState(), "上次是 full 就回到 full").toBe("full");
  });

  it("手機:點 head(非按鈕、非連結)等同展開結果鈕;桌機不動", () => {
    const m = mount(true);
    m.q("title").click();
    expect(m.sheet.getState()).toBe("half");
    m.q("title").click();
    expect(m.sheet.getState()).toBe("peek");
    const d = mount(false);
    d.q("title").click();
    expect(d.sheet.getState()).toBe("peek");
  });

  // 計畫 27(review 第二輪 N01,規格 S4 變更):計畫 23 的 suppressAutoOpen 拿掉了——手動收合只收合
  // 目前這份結果,之後每一次明確查詢仍然 peek → half。這條原本斷言「收合過就不再自動展開」,改寫。
  it("reveal:peek → half;已在 half / full 不打擾;手動收合後的新查詢仍然 → half", () => {
    const { sheet, q } = mount(true);
    sheet.reveal();
    expect(sheet.getState()).toBe("half");
    q("size").click();
    sheet.reveal();
    expect(sheet.getState(), "full 不被打回 half").toBe("full");
    q("toggle").click(); // 使用者手動收合
    expect(sheet.getState()).toBe("peek");
    sheet.reveal(); // 新的查詢結果
    expect(sheet.getState(), "收合後的新查詢仍然自動半開(review R08)").toBe("half");
    q("toggle").click(); // 再收合
    q("toggle").click(); // 手動展開:回到上次展開的大小(half)
    expect(sheet.getState()).toBe("half");
    sheet.setState("peek"); // 程式收合(reset / restore)
    sheet.reveal();
    expect(sheet.getState(), "自動展開一律 half(上半地圖還在),不管上次手動開到多大").toBe("half");
  });

  it("桌機:reveal 無作用、inert 永遠 false、setState 只動屬性", () => {
    const { sheet, q } = mount(false);
    sheet.reveal();
    expect(sheet.getState()).toBe("peek");
    expect(q("body").inert).toBe(false);
    sheet.setState("half");
    expect(q("body").inert).toBe(false);
    expect(q("root").dataset.sheetState).toBe("half");
  });

  it("reset 回 peek(不動使用者的收合記號)", () => {
    const { sheet } = mount(true);
    sheet.setState("full");
    sheet.reset();
    expect(sheet.getState()).toBe("peek");
    sheet.reveal();
    expect(sheet.getState(), "reset 不是使用者收合,之後仍會自動展開").toBe("half");
  });

  it("measurePadding:half 還沒長到位用舞台高 × 0.45 估;full 也用 half 的值,不把 padding 推到全高", () => {
    const { sheet, q } = mount(true);
    q("stage").getBoundingClientRect = () => ({ height: 700, width: 375 }) as DOMRect;
    sheet.setState("half");
    expect(sheet.measurePadding().bottom).toBe(Math.round(700 * SHEET_HALF_RATIO));
    sheet.setState("full");
    expect(sheet.measurePadding().bottom).toBe(Math.round(700 * SHEET_HALF_RATIO));
  });

  it("onLayoutChange:每次 setState 都被叫、帶新狀態;建立時的初始 peek 不叫(呼叫端的 sheet 還沒指派完)", () => {
    const calls: string[] = [];
    const { sheet, q } = mount(true, (state) => calls.push(state));
    expect(calls).toEqual([]);
    sheet.setState("half");
    q("size").click();
    sheet.reset();
    expect(calls).toEqual(["half", "full", "peek"]);
  });
});
