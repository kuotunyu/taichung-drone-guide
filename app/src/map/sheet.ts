// 側欄(桌機)/ 底部抽屜(≤820px)的 DOM 控制器(規格 §4.2、§8;計畫 23 規格 S4 的三態)。
// 它擁有 #mapDetailPanel 的三段結構:head(標題)/ body(唯一會捲動的區域)/ foot(資料
// 狀態與免責)。所有寫面板的路徑都經過這裡——計畫 17 之前 setHtml("mapDetailPanel")
// 整個換 innerHTML,會把 head / foot 一起清掉(這正是計畫 17 把圖例搬出面板的原因)。
//
// body 裡有兩個互斥的容器:#mapHitList(點擊 / 下拉 / 搜尋的結果)與 #gpsResult(定位查詢)。
// 部署驗證第 14 項查 #gpsResult 含「尚未查詢」,所以 reset() 要把 GPS 提示放回去。
//
// 手機的三態(計畫 23):peek(摘要:標題 + 第一項那一行)/ half(半開,上半地圖仍可操作)/
// full(蓋滿舞台,foot 才出現)。兩顆具名按鈕:「展開結果 ↔ 收合結果」(peek ↔ 上次的 half / full)
// 與「完整結果 ↔ 縮小結果」(half ↔ full)。查到結果會自動進 half(reveal),使用者手動收合過
// 就不再自動,直到他再手動展開。不做拖曳(規格 §14)。桌機沒有這些狀態,所有切換都是 no-op。

export type SheetState = "peek" | "half" | "full";
export const SHEET_TOGGLE_LABEL = { collapsed: "展開結果", expanded: "收合結果" } as const;
export const SHEET_SIZE_LABEL = { half: "完整結果", full: "縮小結果" } as const;

export interface MapSheetElements {
  root: HTMLElement;
  body: HTMLElement;
  title: HTMLElement;
  subtitle: HTMLElement;
  hitList: HTMLElement;
  gps: HTMLElement;
  /** 「展開結果 / 收合結果」:peek ↔ 上次的 half / full */
  toggle: HTMLButtonElement;
  /** 「完整結果 / 縮小結果」:half ↔ full;peek 時藏起來 */
  size: HTMLButtonElement;
}

export interface MapSheetOptions {
  emptyHtml: string;
  /** 函式而非字串:manifest 可能晚到,處數要看當下的值 */
  gpsPromptHtml(): string;
  defaultTitle?: string;
  /**
   * 狀態切換了,或抽屜的實高變了(CSS 過場跑完、轉向):main.ts 拿它重算 map.setPadding。
   * 建立時的初始 peek 不會叫它——那時呼叫端的 sheet 還沒指派完。
   */
  onLayoutChange?(state: SheetState): void;
}

export interface MapSheet {
  setTitle(title: string, subtitle?: string | null): void;
  /** 寫入點擊 / 下拉 / 搜尋的結果,並清掉定位查詢的結果 */
  showHits(html: string): void;
  /** 準備顯示定位查詢:清掉清單、標題改「定位查詢」。結果本身由 gps controller 寫進 #gpsResult */
  showGps(): void;
  /** 空狀態,並回到 peek(不動「使用者手動收合過」的記號) */
  reset(): void;
  setState(next: SheetState): void;
  getState(): SheetState;
  /** 有新結果:手機、peek、使用者沒有手動收合過 → half;已在 half / full 不打擾;桌機無作用 */
  reveal(): void;
  /** 給 map.setPadding 用:桌機是側欄寬 + 間距,手機是抽屜實高(full 時用 half 的高,fitBounds 才不會把場域擠到最上面) */
  measurePadding(): { top: number; right: number; bottom: number; left: number };
  /** 等待實際 CSS 過場與版面穩定；新導航或使用者操作取消時回傳 false。 */
  whenLayoutSettled(signal: AbortSignal): Promise<boolean>;
  updateScrollHints(): void;
}

/** peek 的高(stage.css 的 --sheet-peek);jsdom 量不到實高時的後備值 */
export const SHEET_COLLAPSED_HEIGHT = 132;
export const SHEET_DESKTOP_GAP = 32;
/** half 佔視窗的比例(stage.css 的 clamp(…, 45svh) 那個 45);抽屜還沒長到位、或在 full 時,padding 用它估 */
export const SHEET_HALF_RATIO = 0.45;
// 斷點的真正來源在 core/breakpoints.ts(計畫 24 Task 1 收斂);這裡保留原本的匯出名字
import { MOBILE_QUERY } from "../core/breakpoints.ts";

export { MOBILE_QUERY };
const DEFAULT_TITLE = "點地圖任一處查詢";

