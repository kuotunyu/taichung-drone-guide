// 計畫 24 Task 1(規格 §6 計畫 24 大綱):/tables 的手機版。
// 改前(正式站 index-CLaalEml.js,390×844,2026-09-12):頁籤 3 顆 40 高、flex-wrap 換成兩列共 108px;
// 工具列搜尋 + 匯出又兩列;表格 5 欄實寬 900px 塞在 330px 的 .table-wrap 裡橫捲,看一列要左右拉三次;
// 表頭排序鈕 40×35。
import { expect, test } from "@playwright/test";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

async function size(page: import("@playwright/test").Page, selector: string): Promise<[number, number]> {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, selector + " 找不到").not.toBeNull();
  return [Math.round(box!.width), Math.round(box!.height)];
}

test("頁籤單列可橫捲、每顆 ≥44,第三顆捲得到也點得到", async ({ page }) => {
  await page.goto("/tables");
  await page.locator(".tabs .tab").first().waitFor();

  const rows = await page.evaluate(
    () => new Set([...document.querySelectorAll(".tabs .tab")].map((el) => Math.round(el.getBoundingClientRect().top))).size,
  );
  expect(rows, "頁籤只佔一列").toBe(1);
  for (const id of ["#tab-rules", "#tab-zones", "#tab-scenarios"]) {
    expect((await size(page, id))[1], id + " 高").toBeGreaterThanOrEqual(44);
  }
  const scroll = await page.evaluate(() => {
    const tabs = document.querySelector(".tabs")!;
    return { scrollWidth: Math.round(tabs.scrollWidth), clientWidth: Math.round(tabs.clientWidth) };
  });
  expect(scroll.scrollWidth, "橫向捲得動(否則第三顆就是被裁掉)").toBeGreaterThan(scroll.clientWidth);

  // 規則 22:捲進視窗不等於點得到,用 tap() 真的點
  await page.locator("#tab-scenarios").scrollIntoViewIfNeeded();
  await page.locator("#tab-scenarios").tap();
  await expect(page.locator("#tab-scenarios")).toHaveAttribute("aria-selected", "true");
});

test("表格改成卡片:沒有橫向捲動,每張卡有標題與風險徽章,其餘欄位收在「其他 N 欄」裡", async ({ page }) => {
  await page.goto("/tables");
  await page.locator(".table-wrap tbody tr").first().waitFor();

  const overflowX = await page.locator(".table-wrap").evaluate((el) => getComputedStyle(el).overflowX);
  expect(overflowX, "卡片模式不需要橫捲").toBe("visible");
  await expect(page.locator(".table-wrap thead")).toBeHidden();

  const card = page.locator(".table-wrap tbody tr").first();
  await expect(card.locator(".row-title")).toBeVisible();
  await expect(card.locator(".row-badge")).toBeVisible();
  // 收起來的欄位在 DOM 裡,展開就看得到(不是被丟掉)
  const more = card.locator(".row-more__details");
  await expect(more.locator("summary")).toHaveText(/其他 \d+ 欄/);
  expect((await size(page, ".row-more__details > summary"))[1], "展開鈕高").toBeGreaterThanOrEqual(44);
  await expect(more.locator("dl")).toBeHidden();
  await more.locator("summary").tap();
  await expect(more.locator("dl")).toBeVisible();

  const metrics = await measureHorizontalOverflow(page);
  expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);
});

test("卡片模式的排序:下拉 + 方向鈕都 ≥44,切換後第一張卡真的換人", async ({ page }) => {
  await page.goto("/tables");
  await page.locator(".table-wrap tbody tr").first().waitFor();
  expect((await size(page, "#tableSort"))[1], "排序下拉高").toBeGreaterThanOrEqual(44);
  expect((await size(page, "#tableSortDir"))[1], "方向鈕高").toBeGreaterThanOrEqual(44);
  expect((await size(page, "#tableSearch"))[1], "搜尋框高").toBeGreaterThanOrEqual(44);
  expect((await size(page, "#exportTable"))[1], "匯出鈕高").toBeGreaterThanOrEqual(44);

  const title = page.locator(".row-title").first();
  const before = await title.innerText();
  await page.locator("#tableSort").selectOption("title");
  await expect(title).not.toHaveText(before);

  // 方向鈕的可見文字就是狀態,點一次要反過來(WCAG 2.5.3:aria-label 也含同一句)
  await expect(page.locator("#tableSortDir")).toHaveText("由小到大");
  const asc = await title.innerText();
  await page.locator("#tableSortDir").tap();
  await expect(page.locator("#tableSortDir")).toHaveText("由大到小");
  await expect(title).not.toHaveText(asc);
});

test("切到另一個頁籤仍然是卡片,而且欄位跟著換", async ({ page }) => {
  await page.goto("/tables");
  await page.locator(".table-wrap tbody tr").first().waitFor();
  await page.locator("#tab-zones").tap();
  await expect(page.locator(".table-wrap tbody tr .row-title").first()).toBeVisible();
  // zones 的 primary 是 name / riskLevel / suggestedAction
  await expect(page.locator(".table-wrap tbody tr td[data-label='建議']").first()).toBeVisible();
  await expect(page.locator(".table-wrap thead")).toBeHidden();
});

test("手機不展開卡片也看得到教材身分", async ({ page }) => {
  await page.goto("/tables");
  await page.getByRole("tab", { name: "教學場域", exact: true }).tap();
  await expect(page.locator("#tableNotice")).toBeVisible();
  await expect(page.locator("#tableNotice")).toContainText("非官方禁限飛清單");
  await expect(page.locator(".row-more__details").first()).not.toHaveAttribute("open", "");
});

test("搜尋不到東西時是一句話,不會生出空卡片", async ({ page }) => {
  await page.goto("/tables");
  await page.locator(".table-wrap tbody tr").first().waitFor();
  await page.locator("#tableSearch").fill("這個字串不可能命中任何一筆");
  await expect(page.locator(".table-wrap tbody")).toContainText("沒有符合條件的資料。");
  await expect(page.locator(".row-more")).toHaveCount(0);
});
