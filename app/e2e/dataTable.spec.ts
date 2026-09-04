// 資料表:分頁(rules 14 筆=2 頁)、切分頁籤(zones 42 筆=5 頁)、排序指示與順序反轉、
// 搜尋過濾+頁碼重置。筆數斷言依賴 content.ts/demoZones.ts 的資料事實(14 規則/42 場域)。
import { expect, test } from "@playwright/test";
import { installMapMocks } from "./helpers/mocks.ts";

test("分頁翻頁與頁碼資訊", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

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
  await installMapMocks(page);
  await page.goto("/");

  const zonesTab = page.locator('[data-table-tab="zones"]');
  await zonesTab.click();
  await expect(zonesTab).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('[data-table-tab="rules"]')).toHaveAttribute("aria-selected", "false");
  await expect(page.locator("#pageInfo")).toHaveText("第 1 / 5 頁，共 42 筆");
});

test("排序:點欄位出現指示符,再點反轉順序", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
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
  await installMapMocks(page);
  await page.goto("/");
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
