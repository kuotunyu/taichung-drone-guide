// 飛行前檢查清單:勾選 → 完成率儀表更新 → 跨 reload 持久(localStorage)→ 重設歸零。
// 3% = round(1/34×100),依賴「34 個檢查項目」的資料事實(smoke spec 同步守著這個數字)。
import { expect, test } from "@playwright/test";

// 計畫 20(2026-09-08)起 checklist 是獨立的一頁 /checklist,不再是首頁裡預設收合的區塊,
// 所以不需要 installMapMocks(這一頁沒有地圖),也不需要先展開收合列。

test("勾選更新時間、跨 reload 持久,新檢查可取消後確認", async ({ page }) => {
  await page.goto("/checklist");

  await expect(page.locator("#checklistPercentText")).toHaveText("0% 完成");
  await expect(page.locator("#checklistWarning")).toHaveText(/尚有 \d+ 個必要項目未完成。/);

  const firstItem = page.locator('#checklistGroups input[data-check-id="check-001"]');
  await firstItem.check();
  await expect(page.locator("#checklistPercentText")).toHaveText("3% 完成");
  await expect(page.locator("#checklistSessionTime")).toContainText("開始:");
  await expect(page.locator("#checklistSessionTime")).toContainText("更新:");

  await page.reload();
  await expect(page.locator('#checklistGroups input[data-check-id="check-001"]')).toBeChecked();
  await expect(page.locator("#checklistPercentText")).toHaveText("3% 完成");

  await page.locator("#resetChecklist").click();
  await expect(page.locator("#resetChecklistConfirm")).toBeVisible();
  await page.locator("#cancelResetChecklist").click();
  await expect(page.locator("#resetChecklist")).toBeFocused();
  await expect(firstItem).toBeChecked();

  await page.locator("#resetChecklist").click();
  await page.locator("#confirmResetChecklist").click();
  await expect(page.locator("#checklistPercentText")).toHaveText("0% 完成");
  expect(await page.locator("#checklistGroups input:checked").count()).toBe(0);
  await expect(page.locator("#checklistSessionTime")).toHaveText("尚未開始檢查");
});

test("舊勾選沒有 metadata 時保留勾選並明示時間未知", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("taichung-drone-checklist", JSON.stringify(["check-001", "check-002"]));
    localStorage.removeItem("taichung-drone-checklist-meta");
  });
  await page.goto("/checklist");
  await expect(page.locator('#checklistGroups input[data-check-id="check-001"]')).toBeChecked();
  await expect(page.locator("#checklistSessionTime")).toHaveText("已恢復先前勾選,未記錄檢查時間");
});

test("CSV 實際下載並解析開始與更新時間欄", async ({ page }) => {
  await page.goto("/checklist");
  await page.locator('#checklistGroups input[data-check-id="check-001"]').check();
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#exportChecklist").click();
  const download = await downloadPromise;
  const csv = await (await import("node:fs/promises")).readFile(await download.path()!, "utf8");
  const rows = csv.slice(1).trimEnd().split("\n").map((line) => line.split(",").map((cell) => cell.replace(/^"|"$/g, "")));
  expect(rows[0]).toContain("開始時間");
  expect(rows[0]).toContain("更新時間");
  expect(rows).toHaveLength(35);
  const startedIndex = rows[0]!.indexOf("開始時間");
  const updatedIndex = rows[0]!.indexOf("更新時間");
  expect(rows[1]![startedIndex]).toMatch(/\d{4}/);
  expect(rows[1]![updatedIndex]).toMatch(/\d{4}/);
});
