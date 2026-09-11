// 窄螢幕不得出現水平捲軸。接手時只有 1180/820/720 三個斷點,375px 從未被驗證過。
// 量法在 helpers/overflow.ts(計畫 23 起與手機 spec 共用),那裡有「為什麼要排除被收容的元素」。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { measureHorizontalOverflow } from "./helpers/overflow.ts";

for (const width of [375, 820]) {
  test(`${width}px:頁面無水平溢出,關鍵區塊寬度不超過視窗`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const metrics = await measureHorizontalOverflow(page);
    expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
  });
}

test("375px:地圖高度至少 380px(16/9 在窄螢幕只剩約 197px,連縮放手勢都放不下)", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const box = await page.locator("#map").boundingBox();
  expect(box?.height ?? 0, `實得 ${box?.width}x${box?.height}`).toBeGreaterThanOrEqual(380);
});

// R2-P2-7:.quick-nav 在 @media (max-width: 1180px) 內原本是 display: none,
// 等於平板與手機完全沒有跳段入口。計畫 20 之後它更關鍵:首頁只剩 7 個區塊
// (375 寬 7.4 個畫面),而這一列是切換到另外四頁的頁首入口。
test("375px:跳段導覽看得見且可用(原本是 display: none)", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const nav = page.locator(".quick-nav");
  await expect(nav).toBeVisible();
  await expect(nav.locator("a").first()).toBeVisible();
  // 導覽自己可以橫向捲,但不得把整頁撐出水平捲軸
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
