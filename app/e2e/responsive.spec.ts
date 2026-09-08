// 窄螢幕不得出現水平捲軸。接手時只有 1180/820/720 三個斷點,375px 從未被驗證過。
//
// 「超出視窗」不等於「壞掉」:資料表 <table> 本來就比 375px 寬,它被包在
// overflow-x: auto 的 .table-wrap 裡自己捲,那是刻意的設計。所以只把「沒有任何
// 會捲/會裁切的祖先來收容它」的元素算成違規——第一版沒做這個排除,抓到的
// 五個元素全是那張表格。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

for (const width of [375, 820]) {
  test(`${width}px:頁面無水平溢出,關鍵區塊寬度不超過視窗`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const metrics = await page.evaluate(() => {
      const limit = window.innerWidth + 1;
      const contained = (el: HTMLElement): boolean => {
        for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
          const overflowX = getComputedStyle(node).overflowX;
          if (overflowX === "auto" || overflowX === "scroll" || overflowX === "hidden") {
            return node.getBoundingClientRect().right <= limit;
          }
        }
        return false;
      };
      const wide = Array.from(document.querySelectorAll<HTMLElement>("body *"))
        .filter((el) => el.getBoundingClientRect().right > limit && !contained(el))
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}.${Array.from(el.classList).join(".")}`);
      return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, wide };
    });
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
