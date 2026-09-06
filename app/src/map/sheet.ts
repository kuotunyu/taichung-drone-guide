// 側欄(桌機)/ 底部抽屜(≤820px)的 DOM 控制器(規格 §4.2、§8)。
// 它擁有 #mapDetailPanel 的三段結構:head(標題)/ body(唯一會捲動的區域)/ foot(資料
// 狀態與免責,永遠看得到)。所有寫面板的路徑都經過這裡——計畫 17 之前 setHtml("mapDetailPanel")
// 整個換 innerHTML,會把 head / foot 一起清掉(這正是計畫 17 把圖例搬出面板的原因)。
//
// body 裡有兩個互斥的容器:#mapHitList(點擊 / 下拉 / 搜尋的結果)與 #gpsResult(定位查詢)。
// 部署驗證第 14 項查 #gpsResult 含「尚未查詢」,所以 reset() 要把 GPS 提示放回去。

export interface MapSheetElements {
  root: HTMLElement;
  body: HTMLElement;
  title: HTMLElement;
  subtitle: HTMLElement;
  hitList: HTMLElement;
  gps: HTMLElement;
  toggle: HTMLButtonElement;
}

export interface MapSheetOptions {
  emptyHtml: string;
  /** 函式而非字串:manifest 可能晚到,處數要看當下的值 */
  gpsPromptHtml(): string;
  defaultTitle?: string;
}

export interface MapSheet {
  setTitle(title: string, subtitle?: string | null): void;
  /** 寫入點擊 / 下拉 / 搜尋的結果,並清掉定位查詢的結果 */
  showHits(html: string): void;
  /** 準備顯示定位查詢:清掉清單、標題改「定位查詢」。結果本身由 gps controller 寫進 #gpsResult */
  showGps(): void;
  reset(): void;
  setExpanded(next: boolean): void;
  isExpanded(): boolean;
  /** 給 map.setPadding 用:桌機是側欄寬 + 間距,手機是抽屜收合高 */
  measurePadding(): { top: number; right: number; bottom: number; left: number };
  updateScrollHints(): void;
}

export const SHEET_COLLAPSED_HEIGHT = 132;
export const SHEET_DESKTOP_GAP = 32;
export const MOBILE_QUERY = "(max-width: 820px)";
const DEFAULT_TITLE = "點地圖任一處查詢";

export function createMapSheet(elements: MapSheetElements, options: MapSheetOptions): MapSheet {
  let expanded = false;

  function isMobile(): boolean {
    return typeof window.matchMedia === "function" && window.matchMedia(MOBILE_QUERY).matches;
  }

  // body 內容超出時,head 底緣與 foot 上緣各出現一條漸層(stage.css 的 .is-scrolled-top /
  // .can-scroll-down)。使用者 2026-09-06 回報「太下面的字根本看不到」,就是沒有這個提示。
  function updateScrollHints(): void {
    const { body, root } = elements;
    root.classList.toggle("is-scrolled-top", body.scrollTop > 0);
    root.classList.toggle("can-scroll-down", body.scrollTop + body.clientHeight < body.scrollHeight - 1);
  }

  function setTitle(title: string, subtitle: string | null = null): void {
    elements.title.textContent = title;
    elements.subtitle.textContent = subtitle ?? "";
  }

  function showHits(html: string): void {
    elements.gps.innerHTML = "";
    elements.hitList.innerHTML = html;
    elements.body.scrollTop = 0;
    updateScrollHints();
  }

  function showGps(): void {
    elements.hitList.innerHTML = "";
    setTitle("定位查詢", null);
    elements.body.scrollTop = 0;
  }

  function reset(): void {
    setTitle(options.defaultTitle ?? DEFAULT_TITLE, null);
    elements.hitList.innerHTML = options.emptyHtml;
    elements.gps.innerHTML = options.gpsPromptHtml();
    elements.body.scrollTop = 0;
    updateScrollHints();
  }

  function setExpanded(next: boolean): void {
    expanded = next;
    elements.root.classList.toggle("is-expanded", next);
    elements.toggle.setAttribute("aria-expanded", next ? "true" : "false");
    elements.toggle.setAttribute("aria-label", next ? "收合查詢結果" : "展開查詢結果");
  }

  function measurePadding(): { top: number; right: number; bottom: number; left: number } {
    if (isMobile()) return { top: 0, right: 0, bottom: SHEET_COLLAPSED_HEIGHT, left: 0 };
    return {
      top: 0,
      right: Math.round(elements.root.getBoundingClientRect().width) + SHEET_DESKTOP_GAP,
      bottom: 0,
      left: 0,
    };
  }

  elements.body.addEventListener("scroll", updateScrollHints, { passive: true });
  elements.toggle.addEventListener("click", () => setExpanded(!expanded));
  // 手機:點 head 任何地方都切換,連結與按鈕除外(它們有自己的事;toggle 已經綁在上面)
  elements.root.querySelector(".map-sheet__head")?.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("a, button")) return;
    if (isMobile()) setExpanded(!expanded);
  });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(updateScrollHints).observe(elements.body);
  setExpanded(false);

  return {
    setTitle,
    showHits,
    showGps,
    reset,
    setExpanded,
    isExpanded: () => expanded,
    measurePadding,
    updateScrollHints,
  };
}
