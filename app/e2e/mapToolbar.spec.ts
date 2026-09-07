// 工具列(規格 §7):搜尋結果是搜尋框正下方的下拉、Esc 收起;視角在「⋯」選單裡且 DOM 常駐;
// 圖層浮窗預設收合、開合狀態跨 reload 持久。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

test("搜尋下拉出現在搜尋框正下方,Esc 收起", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#mapSearchInput").fill("大");
  await page.locator("#mapSearchInput").press("Enter");
  const dropdown = page.locator("#mapSearchResults");
  await expect(dropdown.locator("button[data-search-result-index]").first()).toBeVisible();
  const [input, list] = await Promise.all([
    page.locator("#mapSearchInput").boundingBox(),
    dropdown.boundingBox(),
  ]);
  expect(list!.y, "下拉在輸入框下面").toBeGreaterThanOrEqual(input!.y + input!.height);
  expect(Math.abs(list!.x - input!.x), "下拉與輸入框左緣對齊(±8px)").toBeLessThanOrEqual(8);
  await page.locator("#mapSearchInput").press("Escape");
  await expect(dropdown).toBeEmpty();
});

test("「⋯」選單裡有 5 個視角按鈕(DOM 常駐),點「海線」會標成 active", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expect(page.locator("#mapViewFilter [data-map-view]")).toHaveCount(5);
  await page.locator(".map-toolbar__more > summary").click();
  await page.locator('#mapViewFilter [data-map-view="coast"]').click();
  await expect(page.locator('#mapViewFilter [data-map-view="coast"]')).toHaveAttribute("aria-pressed", "true");
});

test("圖層浮窗:預設收合;打開後 reload 仍是開的;圖例與四個開關都在裡面", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const popover = page.locator("#mapLayersPopover");
  await expect(popover).not.toHaveAttribute("open", "");
  await page.locator("#mapLayersPopover > summary").click();
  await expect(popover).toHaveAttribute("open", "");
  await expect(page.locator("#mapLayerToggles input")).toHaveCount(4);
  await expect(page.locator("#mapLegend li").first()).toBeVisible();
  await page.reload();
  await waitForAppReady(page);
  await expect(page.locator("#mapLayersPopover")).toHaveAttribute("open", "");
});
