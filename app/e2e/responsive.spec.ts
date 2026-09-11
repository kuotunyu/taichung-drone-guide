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

// R2-P2-7:.quick-nav 在 @media (max-width: 1180px) 內原本是 display: none,等於平板與手機完全沒有
// 跳段入口;計畫 16 改成可橫捲的一列 chip。計畫 23 改寫這條(規格變更,使用者決定頁首單列 + 選單鈕):
// 橫捲那列在 375 寬只放得下 5 條、第 6 條「資料表」在畫面外又沒有提示(2026-09-11 實測 scrollWidth 427 >
// clientWidth 351)。原斷言的意圖——窄版要有可用的跳段入口——由「選單鈕打開後六條全在視窗內」延續。
test("375px:導覽收在「選單」鈕後面,打開後六條連結全在視窗內、Escape 關閉(原本是橫捲 chip,第 6 條被切掉)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const button = page.locator("#navToggle");
  const nav = page.locator("#siteNav");
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  expect(box.width, "選單鈕寬").toBeGreaterThanOrEqual(44);
  expect(box.height, "選單鈕高").toBeGreaterThanOrEqual(44);
  await expect(nav).toBeHidden();

  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const links = nav.locator("a");
  await expect(links).toHaveCount(6);
  for (let i = 0; i < 6; i += 1) {
    const link = links.nth(i);
    await expect(link).toBeVisible();
    const b = (await link.boundingBox())!;
    expect(b.x + b.width, `第 ${i + 1} 條連結的右緣`).toBeLessThanOrEqual(375);
  }
  // 面板打開時整頁仍不得有水平捲軸
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  await page.keyboard.press("Escape");
  await expect(nav).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();
});
