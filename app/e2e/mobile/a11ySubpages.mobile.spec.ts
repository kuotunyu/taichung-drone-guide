// 計畫 24 Task 5:四個子頁的手機 axe 掃描。首頁在計畫 23 有 a11y.mobile.spec.ts,
// 子頁到這一輪才有各自的手機版面(卡片、密度、sticky 標題、漏答訊息),條件式狀態同樣要先觸發再掃
// (規則 19 的 (c))。標籤含 wcag22aa:target-size(2.5.8)在這一組。
import { expect, test } from "@playwright/test";
import { seriousViolations, WCAG_TAGS } from "../helpers/axe.ts";

const TAGS = [...WCAG_TAGS, "wcag22aa"];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 120_000 });

async function scanBothThemes(page: import("@playwright/test").Page, label: string): Promise<void> {
  expect(await seriousViolations(page, { tags: TAGS }), label + " 淺色").toEqual([]);
  await page.locator("#themeToggle").tap();
  expect(await seriousViolations(page, { tags: TAGS }), label + " 深色").toEqual([]);
  await page.locator("#themeToggle").tap();
}

test("/tables:卡片模式與展開「其他 N 欄」都沒有 critical/serious 違規", async ({ page }) => {
  await page.goto("/tables");
  await page.locator(".table-wrap tbody tr").first().waitFor();
  await scanBothThemes(page, "資料表(卡片)");

  await page.locator(".row-more__details > summary").first().tap();
  await expect(page.locator(".row-more__details dl").first()).toBeVisible();
  await scanBothThemes(page, "資料表(展開其他欄位)");

  await page.locator("#tab-scenarios").tap();
  await expect(page.locator("#tab-scenarios")).toHaveAttribute("aria-selected", "true");
  await scanBothThemes(page, "資料表(第三個頁籤)");
});

test("/checklist:勾了一半與捲動後的 sticky 標題都沒有 critical/serious 違規", async ({ page }) => {
  await page.goto("/checklist");
  await page.locator(".checklist-item").first().waitFor();
  await scanBothThemes(page, "checklist(全未勾)");

  const items = page.locator(".checklist-item");
  for (let i = 0; i < 5; i += 1) await items.nth(i).tap();
  await expect(page.locator("#checklistPercentText")).not.toHaveText("0% 完成");
  await page.evaluate(() => window.scrollTo({ top: 1200, behavior: "instant" }));
  await scanBothThemes(page, "checklist(勾了 5 項、捲動中)");
});

test("/quiz:漏答訊息與作答完成兩種狀態都沒有 critical/serious 違規", async ({ page }) => {
  await page.goto("/quiz");
  await page.locator(".quiz-question").first().waitFor();
  await scanBothThemes(page, "測驗(尚未作答)");

  await page.locator('#quizForm input[name="quiz-001"][value="0"]').check();
  await page.locator('#quizForm button[type="submit"]').click();
  await expect(page.locator("#quizResult")).toContainText("沒有作答");
  await scanBothThemes(page, "測驗(漏答訊息)");

  for (let i = 2; i <= 10; i += 1) {
    await page.locator(`#quizForm input[name="quiz-${String(i).padStart(3, "0")}"][value="0"]`).check();
  }
  await page.locator('#quizForm button[type="submit"]').click();
  await expect(page.locator("#quizResult h3")).toContainText("分數");
  await scanBothThemes(page, "測驗(結果)");
});

test("/rules:沒有 critical/serious 違規(這一頁本輪沒動,守住不要被全站規則影響)", async ({ page }) => {
  await page.goto("/rules");
  await page.locator(".card-grid .card").first().waitFor();
  await scanBothThemes(page, "法規");
});
