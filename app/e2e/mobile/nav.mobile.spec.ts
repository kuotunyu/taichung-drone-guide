// 計畫 23 Task 2(規格 S1):手機頁首一列 56px + 「選單」鈕。
// 改前(正式站 375×812,2026-09-11):頁首 97px(品牌列 + 導覽列),橫捲的導覽 6 條裡第 6 條「資料表」
// 在畫面外且沒有提示。這裡在 mobile project(iPhone 13 描述檔)跑,用 tap 不用 click。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("頁首一列 56px,地圖上緣緊貼頁首底下;主題鈕與選單鈕都 ≥44×44", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const m = await page.evaluate(() => {
    const header = document.querySelector(".site-header")!.getBoundingClientRect();
    const map = document.querySelector("#map")!.getBoundingClientRect();
    const theme = document.getElementById("themeToggle")!.getBoundingClientRect();
    const menu = document.getElementById("navToggle")!.getBoundingClientRect();
    return {
      headerH: Math.round(header.height),
      mapTop: Math.round(map.top),
      headerBottom: Math.round(header.bottom),
      theme: [Math.round(theme.width), Math.round(theme.height)],
      menu: [Math.round(menu.width), Math.round(menu.height)],
    };
  });
  expect(m.headerH, JSON.stringify(m)).toBe(56);
  expect(m.mapTop).toBe(m.headerBottom);
  expect(m.theme[0]).toBeGreaterThanOrEqual(44);
  expect(m.theme[1]).toBeGreaterThanOrEqual(44);
  expect(m.menu[0]).toBeGreaterThanOrEqual(44);
  expect(m.menu[1]).toBeGreaterThanOrEqual(44);
});

test("點選單:六條連結全在視窗內、每條 ≥44 高;點面板外面關閉;點連結關閉", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const button = page.locator("#navToggle");
  const nav = page.locator("#siteNav");
  await expect(nav).toBeHidden();

  await button.tap();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const links = nav.locator("a");
  await expect(links).toHaveCount(6);
  const width = page.viewportSize()!.width;
  for (let i = 0; i < 6; i += 1) {
    const b = (await links.nth(i).boundingBox())!;
    expect(b.x + b.width, `第 ${i + 1} 條右緣`).toBeLessThanOrEqual(width);
    expect(b.height, `第 ${i + 1} 條高`).toBeGreaterThanOrEqual(44);
  }
  expect((await measureHorizontalOverflow(page)).wide).toEqual([]);

  // 點面板外面(工具列下方的地圖區域)→ 關
  await page.mouse.click(width / 2, 400);
  await expect(nav).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");

  // 點連結(同頁錨點)→ 關,而且真的跳到那一段
  await button.tap();
  await links.filter({ hasText: "風險檢查" }).tap();
  await expect(nav).toBeHidden();
  await expect(page).toHaveURL(/#risk-checker$/);
});

test("子頁(/rules)也有同一顆選單鈕,打開後能到「資料表」", async ({ page }) => {
  await page.goto("/rules");
  await page.waitForSelector("#sourceList li", { state: "attached" });
  await expect(page.locator(".site-header")).toHaveJSProperty("offsetHeight", 56);
  await page.locator("#navToggle").tap();
  const tables = page.locator("#siteNav a", { hasText: "資料表" });
  await expect(tables).toBeVisible();
  await tables.tap();
  await expect(page).toHaveURL(/\/tables$/);
});

test("812×375 橫向:選單打開後六條仍全在視窗內", async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#navToggle").tap();
  const last = page.locator("#siteNav a").last();
  await expect(last).toBeVisible();
  const b = (await last.boundingBox())!;
  expect(b.y + b.height).toBeLessThanOrEqual(375);
});
