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
  await expect(page.locator("#quizForm .quiz-question")).toHaveCount(10);

  await context.setOffline(false);
});
