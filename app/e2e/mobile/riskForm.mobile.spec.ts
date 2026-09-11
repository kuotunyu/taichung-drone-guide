// 計畫 23 Task 6(規格 S6 / S7):首頁手機版的 KPI 與風險表單。
// 改前(正式站 375×812,2026-09-11):KPI 八張卡一欄 1,022px、表單 980px(四個欄位各自是卡中卡、勾選格 58 高);
// 按「產生風險檢查結果」後畫面不動——結果在表單下面、視窗外(「帶入風險檢查器」那條路會捲,送出這條不會)。
// 高度目標是在 375 定的:390(本 project 預設)時「需要官方查詢的情境數」不折行,KPI 會更矮,擋不住回歸。
import { expect, test, type Page } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 60_000 });

async function height(page: Page, selector: string): Promise<number> {
  return (await page.locator(selector).boundingBox())!.height;
}

/** 卡片裡的值沒有被裁掉、卡片右緣沒有超出 KPI 區 */
async function kpiCardFits(page: Page, valueId: string): Promise<{ clipped: boolean; outside: boolean }> {
  return page.locator(`#${valueId}`).evaluate((strong) => {
    const card = strong.closest(".kpi-card")!.getBoundingClientRect();
    const grid = document.getElementById("kpiGrid")!.getBoundingClientRect();
    return { clipped: strong.scrollWidth > strong.clientWidth + 1, outside: card.right > grid.right + 1 };
  });
}

test("375×812:KPI 兩欄小卡 ≤360、表單 ≤700、重量與高度並排、勾選格每格 ≥48、無水平溢出", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await installMapMocks(page);
  await page.goto("/");
  await expect(page.locator("#kpiGrid .kpi-card")).toHaveCount(8);
  const columns = await page
    .locator("#kpiGrid .kpi-card")
    .evaluateAll((cards) => new Set(cards.map((card) => Math.round(card.getBoundingClientRect().x))).size);
  expect(columns, "兩欄").toBe(2);
  expect(await height(page, "#kpiGrid"), "KPI 區(改前 1,022)").toBeLessThanOrEqual(360);
  expect(await height(page, "#riskForm"), "風險表單(改前 980)").toBeLessThanOrEqual(700);

  const [weight, altitude] = await Promise.all([
    page.locator("#weightInput").boundingBox(),
    page.locator("#altitudeInput").boundingBox(),
  ]);
  expect(Math.abs(weight!.y - altitude!.y), "重量 | 高度同一列").toBeLessThanOrEqual(1);
  const toggles = await page.locator(".toggle-grid label").evaluateAll((labels) => labels.map((l) => l.getBoundingClientRect().height));
  expect(toggles).toHaveLength(6);
  for (const h of toggles) expect(h, "勾選格觸控高").toBeGreaterThanOrEqual(48);
  expect((await measureHorizontalOverflow(page)).wide).toEqual([]);
});

test("送出:捲到結果、焦點在結果區、結果頂端在頁首之下(帶入那條路本來就這樣)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await page.locator("#altitudeInput").fill("80");
  await page.locator("#riskForm .primary-action").tap();
  await expect(page.locator("#riskResult .score-ring")).toHaveCount(1);
  await expect(page.locator("#riskResult")).toBeFocused();
  const header = (await page.locator(".site-header").boundingBox())!;
  const result = (await page.locator("#riskResult").boundingBox())!;
  expect(result.y, "沒有被 sticky 頁首蓋住").toBeGreaterThanOrEqual(header.y + header.height);
  expect(result.y, "結果頂端在視窗內").toBeLessThan(page.viewportSize()!.height / 2);
});

test("驗證失敗:焦點留在第一個錯誤欄位,不捲到結果(計畫 21 契約)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await page.locator("#weightInput").fill("");
  await page.locator("#riskForm .primary-action").tap();
  await expect(page.locator("#weightInput")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#weightInput")).toBeFocused();
  await expect(page.locator("#weightInput")).toBeInViewport();
  await expect(page.locator("#riskResult")).not.toBeFocused();
});

test("375:改重量後「待重新計算」、帶入中509-1 後「已選場域:演習期間限制」——小卡不裁字不溢出,KPI 區 ≤400", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#riskForm .primary-action").tap();
  await page.locator("#weightInput").fill("900");
  await expect(page.locator("#heroRiskScore")).toHaveText("待重新計算");
  expect(await kpiCardFits(page, "heroRiskScore")).toEqual({ clipped: false, outside: false });

  // 最長的「官方查詢」值:從地圖帶入演習期間限制的場域
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator(".map-toolbar__more > summary").tap();
  await page.locator("#mapZoneSelect").selectOption("中509-1");
  await page.keyboard.press("Escape");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().tap();
  await expect(page.locator("#heroOfficialState")).toHaveText(/^已選場域:/);
  expect(await kpiCardFits(page, "heroOfficialState")).toEqual({ clipped: false, outside: false });
  expect(await height(page, "#kpiGrid"), "最長的值折兩行也不超過 400").toBeLessThanOrEqual(400);
});
