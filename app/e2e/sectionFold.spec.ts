// 教學/demo 區塊預設收合(使用者 2026-09-06 的決定:降級為可收合,不刪除)。
// 用原生 details:鍵盤可操作、有 disclosure 語意、沒有 JS 也能展開。
// 內容仍在 DOM 裡,所以只有「要看得見才能點」的測試需要先展開。
//
// 選擇器一律走「直接子代」:情境卡片自己也有 <details><summary>查看風險原因</summary>,
// 用 `#scenario-analysis summary` 會一次抓到 26 個元素。
import { expect, test } from "@playwright/test";

import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

const FOLDED_DEMO = ["insights", "zone-analysis", "scenario-analysis"];
const FOLDED_ALL = [...FOLDED_DEMO, "checklist", "quiz"];

const foldOf = (id: string): string => `#${id} > details.section-fold`;
const summaryOf = (id: string): string => `${foldOf(id)} > summary.section-fold-summary`;

test("自動洞察區預設收合,點標題可展開,再點收回", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  const fold = page.locator(foldOf("insights"));
  await expect(fold).toHaveJSProperty("open", false);
  // 收合時內容仍在 DOM,只是看不見——這是刻意的,render 函式照常寫入
  await expect(page.locator("#insightList")).toBeAttached();
  await expect(page.locator("#insightList")).not.toBeVisible();

  await page.locator(summaryOf("insights")).click();
  await expect(fold).toHaveJSProperty("open", true);
  await expect(page.locator("#insightList")).toBeVisible();

  await page.locator(summaryOf("insights")).click();
  await expect(fold).toHaveJSProperty("open", false);
});

test("收合區塊標了教學示意,而且不含准駁用語", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const summary = page.locator(summaryOf("insights"));
  await expect(summary).toContainText("教學示意");
  await expect(summary).not.toContainText(/可以飛|合法/);
});

test("鍵盤可展開(Enter)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const summary = page.locator(summaryOf("insights"));
  await summary.focus();
  await expect(summary).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(foldOf("insights"))).toHaveJSProperty("open", true);
});

test("純 demo 的區塊都預設收合,而且都標了非官方資料", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  for (const id of FOLDED_DEMO) {
    await expect(page.locator(foldOf(id)), id).toHaveJSProperty("open", false);
    await expect(page.locator(summaryOf(id)), id).toContainText("非官方資料");
  }
});

test("展開場域分析後,篩選器可用且會重繪清單", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator(summaryOf("zone-analysis")).click();
  await expect(page.locator("#zoneDistrictFilter")).toBeVisible();
  await page.locator("#zoneDistrictFilter").selectOption({ index: 1 });
  await expect(page.locator("#zoneTableBody")).toBeVisible();
});

test("收合列裡沒有按鈕(按鈕放 summary 會連帶觸發展開收合)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  for (const id of FOLDED_ALL) {
    await expect(page.locator(`${summaryOf(id)} button`), id).toHaveCount(0);
    await expect(page.locator(foldOf(id)), id).toHaveJSProperty("open", false);
  }
});
