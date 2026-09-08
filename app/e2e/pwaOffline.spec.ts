// A12 PWA 離線驗證(僅在 playwright.pwa.config.ts 下執行;主套件 testIgnore 掉)。
// 流程:連網首次載入 → 等 service worker 就緒(app shell + 自有 geojson 已預快取)→
// 切斷網路 → reload → shell 與官方資料橫幅必須照常渲染。
// 刻意不斷言底圖磚:OpenFreeMap 走 runtime cache(瀏覽過才有),離線是否有圖取決於
// 首次載入時看過哪些範圍,不是穩定可斷言的行為(見 vite.config.ts runtimeCaching 註解)。
import { expect, test } from "@playwright/test";

test("斷網 reload 後 app shell 與官方資料仍可用", async ({ page, context }) => {
  await page.goto("/");
  // ready 解析 = SW 安裝完成且啟用,precache(含 geojson)已寫入 Cache Storage
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return true;
  });
  await expect(page.locator("#mapDataStatus")).toContainText("正式官方資料");

  await context.setOffline(true);
  await page.reload();

  await expect(page).toHaveTitle("臺中無人機飛行指南與風險檢查工具");
  await expect(page.locator("#riskForm")).toBeVisible();
  await expect(page.locator("#mapDataStatus")).toContainText("正式官方資料");

  await context.setOffline(false);
});


// 計畫 20 的四個子頁面沒有副檔名,generateSW 的 navigateFallback 照規則應該把它們
// 換成 index.html——實際上不會,因為 precacheAndRoute 註冊的 PrecacheRoute 排在
// NavigationRoute 之前,而它的 cleanURLs 預設為 true,會拿 /rules 去試 rules.html
// 並命中預快取(2026-09-08 實測,詳見 vite.config.ts 的註解)。
//
// 那是 workbox 的內部行為,不是我們寫死的保證:哪天 workbox 改了路由順序或
// cleanURLs 預設值,離線的 /rules 就會靜默變成首頁——線上完全看不出來,因為
// 連著網路時 Cloudflare 會給對的頁面。這條斷言就是守這件事的。
test("離線時四個子頁面各自回自己的內容,而不是被 navigateFallback 換成首頁", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return true;
  });
  await expect(page.locator("#mapDataStatus")).toContainText("正式官方資料");

  await context.setOffline(true);
  for (const [path, heading] of [
    ["/rules", "法規懶人包"],
    ["/checklist", "飛行前 checklist"],
    ["/quiz", "安全知識測驗"],
    ["/tables", "資料表"],
  ]) {
    await page.goto(path);
    await expect(page.locator("main h2").first(), path).toHaveText(heading);
    // 拿到首頁的話 #map 會存在——這是「被 fallback 掉」最直接的證據
    await expect(page.locator("#map"), path).toHaveCount(0);
  }
  await context.setOffline(false);
});
