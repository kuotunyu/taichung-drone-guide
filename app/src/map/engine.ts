// MapLibre GL 初始化。取代 legacy 手工 SVG 地圖引擎(投影數學/縮放錨點/拖曳鉗制全部刪除,
// 交給 MapLibre 原生處理)。底圖用 OpenFreeMap(免金鑰、無用量限制的向量瓦片),
// style URL 可用環境變數覆蓋以便未來切換 PMTiles 離線底圖(A12)。
import * as maplibregl from "maplibre-gl";
import type { MapMovementEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

maplibregl.setWorkerUrl(maplibreWorkerUrl);

const DEFAULT_STYLE = "https://tiles.openfreemap.org/styles/liberty";

export function createQueryMarker(map: maplibregl.Map, element: HTMLElement, point: [number, number]): maplibregl.Marker {
  return new maplibregl.Marker({ element, anchor: "bottom" }).setLngLat(point).addTo(map);
}

/**
 * OpenFreeMap liberty 樣式的地名標籤預設是雙語(如「Zhuolan Township 卓蘭鎮」),
 * 來源是 OpenMapTiles 慣用的 text-field 表達式:
 * `["case",["has","name:nonlatin"],["concat",["get","name:latin"],"\n"或" ",["get","name:nonlatin"]],...]`
 * ——只要素材有 name:nonlatin(當地非拉丁文字名稱,對台灣就是中文),就把英文名跟中文名
 * 併排顯示。使用者要求只顯示中文,故在樣式載入後逐一改寫這些圖層的 text-field,只留
 * name:nonlatin(有的話)或 name(大多數台灣地名的預設值本來就是中文)。
 * 用「表達式字串是否包含 name:latin/name:nonlatin」偵測,而非寫死圖層 id 清單——
 * OpenFreeMap 上游若調整樣式細節,這裡仍能抓到同一類雙語標籤圖層,不用跟著手動維護清單。
 */
export function forceChineseOnlyLabels(map: maplibregl.Map): void {
  const layers = map.getStyle()?.layers ?? [];
  for (const layer of layers) {
    if (layer.type !== "symbol") continue;
    const textField = layer.layout?.["text-field"];
    if (textField === undefined) continue;
    const serialized = JSON.stringify(textField);
    if (serialized.includes("name:latin") || serialized.includes("name:nonlatin")) {
      map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:nonlatin"], ["get", "name"]]);
    }
  }
}

export interface MapEngineOptions {
  /**
   * ≤820 的窄版(main.ts 以 sheet.ts 的 MOBILE_QUERY 決定,建圖時定案,不隨視窗改變):
   * 地圖署名只留 style 自帶的底圖一行,行政區界的授權字樣改由頁尾來源清單承擔(content.ts
   * 那一筆的名稱含「政府資料開放授權第1版」,scripts/extract-legacy-content.mjs 的
   * SOURCE_NAME_FIXES);署名 5 秒或互動後收合成 ⓘ。桌機兩者都照舊。計畫 23 Task 4。
   */
  narrow?: boolean;
}

/** MapLibre 內建控制項的名稱。預設是英文 Zoom in / Toggle attribution,VoiceOver 會照唸。 */
export const MAP_LOCALE = {
  "NavigationControl.ZoomIn": "放大地圖",
  "NavigationControl.ZoomOut": "縮小地圖",
  "AttributionControl.ToggleAttribution": "顯示地圖資料來源",
};

/** 行政區界是我們自己接的資料,style 不會知道;桌機放在地圖署名。 */
export const DISTRICT_ATTRIBUTION = "行政區界 © 內政部國土測繪中心(政府資料開放授權第1版)";

/** OSMF 署名指引允許的「看得到之後約 5 秒」 */
export const ATTRIBUTION_COLLAPSE_DELAY_MS = 5000;

/**
 * OSMF 署名指引:不用互動就看得到署名;允許「互動後」或「約 5 秒後」收合。MapLibre 的
 * AttributionControl 只在 drag 時收合(attribution_control.ts 的 _updateCompactMinimize),這裡補
 * 點地圖、使用者縮放與 5 秒,做的事與它相同——只拿掉 CSS 檔公開的 maplibregl-compact-show
 * (tests/maplibreCss.test.ts 釘住這個 class 還在)。
 *
 * 計時從「署名真的出現」起算(compact-show 被加上的那一刻),不從建圖也不從 load 起算:
 * 慢網路下 style 還沒到、署名還是空的(MapLibre 標成 attrib-empty、不進 compact 狀態),
 * 太早起算會在署名出現前就到期,之後 MapLibre 才補上 compact-show,結果永遠不收。
 * load 事件也比 compact-show 早一步,所以改用 MutationObserver 等它出現。
 *
 * collapse() 在「沒有東西可收」時直接 return,**不解除監聽**(計畫 25 Task 3):舊版不論
 * 收到什麼都 map.off,所以樣式載入完成前的第一次點擊(手機上很常見)會把「互動後收合」
 * 這條路用掉,之後點地圖不再收合,只剩計時器。2026-09-12 正式站實測:沒有早點擊 → 署名
 * 出現後點地圖立刻收合;先早點擊一次 → 再點不收,要等到 +8.0 秒才由計時器收掉。
 *
 * 程式化的 fitBounds / flyTo 也會發 zoomstart,只認帶 originalEvent 的(使用者的手);
 * 拖曳 MapLibre 自己處理。
 */
export const ATTRIBUTION_SHOW_CLASS = "maplibregl-compact-show";

export function scheduleAttributionCollapse(map: maplibregl.Map, delayMs = ATTRIBUTION_COLLAPSE_DELAY_MS): void {
  const container = map.getContainer();
  let timer: number | undefined;
  let armed = false;
  let observer: MutationObserver | undefined;
  const attribution = (): Element | null => container.querySelector(".maplibregl-ctrl-attrib");
  const isShown = (): boolean => attribution()?.classList.contains(ATTRIBUTION_SHOW_CLASS) ?? false;

  const collapse = (): void => {
    // 還沒有東西可收:留著監聽(見上方註解的 race)
    if (!isShown()) return;
    attribution()!.classList.remove(ATTRIBUTION_SHOW_CLASS);
    window.clearTimeout(timer);
    observer?.disconnect();
    map.off("click", collapse);
    map.off("zoomstart", onUserZoom);
  };
  const onUserZoom = (event: MapMovementEvent): void => {
    if (event.originalEvent) collapse();
  };
  /** 署名出現的那一刻起算 5 秒;只起算一次,MapLibre 之後再改 class 不會把時間往後推 */
  const arm = (): void => {
    if (armed || !isShown()) return;
    armed = true;
    timer = window.setTimeout(collapse, delayMs);
  };

  map.on("click", collapse);
  map.on("zoomstart", onUserZoom);
  arm();
  if (!armed && typeof MutationObserver !== "undefined") {
    // childList 也看:控制項可能是先設好 class 才插進容器,那時沒有 attribute 變化
    observer = new MutationObserver(arm);
    observer.observe(container, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
  }
}

export function createMapEngine(container: HTMLElement | string, options: MapEngineOptions = {}): maplibregl.Map {
  const styleUrl = (import.meta.env.VITE_BASEMAP_STYLE as string | undefined) || DEFAULT_STYLE;
  const map = new maplibregl.Map({
    container,
    style: styleUrl,
    center: [120.9, 24.15], // 台中市概略中心,實際視角於 init 後由 views.ts fitBounds/jumpTo 決定
    zoom: 9,
    attributionControl: false,
    locale: MAP_LOCALE,
  });
  // MapLibre 預設在 canvas 上給 tabindex=0 + role="region" + aria-label="Map"(英文、泛用),
  // 本身已可鍵盤操作(方向鍵平移、+/- 縮放);容器 div 不可疊加 role="img"(A9 a11y 稽核發現的
  // 語意衝突——img 角色會讓 AT 把整個子樹當成不可互動的靜態圖片,蓋掉 canvas 自身的互動語意),
  // 改在這裡把預設英文標籤換成有意義的繁中描述。
  map.getCanvas().setAttribute("aria-label", "臺中市無人機地圖:29 行政區界線、風險標記與官方禁限飛區,可用方向鍵平移、+/- 鍵縮放");

  // 樣式(含全部圖層定義)要等 style.load 才存在,不能在這裡就呼叫;若樣式已經是同步載入
  // 完成的狀態(理論上不會,但防禦性檢查一次)直接套用,否則掛 once 監聽。
  if (map.isStyleLoaded()) forceChineseOnlyLabels(map);
  else map.once("style.load", () => forceChineseOnlyLabels(map));

  // 計畫 18:舞台的左上角是工具列,縮放鈕改放右下(側欄左側,stage.css 有留位置)
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  map.addControl(
    new maplibregl.AttributionControl({
      // 只放「style 不會自己提供」的那一份。MapLibre 的 AttributionControl 會自動附上
      // style 裡各 source 的 attribution,OpenFreeMap 的 style 已經帶了
      // 「OpenFreeMap © OpenMapTiles Data from OpenStreetMap」(含連結)——我們原本又自己
      // 寫了一份「底圖 © OpenFreeMap / OpenStreetMap contributors」,於是 OpenFreeMap 出現
      // 兩次、OpenStreetMap 出現三次,在手機上把授權列撐成好幾行(使用者 2026-09-08 截圖、
      // 外部評估 U08 都指到這件事)。行政區界是我們自己接的資料,style 不會知道,桌機留著;
      // 窄版連這一份也拿掉(三行縮成一行),授權字樣搬到頁尾來源清單,見 MapEngineOptions。
      ...(options.narrow ? {} : { customAttribution: DISTRICT_ATTRIBUTION }),
      compact: true,
    }),
    "bottom-right",
  );
  if (options.narrow) scheduleAttributionCollapse(map);
  return map;
}
