// 飛行前檢查清單:勾選 → 完成率儀表更新 → 跨 reload 持久(localStorage)→ 重設歸零。
// 3% = round(1/34×100),依賴「34 個檢查項目」的資料事實(smoke spec 同步守著這個數字)。
import { expect, test } from "@playwright/test";

function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index]!;
    if (char === '"') {
      if (quoted && csv[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && csv[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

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
    if (sessionStorage.getItem("legacy-checklist-fixture-installed")) return;
    localStorage.setItem("taichung-drone-checklist", JSON.stringify(["check-001", "check-002"]));
    localStorage.removeItem("taichung-drone-checklist-meta");
    sessionStorage.setItem("legacy-checklist-fixture-installed", "1");
  });
  await page.goto("/checklist");
  await expect(page.locator('#checklistGroups input[data-check-id="check-001"]')).toBeChecked();
  await expect(page.locator("#checklistSessionTime")).toHaveText("已恢復先前勾選,未記錄檢查時間");
  await page.locator('#checklistGroups input[data-check-id="check-002"]').uncheck();
  await page.locator('#checklistGroups input[data-check-id="check-001"]').uncheck();
  await expect(page.locator("#checklistSessionTime")).toHaveText("尚未開始檢查");
  await page.locator('#checklistGroups input[data-check-id="check-001"]').check();
  await expect(page.locator("#checklistSessionTime")).toHaveText("已恢復先前勾選,未記錄檢查時間");
  await page.reload();
  await expect(page.locator('#checklistGroups input[data-check-id="check-001"]')).toBeChecked();
  await expect(page.locator('#checklistGroups input[data-check-id="check-002"]')).not.toBeChecked();
  await expect(page.locator("#checklistSessionTime")).toHaveText("已恢復先前勾選,未記錄檢查時間");

  const legacyDownloadPromise = page.waitForEvent("download");
  await page.locator("#exportChecklist").click();
  const legacyDownload = await legacyDownloadPromise;
  const legacyCsv = await (await import("node:fs/promises")).readFile(await legacyDownload.path()!, "utf8");
  const legacyRows = parseCsv(legacyCsv.slice(1));
  const legacyStartedIndex = legacyRows[0]!.indexOf("開始時間");
  const legacyUpdatedIndex = legacyRows[0]!.indexOf("更新時間");
  expect(legacyRows[1]![legacyStartedIndex]).toBe("未記錄");
  expect(legacyRows[1]![legacyUpdatedIndex]).toBe("未記錄");

  await page.locator("#resetChecklist").click();
  await page.locator("#confirmResetChecklist").click();
  await page.locator('#checklistGroups input[data-check-id="check-001"]').check();
  await expect(page.locator("#checklistSessionTime")).toContainText("開始:");
});

test("昨日開始的 session 今日改勾仍提示跨日,新檢查才解除", async ({ page }) => {
  await page.addInitScript(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    localStorage.setItem("taichung-drone-checklist", JSON.stringify(["check-001"]));
    localStorage.setItem(
      "taichung-drone-checklist-meta",
      JSON.stringify({ schemaVersion: 1, startedAt: yesterday.toISOString(), updatedAt: yesterday.toISOString() }),
    );
  });
  await page.goto("/checklist");
  await expect(page.locator("#checklistSessionTime")).toContainText("這是先前日期的檢查紀錄");
  await page.locator('#checklistGroups input[data-check-id="check-002"]').check();
  await expect(page.locator("#checklistSessionTime")).toContainText("這是先前日期的檢查紀錄");

  await page.locator("#resetChecklist").click();
  await page.locator("#confirmResetChecklist").click();
  await page.locator('#checklistGroups input[data-check-id="check-001"]').check();
  await expect(page.locator("#checklistSessionTime")).not.toContainText("這是先前日期的檢查紀錄");
});

test("CSV 實際下載並解析開始與更新時間欄", async ({ page }) => {
  await page.goto("/checklist");
  await page.locator('#checklistGroups input[data-check-id="check-001"]').check();
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#exportChecklist").click();
  const download = await downloadPromise;
  const csv = await (await import("node:fs/promises")).readFile(await download.path()!, "utf8");
  const rows = parseCsv(csv.slice(1));
  expect(rows[0]).toContain("開始時間");
  expect(rows[0]).toContain("更新時間");
  expect(rows).toHaveLength(35);
  const startedIndex = rows[0]!.indexOf("開始時間");
  const updatedIndex = rows[0]!.indexOf("更新時間");
  expect(rows[1]![startedIndex]).toMatch(/\d{4}/);
  expect(rows[1]![updatedIndex]).toMatch(/\d{4}/);
});
