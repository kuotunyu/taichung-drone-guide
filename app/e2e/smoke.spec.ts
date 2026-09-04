// Smoke:外部資源(底圖 style/glyph/地形圖磚)全 mock 的情況下,整頁 shell 必須完整
// 渲染且零 console error——證明頁面對第三方可用性沒有硬依賴(上游掛掉時教學內容照常),
// 也是其餘 e2e spec 的前提健檢。
import { expect, test } from "@playwright/test";
import { installMapMocks, trackConsoleErrors, waitForAppReady } from "./helpers/mocks.ts";

test("外部底圖全 mock 下,shell 完整渲染且零 console error", async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await expect(page).toHaveTitle("臺中無人機飛行指南與風險檢查工具");

  // Hero 統計:三個數字都由 JS 從真資料計算後填入(初始 HTML 是 0)
  await expect(page.locator("#zoneCount")).toHaveText("515");
  await expect(page.locator("#checklistCount")).toHaveText("34");
  await expect(page.locator("#sourceCount")).not.toHaveText("0");

  // 官方資料鮮度橫幅:來自 no-fly-zones.geojson 內嵌 metadata(515 處公告/512 個圖徵)
  await expect(page.locator("#mapDataStatus")).toContainText("正式官方資料");
  await expect(page.locator("#mapDataStatus")).toContainText("共 515 處 / 512 個圖徵");

  // 各 section 有實際內容
  expect(await page.locator("#checklistGroups .checklist-group").count()).toBeGreaterThan(0);
  await expect(page.locator("#quizForm .quiz-question")).toHaveCount(10);
  await expect(page.locator("#dataTableBody tr")).toHaveCount(10);
  expect((await page.locator("#kpiGrid").innerHTML()).length).toBeGreaterThan(0);
  await expect(page.locator("#gpsResult")).toContainText("尚未查詢");

  expect(errors).toEqual([]);
});
