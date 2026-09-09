// MapLibre GL 初始化。取代 legacy 手工 SVG 地圖引擎(投影數學/縮放錨點/拖曳鉗制全部刪除,
// 交給 MapLibre 原生處理)。底圖用 OpenFreeMap(免金鑰、無用量限制的向量瓦片),
// style URL 可用環境變數覆蓋以便未來切換 PMTiles 離線底圖(A12)。
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const DEFAULT_STYLE = "https://tiles.openfreemap.org/styles/liberty";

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

export function createMapEngine(container: HTMLElement | string): maplibregl.Map {
  const styleUrl = (import.meta.env.VITE_BASEMAP_STYLE as string | undefined) || DEFAULT_STYLE;
  const map = new maplibregl.Map({
    container,
    style: styleUrl,
    center: [120.9, 24.15], // 台中市概略中心,實際視角於 init 後由 views.ts fitBounds/jumpTo 決定
    zoom: 9,
    attributionControl: false,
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
      // 外部評估 U08 都指到這件事)。行政區界是我們自己接的資料,style 不會知道,留著。
      customAttribution: "行政區界 © 內政部國土測繪中心(政府資料開放授權第1版)",
      compact: true,
    }),
    "bottom-right",
  );
  return map;
}
