// 資料表:分頁(rules 14 筆=2 頁)、切分頁籤(zones 42 筆=5 頁)、排序指示與順序反轉、
// 搜尋過濾+頁碼重置。筆數斷言依賴 content.ts/demoZones.ts 的資料事實(14 規則/42 場域)。
import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

// 計畫 20(2026-09-08)起資料表是獨立的一頁 /tables;這一頁沒有地圖,不需要 installMapMocks。

function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index]!;
    if (char === '"') {
      if (quoted && csv[index + 1] === '"') {
        value += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && csv[index + 1] === "\n") index += 1;
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else value += char;
  }
  if (value || row.length) rows.push([...row, value]);
  return rows;
}

test("分頁翻頁與頁碼資訊", async ({ page }) => {
  await page.goto("/tables");

  await expect(page.locator("#dataTableBody tr")).toHaveCount(10);
  await expect(page.locator("#pageInfo")).toHaveText("第 1 / 2 頁，共 14 筆");
  await expect(page.locator("#prevPage")).toBeDisabled(); // 第一頁不能往前

  await page.locator("#nextPage").click();
  await expect(page.locator("#dataTableBody tr")).toHaveCount(4);
  await expect(page.locator("#pageInfo")).toHaveText("第 2 / 2 頁，共 14 筆");
  await expect(page.locator("#nextPage")).toBeDisabled(); // 最後一頁不能再翻

  await page.locator("#prevPage").click();
  await expect(page.locator("#pageInfo")).toHaveText("第 1 / 2 頁，共 14 筆");
});

test("切換分頁籤:aria-selected 與資料集切換", async ({ page }) => {
  await page.goto("/tables");

  await expect(page.locator("#tableNotice")).toHaveText("法規提醒摘要,請查看官方依據。");

  const zonesTab = page.locator('[data-table-tab="zones"]');
  await zonesTab.click();
  await expect(zonesTab).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('[data-table-tab="rules"]')).toHaveAttribute("aria-selected", "false");
  await expect(page.locator("#pageInfo")).toHaveText("第 1 / 5 頁，共 42 筆");
  await expect(page.locator("#tableNotice")).toContainText("教學示意,非官方禁限飛清單");

  await page.getByRole("tab", { name: "飛行情境範例", exact: true }).click();
  await expect(page.locator("#tableNotice")).toHaveText("教學示意,非官方禁限飛清單。");
});

test("教學場域標示用途", async ({ page }) => {
  await page.goto("/tables");
  await page.getByRole("tab", { name: "教學場域", exact: true }).click();
  await expect(page.locator("#tableNotice")).toContainText("非官方禁限飛清單");
  await page.getByRole("searchbox", { name: "搜尋目前資料表" }).fill("高美");
  await expect(page.locator("#dataTableBody")).toContainText("清水高美濕地遊客區");
});

test("教學場域 CSV 標明資料性質並保留搜尋篩選", async ({ page }) => {
  await page.goto("/tables");
  await page.getByRole("tab", { name: "教學場域", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "搜尋目前資料表" });
  await search.fill("高美");

  const filteredDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "匯出 CSV" }).click();
  const filtered = await filteredDownload;
  expect(filtered.suggestedFilename()).toBe("taichung-drone-teaching-zones.csv");
  const filteredText = (await readFile(await filtered.path(), "utf8")).replace(/^\uFEFF/, "");
  const filteredRows = parseCsv(filteredText.trim());
  expect(filteredRows[0]).toContain("資料性質");
  expect(filteredRows).toHaveLength(2);
  const filteredRecord = Object.fromEntries(filteredRows[0]!.map((heading, index) => [heading, filteredRows[1]![index]]));
  expect(filteredRecord).toMatchObject({
    名稱: "清水高美濕地遊客區",
    需另查官方資料: "true",
    資料性質: "教學示意,非官方資料",
  });

  await search.fill("");
  const allDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "匯出 CSV" }).click();
  const all = await allDownload;
  const allText = (await readFile(await all.path(), "utf8")).replace(/^\uFEFF/, "");
  expect(parseCsv(allText.trim())).toHaveLength(43);
});

