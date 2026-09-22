// 計畫 23:手機版的 axe 掃描。桌機 a11y.spec.ts 全在 1280 寬,窄版才存在的 DOM——選單面板、
// 「⋯」裡的控制項、抽屜的三個狀態——從未進過 axe(規則 19 的 (c):條件式 UI 先觸發再掃)。
// 標籤多加 wcag22aa:axe 的 target-size(2.5.8)在這一組。每個狀態掃深淺兩色。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";
import { seriousViolations, WCAG_TAGS } from "../helpers/axe.ts";

const TAGS = [...WCAG_TAGS, "wcag22aa"];

// 與桌機同一個理由(a11y.spec.ts 檔頭):先關掉過場動畫,axe 才不會量到主題切換的中間色
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 120_000 });

test("首屏(390 寬)無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  expect(await seriousViolations(page, { tags: TAGS }), "淺色").toEqual([]);
  await page.locator("#themeToggle").tap();
  expect(await seriousViolations(page, { tags: TAGS }), "深色").toEqual([]);
});

test("「⋯」開著(下拉與等級群組搬進來):無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator(".map-toolbar__more > summary").tap();
  await expect(page.locator(".map-toolbar__menu #mapZoneSelect")).toBeVisible();
  const modes = await page.locator(".map-query-modes").boundingBox();
  const menu = await page.locator(".map-toolbar__menu").boundingBox();
  expect(menu!.y, "更多選單不能遮住查詢模式的觸控範圍").toBeGreaterThanOrEqual(modes!.y + modes!.height);
  expect(await seriousViolations(page, { tags: TAGS }), "淺色").toEqual([]);
  // 計畫 25 Task 1 起,點面板外(主題鈕在頁首)會把面板關掉——要掃「深色 + 面板開著」就得重新打開
  await page.locator("#themeToggle").tap();
  await page.locator(".map-toolbar__more > summary").tap();
  await expect(page.locator(".map-toolbar__menu #mapZoneSelect")).toBeVisible();
  expect(await seriousViolations(page, { tags: TAGS }), "深色").toEqual([]);
});

test("圖層面板開著(含說明行):無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#mapLayersPopover > summary").tap();
  await expect(page.locator(".map-layers__note")).toBeVisible();
  expect(await seriousViolations(page, { tags: TAGS }), "淺色").toEqual([]);
  // 同上:切主題會關掉面板,重新打開並斷言它真的開著,否則這條深色掃描會悄悄變成掃首屏
  await page.locator("#themeToggle").tap();
  await page.locator("#mapLayersPopover > summary").tap();
  await expect(page.locator(".map-layers__note")).toBeVisible();
  expect(await seriousViolations(page, { tags: TAGS }), "深色").toEqual([]);
});

// 計畫 23 Task 5:抽屜三態各掃一次(peek 就是首屏那條)
async function openZoneInSheet(page: import("@playwright/test").Page): Promise<void> {
  await page.locator(".map-toolbar__more > summary").tap();
  await page.locator("#mapZoneSelect").selectOption("中303");
  await page.keyboard.press("Escape");
  await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "half");
}

test("抽屜 half(選場域後自動半開):無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await openZoneInSheet(page);
  expect(await seriousViolations(page, { tags: TAGS }), "淺色").toEqual([]);
  await page.locator("#themeToggle").tap();
  expect(await seriousViolations(page, { tags: TAGS }), "深色").toEqual([]);
});

test("抽屜 full(完整結果,含 foot):無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await openZoneInSheet(page);
  await page.locator("#mapSheetSize").tap();
  await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "full");
  await expect(page.locator("#mapDetailPanel > .map-sheet__foot")).toBeVisible();
  expect(await seriousViolations(page, { tags: TAGS }), "淺色").toEqual([]);
  await page.locator("#themeToggle").tap();
  expect(await seriousViolations(page, { tags: TAGS }), "深色").toEqual([]);
});

test("選單開著:無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#navToggle").tap();
  await expect(page.locator("#siteNav")).toBeVisible();
  expect(await seriousViolations(page, { tags: TAGS }), "淺色").toEqual([]);
  await page.locator("#themeToggle").tap();
  await expect(page.locator("#siteNav")).toBeVisible();
  expect(await seriousViolations(page, { tags: TAGS }), "深色").toEqual([]);
});
