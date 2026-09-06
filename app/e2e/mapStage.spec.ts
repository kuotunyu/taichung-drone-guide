// 地圖是這個站最重要的內容(使用者 2026-09-06),版面要以它為主體。
// 這裡守的是「結構」不是「像素」:圖例與圖層開關必須在右欄 rail 裡、
// 而且必須是 #mapDetailPanel 的兄弟而不是子節點——後者會被 setHtml 清掉。
import { expect, test } from "@playwright/test";

import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

test("圖例與圖層開關在右欄 rail 裡,而且不是詳情面板的子節點", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await expect(page.locator("#mapBoard > .map-side-rail > #mapDetailPanel")).toHaveCount(1);
  await expect(page.locator("#mapBoard > .map-side-rail > #mapLegend")).toHaveCount(1);
  await expect(page.locator("#mapBoard > .map-side-rail > #mapLayerToggles")).toHaveCount(1);
  // 放進 #mapDetailPanel 的話,點一下行政區就會被 setHtml 清掉
  await expect(page.locator("#mapDetailPanel #mapLegend")).toHaveCount(0);
  await expect(page.locator("#mapDetailPanel #mapLayerToggles")).toHaveCount(0);
});

test("地圖框是畫布欄的最後一塊,上方只剩標題、搜尋與控制列", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const classes = await page.evaluate(() => {
    const panel = document.querySelector("#mapBoard .map-canvas-panel");
    if (!panel) return [];
    return Array.from(panel.children).map((el) => el.id || el.className.split(" ")[0]);
  });
  expect(classes.length).toBeGreaterThan(0);
  // 取的是 el.id || className,地圖框有 id,所以這裡比的是 id 不是 class
  expect(classes[classes.length - 1]).toBe("mapFrame");
  expect(classes).not.toContain("mapLegend");
  expect(classes).not.toContain("mapLayerToggles");
});

test("詳情面板被重繪之後,圖例與圖層開關仍在", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.evaluate(() => {
    const panel = document.getElementById("mapDetailPanel");
    if (panel) panel.innerHTML = "<p>重繪</p>";
  });
  await expect(page.locator("#mapLegend")).toBeAttached();
  await expect(page.locator("#mapLayerToggles")).toBeAttached();
});