test("法規表格與 CSV 對已核對指引使用同一來源狀態", async ({ page }) => {
  await page.goto("/tables");
  await page.getByRole("searchbox", { name: "搜尋目前資料表" }).fill("隱私");
  await expect(page.locator("#dataTableBody")).toContainText("AC 107-008");
  await expect(page.locator("#dataTableBody")).toContainText("已核對：官方安全指引");

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "匯出 CSV" }).click();
  const download = await downloadPromise;
  const text = (await readFile(await download.path(), "utf8")).replace(/^\uFEFF/, "");
  const rows = parseCsv(text.trim());
  const records = rows.slice(1).map((row) =>
    Object.fromEntries(rows[0]!.map((heading, index) => [heading, row[index]])),
  );
  const record = records.find((candidate) => candidate.標題 === "空拍也要注意隱私與肖像");
  expect(record).toBeDefined();
  expect(record!.來源).toContain("AC 107-008");
  expect(record!.來源狀態).toBe("已核對：官方安全指引");
});

test("排序:點欄位出現指示符,再點反轉順序", async ({ page }) => {
  await page.goto("/tables");
  await page.locator('[data-table-tab="zones"]').click();
  await expect(page.locator("#pageInfo")).toContainText("共 42 筆");

  const nameHeader = page.locator('#dataTableHead button[data-sort-key="name"]');
  await nameHeader.click();
  await expect(nameHeader).toHaveText(/[▲▼]$/);
  const firstCellAsc = await page.locator("#dataTableBody tr").first().locator("td").first().innerText();
  const indicatorFirst = (await nameHeader.innerText()).slice(-1);

  await nameHeader.click();
  const indicatorSecond = (await nameHeader.innerText()).slice(-1);
  expect(indicatorSecond).not.toBe(indicatorFirst);
  const firstCellDesc = await page.locator("#dataTableBody tr").first().locator("td").first().innerText();
  expect(firstCellDesc).not.toBe(firstCellAsc);
});

test("搜尋過濾列數並重置頁碼", async ({ page }) => {
  await page.goto("/tables");
  await page.locator('[data-table-tab="zones"]').click();
  await page.locator("#nextPage").click(); // 先翻到第 2 頁,證明搜尋會把頁碼拉回 1
  await expect(page.locator("#pageInfo")).toContainText("第 2 /");

  await page.locator("#tableSearch").fill("夜市");
  await expect(page.locator("#pageInfo")).toContainText("第 1 /");
  await expect(page.locator("#pageInfo")).not.toContainText("共 42 筆");
  const rows = await page.locator("#dataTableBody tr").count();
  expect(rows).toBeGreaterThan(0);
  expect(rows).toBeLessThan(10);
});

// WAI-ARIA Tabs pattern:接手時只有 role=tab/tablist 與 aria-selected,缺 aria-controls、
// 缺 tabpanel、缺 roving tabindex、缺方向鍵——宣告了 tablist 語意卻沒實作它的鍵盤契約,
// 對螢幕報讀使用者比完全不加 role 更糟。
test("tabs 符合 WAI-ARIA pattern:aria-controls / tabpanel / 方向鍵切換", async ({ page }) => {
  await page.goto("/tables");

  const tabs = page.locator('[role="tab"]');
  await expect(tabs).toHaveCount(3);
  await expect(tabs.first()).toHaveAttribute("aria-controls", "dataTablePanel");
  const panel = page.locator("#dataTablePanel");
  await expect(panel).toHaveAttribute("role", "tabpanel");
  await expect(panel).toHaveAttribute("aria-labelledby", "tab-rules");

  // 只有目前分頁在 Tab 序列裡(roving tabindex)
  await expect(tabs.nth(0)).toHaveAttribute("tabindex", "0");
  await expect(tabs.nth(1)).toHaveAttribute("tabindex", "-1");

  await tabs.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(panel).toHaveAttribute("aria-labelledby", "tab-zones");
  await page.keyboard.press("End");
  await expect(tabs.nth(2)).toBeFocused();
  await page.keyboard.press("ArrowRight"); // 循環回第一個
  await expect(tabs.nth(0)).toBeFocused();
});
