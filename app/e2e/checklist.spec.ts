// 飛行前檢查清單:勾選 → 完成率儀表更新 → 跨 reload 持久(localStorage)→ 重設歸零。
// 3% = round(1/34×100),依賴「34 個檢查項目」的資料事實(smoke spec 同步守著這個數字)。
import { expect, test } from "@playwright/test";
import { installMapMocks } from "./helpers/mocks.ts";

// 2026-09-06 起這一節預設收合(使用者選的「降級為可收合」),要先展開才點得到。
// 這是刻意的行為變更,不是為了讓測試過而放寬斷言。

test("勾選更新完成率、跨 reload 持久、重設歸零", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await page.locator("#checklist > details.section-fold > summary").click();

  await expect(page.locator("#checklistPercentText")).toHaveText("0% 完成");
  await expect(page.locator("#checklistWarning")).toHaveText(/尚有 \d+ 個必要項目未完成。/);

  const firstItem = page.locator('#checklistGroups input[data-check-id="check-001"]');
  await firstItem.check();
  await expect(page.locator("#checklistPercentText")).toHaveText("3% 完成");

  await page.reload();
  await page.locator("#checklist > details.section-fold > summary").click();
  await expect(page.locator('#checklistGroups input[data-check-id="check-001"]')).toBeChecked();
  await expect(page.locator("#checklistPercentText")).toHaveText("3% 完成");

  await page.locator("#resetChecklist").click();
  await expect(page.locator("#checklistPercentText")).toHaveText("0% 完成");
  expect(await page.locator("#checklistGroups input:checked").count()).toBe(0);
});
