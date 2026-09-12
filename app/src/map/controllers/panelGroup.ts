// 計畫 25 Task 1(02 文件 W03):頁首選單、「⋯ 更多地圖工具」、「圖層」三個浮動面板
//   1. 同時最多開一個(打開一個就關掉其他)。
//   2. 點面板外側先關面板;如果那一下是點在地圖上,就不讓地圖收到——否則使用者「只是想收掉面板」
//      會連帶換掉查詢點(review 的 M07 實測到這件事)。第二次明確點地圖才查詢。
//   3. 關閉時如果焦點還在面板裡(鍵盤使用者 Tab 進去過),還給觸發鈕,不要掉到 body。
//
// 為什麼要同時聽 mousedown / touchstart / click:MapLibre 的手勢是 mousedown(拖曳)與
// touchstart(觸控),查詢用的 `click` 是另一個 DOM 事件。在 document 的**捕獲階段**
// stopPropagation 就不會傳到 canvas 容器自己的監聽器;三個都要擋,否則桌機擋得住、手機擋不住。
// 不用 preventDefault:那會連瀏覽器預設行為(捲動、focus)一起拿掉,只要阻止傳遞就夠。
//
// 地圖自己的控制項(縮放、署名 ⓘ)在 #map 裡面,點它們只關面板、不吞事件——吞掉會變成
// 「面板開著時縮放鈕要按兩次」。

export interface PanelGroupPanel {
  /** 面板與它的觸發鈕都算「裡面」:<details> 本身、或 .site-header */
  element: HTMLElement;
  isOpen(): boolean;
  close(): void;
  /** 關閉時焦點還在面板裡就還給這顆鈕 */
  trigger(): HTMLElement | null;
  /** 面板被開啟時通知 group(<details> 用 toggle,頁首選單用回呼) */
  subscribe(onOpen: () => void): void;
}

export interface PanelGroupOptions {
  /** 點在這個範圍內的外側點擊要吞掉(預設地圖容器) */
  swallowWithin?: string;
  /** 上一條的例外:這個範圍內只關面板、不吞(地圖控制項) */
  passThroughWithin?: string;
  /** 測試可注入 */
  doc?: Document;
}

const DEFAULT_SWALLOW_WITHIN = ".maplibre-container";
const DEFAULT_PASS_THROUGH_WITHIN = ".maplibregl-ctrl";

export function createPanelGroup(
  panels: readonly PanelGroupPanel[],
  options: PanelGroupOptions = {},
): { closeAll(): void } {
  const doc = options.doc ?? document;
  const swallowWithin = options.swallowWithin ?? DEFAULT_SWALLOW_WITHIN;
  const passThroughWithin = options.passThroughWithin ?? DEFAULT_PASS_THROUGH_WITHIN;
  let swallowNextClick = false;

  function closePanel(panel: PanelGroupPanel): void {
    const active = panel.element.ownerDocument.activeElement;
    const focusWasInside = active instanceof HTMLElement && panel.element.contains(active);
    panel.close();
    if (focusWasInside) panel.trigger()?.focus({ preventScroll: true });
  }

  function closeAll(except?: PanelGroupPanel): void {
    for (const panel of panels) {
      if (panel !== except && panel.isOpen()) closePanel(panel);
    }
  }

  for (const panel of panels) {
    panel.subscribe(() => {
      if (panel.isOpen()) closeAll(panel);
    });
  }

  function onPointerStart(event: Event): void {
    swallowNextClick = false;
    const open = panels.filter((panel) => panel.isOpen());
    if (open.length === 0) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (open.some((panel) => panel.element.contains(target))) return;
    closeAll();
    if (target.closest(passThroughWithin)) return;
    if (!target.closest(swallowWithin)) return;
    swallowNextClick = true;
    event.stopPropagation();
  }

  function onClick(event: Event): void {
    if (!swallowNextClick) return;
    swallowNextClick = false;
    event.stopPropagation();
  }

  doc.addEventListener("mousedown", onPointerStart, { capture: true });
  doc.addEventListener("touchstart", onPointerStart, { capture: true });
  doc.addEventListener("click", onClick, { capture: true });

  return { closeAll: () => closeAll() };
}

/** 原生 <details> 的介面轉接:toggle 事件就是「開啟通知」 */
export function detailsPanel(details: HTMLDetailsElement): PanelGroupPanel {
  return {
    element: details,
    isOpen: () => details.open,
    close: () => {
      details.open = false;
    },
    trigger: () => details.querySelector<HTMLElement>("summary"),
    subscribe: (onOpen) => details.addEventListener("toggle", onOpen),
  };
}
