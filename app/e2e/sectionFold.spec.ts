// 教學/demo 區塊預設收合(使用者 2026-09-06 的決定:降級為可收合,不刪除)。
// 用原生 details:鍵盤可操作、有 disclosure 語意、沒有 JS 也能展開。
// 內容仍在 DOM 裡,所以只有「要看得見才能點」的測試需要先展開。
import { expect, test } from "@playwright/test";

import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

test("自動洞察區預設收合,點標題可展開,再點收回", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  const fold = page.locator("#insights details.section-fold");
  await expect(fold).toHaveJSProperty("open", false);
  // 收合時內容仍在 DOM,只是看不見——這是刻意的,render 函式照常寫入
  await expect(page.locator("#insightList")).toBeAttached();
  await expect(page.locator("#insightList")).not.toBeVisible();

  await fold.locator("summary").click();
  await expect(fold).toHaveJSProperty("open", true);
  await expect(page.locator("#insightList")).toBeVisible();

  await fold.locator("summary").click();
  await expect(fold).toHaveJSProperty("open", false);
});

test("收合區塊標了教學示意,而且不含准駁用語", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const summary = page.locator("#insights summary");
  await expect(summary).toContainText("教學示意");
  await expect(summary).not.toContainText(/可以飛|合法/);
});

test("鍵盤可展開(Enter)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const summary = page.locator("#insights summary");
  await summary.focus();
  await expect(summary).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#insights details.section-fold")).toHaveJSProperty("open", true);
});
