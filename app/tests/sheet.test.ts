// 側欄三段式控制器(規格 §4.2、§8)。head / foot 是固定子節點,所有寫面板的路徑都經過這裡,
// 不再有 setHtml("mapDetailPanel") 整個換 innerHTML(那會把 head / foot 一起清掉)。
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMapSheet, MOBILE_QUERY, SHEET_COLLAPSED_HEIGHT, SHEET_DESKTOP_GAP } from "../src/map/sheet.ts";

function mount(mobile = false) {
  document.body.innerHTML = `
    <aside id="root" class="map-sheet">
      <header class="map-sheet__head">
        <div class="map-sheet__titles"><p id="sub" class="map-sheet__subtitle"></p><h3 id="title" class="map-sheet__title"></h3></div>
        <button id="toggle" type="button" aria-expanded="false"></button>
      </header>
      <div id="body" class="map-sheet__body"><div id="hits"></div><section id="gps"></section></div>
      <footer class="map-sheet__foot"><p id="status"></p></footer>
    </aside>`;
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
    },
    { emptyHtml: "<p>空</p>", gpsPromptHtml: () => "<p>尚未查詢</p>" },
  );
  return { sheet, q: (id: string) => document.getElementById(id)! };
}

afterEach(() => {
  document.body.innerHTML = "";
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

  it("展開 / 收合:class 與 aria-expanded 同步;點 toggle 切換", () => {
    const { sheet, q } = mount();
    expect(q("toggle").getAttribute("aria-expanded")).toBe("false");
    sheet.setExpanded(true);
    expect(q("root").classList.contains("is-expanded")).toBe(true);
    expect(q("toggle").getAttribute("aria-expanded")).toBe("true");
    q("toggle").click();
    expect(sheet.isExpanded()).toBe(false);
  });

  it("measurePadding:桌機回側欄寬 + 間距在 right;手機回收合高在 bottom", () => {
    const desktop = mount(false).sheet.measurePadding();
    expect(desktop).toEqual({ top: 0, right: SHEET_DESKTOP_GAP, bottom: 0, left: 0 }); // jsdom 的寬是 0
    const mobile = mount(true).sheet.measurePadding();
    expect(mobile).toEqual({ top: 0, right: 0, bottom: SHEET_COLLAPSED_HEIGHT, left: 0 });
  });

  it("手機:點 head(非按鈕)也切換;桌機不切換", () => {
    const m = mount(true);
    m.q("title").click();
    expect(m.sheet.isExpanded()).toBe(true);
    const d = mount(false);
    d.q("title").click();
    expect(d.sheet.isExpanded()).toBe(false);
  });
});