export function createMapSheet(elements: MapSheetElements, options: MapSheetOptions): MapSheet {
  let state: SheetState = "peek";
  let lastExpanded: Exclude<SheetState, "peek"> = "half";
  /** 上次量到的 half 實高;full 時 measurePadding 用它 */
  let halfHeight: number | null = null;
  let publishedHeight = 0;
  const stage = elements.root.closest<HTMLElement>(".map-stage");
  const foot = elements.root.querySelector<HTMLElement>(".map-sheet__foot");
  const toggleLabel = elements.toggle.querySelector<HTMLElement>(".map-sheet__handle-label") ?? elements.toggle;

  function isMobile(): boolean {
    return typeof window.matchMedia === "function" && window.matchMedia(MOBILE_QUERY).matches;
  }

  function rootHeight(): number {
    return Math.round(elements.root.getBoundingClientRect().height);
  }

  // body 內容超出時,head 底緣與 foot 上緣各出現一條漸層(stage.css 的 .is-scrolled-top /
  // .can-scroll-down)。使用者 2026-09-06 回報「太下面的字根本看不到」,就是沒有這個提示。
  function updateScrollHints(): void {
    const { body, root } = elements;
    root.classList.toggle("is-scrolled-top", body.scrollTop > 0);
    root.classList.toggle("can-scroll-down", body.scrollTop + body.clientHeight < body.scrollHeight - 1);
  }

  /** 圖層鈕、縮放鈕與圖層面板的 max-height 都貼著抽屜上緣(stage.css 的 --sheet-h);回傳實高有沒有變 */
  function publishHeight(): boolean {
    if (!stage || !isMobile()) return false;
    const height = rootHeight();
    if (height <= 0 || height === publishedHeight) return false;
    publishedHeight = height;
    stage.style.setProperty("--sheet-h", `${height}px`);
    if (state === "half") halfHeight = height;
    return true;
  }

  function applyState(next: SheetState, notify: boolean): void {
    state = next;
    const expanded = next !== "peek";
    if (expanded) lastExpanded = next;
    elements.root.dataset.sheetState = next;
    elements.toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    toggleLabel.textContent = expanded ? SHEET_TOGGLE_LABEL.expanded : SHEET_TOGGLE_LABEL.collapsed;
    elements.size.hidden = !expanded;
    elements.size.textContent = next === "full" ? SHEET_SIZE_LABEL.full : SHEET_SIZE_LABEL.half;
    // peek 只露一行:裡面的連結、按鈕、可捲的 body 不該被 Tab 到、也不該被讀屏讀到(inert)。
    // 桌機沒有 peek,永遠不 inert——跨過 820 時 matchMedia 的 change 會重套一次。
    const inert = isMobile() && !expanded;
    elements.body.inert = inert;
    if (foot) foot.inert = inert;
    publishHeight();
    if (notify) options.onLayoutChange?.(next);
  }

  function setState(next: SheetState): void {
    applyState(next, true);
  }

  /**
   * 新的查詢結果到了:peek → half;已 half 維持;full 維持 full(不把閱讀中的全開縮小)。
   * 計畫 27(review 第二輪 N01,規格 S4 變更):計畫 23 原本有 suppressAutoOpen——使用者手動收合過
   * 就不再自動展開。review R08 的真實感受是「收合後點了新位置,抽屜沒起來,我懷疑自己沒點到」:
   * 文字換了但版面沒反應,比每次彈出來更像壞掉。「收合結果」現在只收合目前這份結果。
   */
  function reveal(): void {
    if (isMobile() && state === "peek") setState("half");
  }

  /** 使用者按「展開結果 / 收合結果」或點 head:peek ↔ 上次展開的大小 */
  function userToggle(): void {
    setState(state === "peek" ? lastExpanded : "peek");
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
    setState("peek");
  }

  function measurePadding(): { top: number; right: number; bottom: number; left: number } {
    if (isMobile()) {
      if (state === "peek") return { top: 0, right: 0, bottom: rootHeight() || SHEET_COLLAPSED_HEIGHT, left: 0 };
      // half 剛切換時 CSS 過場還沒跑,實高還是 peek 的;長到位之前用估值,ResizeObserver 之後會再叫一次
      const measured = rootHeight();
      const settled = state === "half" && measured > SHEET_COLLAPSED_HEIGHT ? measured : null;
      const stageHeight = stage ? Math.round(stage.getBoundingClientRect().height) : 0;
      return { top: 0, right: 0, bottom: settled ?? halfHeight ?? Math.round(stageHeight * SHEET_HALF_RATIO), left: 0 };
    }
    return {
      top: 0,
      right: Math.round(elements.root.getBoundingClientRect().width) + SHEET_DESKTOP_GAP,
      bottom: 0,
      left: 0,
    };
  }

  function whenLayoutSettled(signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      if (signal.aborted) { resolve(false); return; }
      let frame = 0;
      let previous = "";
      const finish = (ready: boolean): void => {
        cancelAnimationFrame(frame);
        signal.removeEventListener("abort", abort);
        resolve(ready);
      };
      const abort = (): void => finish(false);
      const check = (): void => {
        const rect = elements.root.getBoundingClientRect();
        const layout = `${rect.width},${rect.height}`;
        const moving = elements.root.getAnimations?.().some(a => a.playState === "running" || a.pending) ?? false;
        if (!moving && layout === previous) { finish(true); return; }
        previous = moving ? "" : layout;
        frame = requestAnimationFrame(check);
      };
      signal.addEventListener("abort", abort, { once: true });
      frame = requestAnimationFrame(check);
    });
  }

  elements.body.addEventListener("scroll", updateScrollHints, { passive: true });
  elements.toggle.addEventListener("click", userToggle);
  elements.size.addEventListener("click", () => setState(state === "full" ? "half" : "full"));
  // 手機:點 head 任何地方都等同「展開 / 收合結果」,連結與按鈕除外(它們有自己的事)
  elements.root.querySelector(".map-sheet__head")?.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("a, button")) return;
    if (isMobile()) userToggle();
  });
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(() => {
      updateScrollHints();
      // 抽屜長到位(或轉向讓高度變了):--sheet-h 跟上,地圖 padding 重算
      if (publishHeight()) options.onLayoutChange?.(state);
    });
    observer.observe(elements.body);
    observer.observe(elements.root);
  }
  const mediaQuery = typeof window.matchMedia === "function" ? window.matchMedia(MOBILE_QUERY) : null;
  mediaQuery?.addEventListener?.("change", () => applyState(state, true));
  applyState("peek", false);

  return {
    setTitle,
    showHits,
    showGps,
    reset,
    setState,
    getState: () => state,
    reveal,
    measurePadding,
    whenLayoutSettled,
    updateScrollHints,
  };
}
