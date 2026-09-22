// checklist:勾選 → 起飛前完成率更新 → 跨 reload 持久(localStorage)→ 重設歸零。
// 起飛前 4% = round(1/26×100);CSV 與總任務進度仍保留全部 34 項。
import { expect, test } from "@playwright/test";
import { checklistItems } from "../src/data/content.ts";
import { itemsForPhase } from "../src/core/checklistPhase.ts";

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
  await expect(page.locator("#checklistWarning")).toHaveText("起飛前必要 0/17; 全項 0/26。");

  const firstItem = page.locator('#checklistGroups input[data-check-id="check-001"]');
  await firstItem.check();
  await expect(page.locator("#checklistPercentText")).toHaveText("4% 完成");
  await expect(page.locator("#checklistSessionTime")).toContainText("開始:");
  await expect(page.locator("#checklistSessionTime")).toContainText("更新:");

  await page.reload();
  await expect(page.locator('#checklistGroups input[data-check-id="check-001"]')).toBeChecked();
  await expect(page.locator("#checklistPercentText")).toHaveText("4% 完成");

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
  expect(rows[0]).toContain("飛行階段");
  expect(rows).toHaveLength(35);
  const startedIndex = rows[0]!.indexOf("開始時間");
  const updatedIndex = rows[0]!.indexOf("更新時間");
  expect(rows[1]![startedIndex]).toMatch(/\d{4}/);
  expect(rows[1]![updatedIndex]).toMatch(/\d{4}/);
  const phaseIndex = rows[0]!.indexOf("飛行階段");
  expect(rows.slice(1).filter((row) => row[phaseIndex] === "起飛前")).toHaveLength(26);
  expect(rows.slice(1).filter((row) => row[phaseIndex] === "飛行中")).toHaveLength(4);
  expect(rows.slice(1).filter((row) => row[phaseIndex] === "飛行後")).toHaveLength(4);
});

test("完成起飛前項目時分階段與總任務進度各自正確並可保存", async ({ page }) => {
  await page.goto("/checklist");
  const preflight = itemsForPhase(checklistItems, "preflight");
  for (const item of preflight) {
    await page.locator(`[data-check-id="${item.id}"]`).check();
  }

  await expect(page.locator("#checklistPercentText")).toHaveText("100% 完成");
  await expect(page.locator("#checklistInflightProgress")).toHaveText("飛行中 0% (0/4)");
  await expect(page.locator("#checklistPostflightProgress")).toHaveText("飛行後 0% (0/4)");
  await expect(page.locator("#checklistTotalProgress")).toHaveText("總任務進度 76% (26/34)");
  await page.reload();
  await expect(page.locator("#checklistPercentText")).toHaveText("100% 完成");
  await expect(page.locator("#checklistTotalProgress")).toHaveText("總任務進度 76% (26/34)");
});

test("只完成起飛前必要項目時不混同起飛前全項完成", async ({ page }) => {
  await page.goto("/checklist");
  const required = itemsForPhase(checklistItems, "preflight").filter((item) => item.required);
  for (const item of required) {
    await page.locator(`[data-check-id="${item.id}"]`).check();
  }

  await expect(page.locator("#checklistWarning")).toContainText("起飛前必要 17/17");
  await expect(page.locator("#checklistPercentText")).toHaveText("65% 完成");
});

test("篩選保留勾選、整體進度與 CSV 全項，未完成項被勾選後移動焦點", async ({ page }) => {
  await page.goto("/checklist");
  const first = page.locator('[data-check-id="check-001"]');
  await first.check();
  await page.locator("#checklistFilter").selectOption("unfinished");

  await expect(first).toBeHidden();
  await expect(page.locator("#checklistPercentText")).toHaveText("4% 完成");
  await expect(page.locator(".checklist-row:visible")).toHaveCount(33);

  const next = page.locator('[data-check-id="check-002"]');
  await next.focus();
  await next.check();
  await expect(next).toBeHidden();
  await expect(page.locator('[data-check-id="check-003"]')).toBeFocused();

  await page.locator("#checklistFilter").selectOption("required");
  await expect(page.locator(".checklist-row:visible")).toHaveCount(22);
  await expect(first).toBeChecked();

  const downloadPromise = page.waitForEvent("download");
  await page.locator("#exportChecklist").click();
  const download = await downloadPromise;
  const csv = await (await import("node:fs/promises")).readFile(await download.path()!, "utf8");
  expect(parseCsv(csv.slice(1))).toHaveLength(35);
});

test("全部完成時未完成篩選顯示空狀態，分類跳轉可聚焦標題", async ({ page }) => {
  await page.goto("/checklist");
  for (const item of checklistItems) await page.locator(`[data-check-id="${item.id}"]`).check();
  await page.locator("#checklistFilter").selectOption("unfinished");
  await expect(page.locator("#checklistVisibleStatus")).toHaveText(/目前沒有未完成項目/);
  await expect(page.locator("#checklistFilter")).toBeFocused();
  await expect(page.locator('#checklistCategoryJump option[value="checklist-category-0"]')).toBeDisabled();

  await page.locator("#checklistFilter").selectOption("all");
  await expect(page.locator('#checklistCategoryJump option[value="checklist-category-0"]')).toBeEnabled();
  await page.locator("#checklistCategoryJump").selectOption("checklist-category-1");
  await expect(page.locator("#checklist-category-1")).toBeFocused();
});

test("官方來源連結不在核取方塊 label 內", async ({ page }) => {
  await page.goto("/checklist");
  const source = page.locator('.checklist-row:has([data-check-id="check-001"]) .checklist-source-link');
  await expect(source).toHaveAttribute("href", "https://drone.caa.gov.tw/");
  expect(await source.evaluate((link) => link.closest("label"))).toBeNull();
});

test("舊儲存中的未知項目不會減少目前清單的剩餘數", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("taichung-drone-checklist", JSON.stringify(["removed-check-id"]));
  });
  await page.goto("/checklist");
  await expect(page.locator("#checklistVisibleStatus")).toHaveText("顯示 34 項，尚餘 34 項未完成。");
});
