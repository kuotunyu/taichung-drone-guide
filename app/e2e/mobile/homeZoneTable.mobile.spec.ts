// 計畫 26 Task 1(R2-P3-15):首頁「風險場域資料表」的手機版。
// 改前(390×844,把收合區展開後實測):42 筆全部列出、6 欄實寬 900px 塞在 .table-wrap 裡橫向捲動,
// 整張卡 4,176px。計畫 24 把 /tables 卡片化時,這一張因為走另一支渲染(沒有 data-label、沒有分頁)
// 被刻意排除——卡片規則當時限定在 #dataTablePanel。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 90_000 });

/** 首頁的分析區在手機是收合的 <details>,要先展開才看得到那張表 */
async function openAnalysisFold(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelectorAll<HTMLDetailsElement>("details.section-fold").forEach((fold) => {
      fold.open = true;
    });
  });
  await page.locator("#zoneTableBody tr").first().waitFor();
}

test("手機只列前 8 筆卡片,沒有橫向捲動,並連到資料表頁", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await openAnalysisFold(page);

  await expect(page.locator("#zoneTableBody tr")).toHaveCount(8);
  const overflowX = await page
    .locator(".table-card .table-wrap")
    .evaluate((el) => getComputedStyle(el).overflowX);
  expect(overflowX, "卡片模式不需要橫捲").toBe("visible");
  await expect(page.locator(".table-card thead")).toBeHidden();

  const card = page.locator("#zoneTableBody tr").first();
  await expect(card.locator(".row-title")).toBeVisible();
  await expect(card.locator(".row-badge")).toBeVisible();
  await expect(card.locator("td[data-label='建議']")).toBeVisible();

  // 收起來的三欄仍在 DOM 裡,展開就看得到
  const more = card.locator(".row-more__details");
  await expect(more.locator("summary")).toHaveText("其他 3 欄");
  await expect(more.locator("dl")).toBeHidden();
  await more.locator("summary").tap();
  await expect(more.locator("dl")).toContainText("行政區");

  await expect(page.locator("#zoneTableMore")).toContainText("顯示前 8 筆(共 42 筆)");
  const link = page.locator("#zoneTableMore a");
  await expect(link).toHaveAttribute("href", "./tables#tab-zones");
  expect(Math.round((await link.boundingBox())!.height), "連結的命中高度").toBeGreaterThanOrEqual(44);

  const metrics = await measureHorizontalOverflow(page);
  expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);
});

test("篩選後只剩幾筆時不出現「顯示前 8 筆」那一行", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await openAnalysisFold(page);
  await expect(page.locator("#zoneTableMore")).toContainText("顯示前 8 筆");

  // 收窄到單一行政區:剩下的筆數會少於 8
  await page.selectOption("#zoneDistrictFilter", "沙鹿區");
  await expect.poll(async () => await page.locator("#zoneTableBody tr").count()).toBeLessThan(8);
  await expect(page.locator("#zoneTableMore")).toHaveText("");
});

test("匯出仍然匯出全部篩選結果,不受顯示筆數影響", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await openAnalysisFold(page);
  await expect(page.locator("#zoneTableBody tr")).toHaveCount(8);

  const download = page.waitForEvent("download");
  await page.locator("#exportFilteredZones").tap();
  const file = await download;
  const stream = await file.createReadStream();
  const csv = await new Promise<string>((resolve, reject) => {
    let text = "";
    stream.on("data", (chunk) => (text += String(chunk)));
    stream.on("end", () => resolve(text));
    stream.on("error", reject);
  });
  const rows = csv.trim().split("\n").length - 1; // 扣掉標題列
  expect(rows, "畫面只列 8 筆,匯出仍是 42 筆").toBe(42);
});
