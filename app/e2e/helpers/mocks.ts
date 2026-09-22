// e2e 共用 helper:外部網路一律 mock,本地 /data/*.geojson 走 dev server 真請求
// (順便真實運動 loader.ts + zod 驗證)。
// 關鍵事實(讀 main.ts 驗證過):放大/搜尋/GPS 的事件監聽都綁在 initMap() 內
// await style.load「之後」——底圖樣式若只 block 不 mock,initMap 的 promise 永遠
// 不會 settle,這三個功能永遠不會被接上,測試只會神秘逾時。所以必須回一份最小
// 可用的 style,而不是 abort。
import type { Page } from "@playwright/test";

// 最小合法 style:version 8 + glyphs。glyphs 不可省——districts-label 是帶 text-field
// 的 symbol 層(見 map/layers/districts.ts),style 缺 glyphs 屬性時 MapLibre 會噴
// validation error,打破 smoke 的「零 console error」斷言。
// 計畫 23 Task 4:真的 style 帶底圖署名(OpenFreeMap © OpenMapTiles Data from OpenStreetMap)。窄版把
// customAttribution 拿掉後署名全靠 style,mock 也要有一筆——而且要有圖層用到它,MapLibre 只列
// 「used」source 的 attribution;沒有的話控制項是 attrib-empty、永遠不進 compact 狀態,
// attribution.mobile.spec.ts 就量不到東西。空的 FeatureCollection,畫不出任何東西。
export const MINIMAL_STYLE = {
  version: 8,
  name: "e2e-blank",
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    "e2e-attrib": {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
      attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
    },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#e8efed" } },
    { id: "e2e-attrib-fill", type: "fill", source: "e2e-attrib", paint: { "fill-color": "#e8efed" } },
  ],
};

export async function installMapMocks(page: Page, style: typeof MINIMAL_STYLE = MINIMAL_STYLE): Promise<void> {
  await page.route("https://tiles.openfreemap.org/**", (route) => {
    if (route.request().url().includes("/fonts/")) {
      // 空 body 是合法的空 protobuf → glyph 解析成「沒有字形」,靜默通過
      return route.fulfill({ status: 200, contentType: "application/x-protobuf", body: Buffer.alloc(0) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(style) });
  });
  // 地形 DEM 圖磚只有按了 3D 之後才會抓,防禦性攔掉(host 見 vite.config.ts runtimeCaching)
  await page.route("https://s3.amazonaws.com/**", (route) => route.abort());
}

/** 收集 console error 與未捕捉例外;在 goto 之前呼叫,測試結尾斷言陣列為空。 */
export function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => {
    errors.push(String(error));
  });
  return errors;
}

/** App 完全接線完成 = initMap() 跑到底:視角按鈕已注入 + 側欄 head 顯示預設標題
 * (計畫 18 起是「點地圖任一處查詢」,由 sheet.reset() 寫入)。
 * 地圖相關互動(放大/搜尋/GPS)都要先等這個,否則點了也只是無人監聽的空點擊。
 * 注意:視角按鈕群在現行版面被 CSS 隱藏(.map-control-panel .map-view-group
 * { display:none },搜尋才是主動線),按鈕仍由 initMap 注入 DOM——所以等 attached
 * 而非預設的 visible;我們要的只是「initMap 已執行到注入那一行」的信號。 */
export async function waitForAppReady(page: Page): Promise<void> {
  await page.waitForSelector("#mapViewFilter [data-map-view]", { state: "attached" });
  await page.locator("#mapDetailPanel", { hasText: "點地圖任一處查詢" }).waitFor();
  // 計畫 12 起 mountMap 分兩段:上面兩個信號在 A 段(不等底圖 style)就會出現,
  // 圖例與圖層開關要等 B 段。只等 A 段的話,測試會在 B 段還在插 DOM 時就開始點,
  // 底下的元素被往下推,Playwright 會報 element is not stable / outside of the viewport。
  // 圖層開關是 B 段最後插入的 DOM,等它出現才算整個地圖區真的就緒。
  await page.waitForSelector("#mapLayerToggles input", { state: "attached" });
}
