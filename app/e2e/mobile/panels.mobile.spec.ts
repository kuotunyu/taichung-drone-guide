// 計畫 25 Task 1(02 文件 W03):三個浮動面板互斥、點外側關閉、點地圖那一下不連帶查詢。
// 改前(正式站 d92b2a4 的 build,375×667 / 390×844 / 430×932,2026-09-12):
//   .map-toolbar__more[open] 與 #mapLayersPopover[open] 可同時為真;點面板外側兩個都不關。
import { expect, test } from "@playwright/test";
import { jumpAndClick } from "../helpers/mapClick.ts";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";

// 中303 大甲淨水廠(市府公告場域)
const ZONE_POINT = { lon: 120.626902, lat: 24.339611 };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 90_000 });

async function openStates(page: import("@playwright/test").Page): Promise<{ more: boolean; layers: boolean; nav: boolean }> {
  return page.evaluate(() => ({
    more: document.querySelector(".map-toolbar__more")?.hasAttribute("open") ?? false,
    layers: document.querySelector("#mapLayersPopover")?.hasAttribute("open") ?? false,
    nav: document.querySelector(".site-header")?.classList.contains("is-nav-open") ?? false,
  }));
}

test("頁首選單、「⋯」、圖層:任何時候只有一個開著", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator(".map-toolbar__more > summary").tap();
  expect(await openStates(page)).toEqual({ more: true, layers: false, nav: false });

  // ⋯ 開著時開圖層 → ⋯ 關
  await page.locator("#mapLayersPopover > summary").tap();
  expect(await openStates(page)).toEqual({ more: false, layers: true, nav: false });

  // 圖層開著時開頁首選單 → 圖層關
  await page.locator("#navToggle").tap();
  expect(await openStates(page)).toEqual({ more: false, layers: false, nav: true });

  // 選單開著時開 ⋯ → 選單關
  await page.locator(".map-toolbar__more > summary").tap();
  expect(await openStates(page)).toEqual({ more: true, layers: false, nav: false });
});

test("面板開著時點地圖:只關面板、查詢點不變;再點一次才查詢", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const sheet = page.locator("#mapDetailPanel");
  const title = page.locator(".map-sheet__title");

  // 先把地圖跳到場域上方、等圖層畫好(jumpAndClick 的第一次點擊就是「有效查詢」)
  await jumpAndClick(page, ZONE_POINT, 15, [{ layer: "official-zones-fill", min: 1 }]);
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
  await expect(page.locator("#mapHitList")).toContainText("大甲淨水廠");

  // 收回 peek + 重設標題基準,開「⋯」,然後點地圖空白處
  await page.locator("#mapSheetToggle").tap();
  await expect(sheet).toHaveAttribute("data-sheet-state", "peek");
  const titleBefore = await title.innerText();
  await page.locator(".map-toolbar__more > summary").tap();
  expect((await openStates(page)).more).toBe(true);

  const box = (await page.locator("#map canvas").boundingBox())!;
  const spot = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.28 };
  await page.mouse.click(spot.x, spot.y);
  expect((await openStates(page)).more, "第一次點地圖:面板要關").toBe(false);
  await expect(sheet, "第一次點地圖:不查詢,抽屜不動").toHaveAttribute("data-sheet-state", "peek");
  expect(await title.innerText(), "第一次點地圖:查詢點不變").toBe(titleBefore);

  // 第二次點同一處:這次才查詢
  await page.mouse.click(spot.x, spot.y);
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
});

test("點面板裡面不會關面板;Escape 仍然關得掉並把焦點還給 summary", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#mapLayersPopover > summary").tap();
  await page.locator("#mapLayerToggles label").first().tap();
  expect((await openStates(page)).layers, "點面板內的開關不該關面板").toBe(true);
  await page.locator("#mapLayersPopover > summary").press("Escape");
  expect((await openStates(page)).layers).toBe(false);
  await expect(page.locator("#mapLayersPopover > summary")).toBeFocused();
});

test("面板開著時按縮放鈕:面板關,縮放照常作用(不用按兩次)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const zoom = () =>
    page.evaluate(() => (window as unknown as { __taichungMap: { getZoom(): number } }).__taichungMap.getZoom());
  const before = await zoom();
  await page.locator(".map-toolbar__more > summary").tap();
  await page.locator(".maplibregl-ctrl-zoom-in").tap();
  expect((await openStates(page)).more, "面板要關").toBe(false);
  await expect.poll(zoom, { timeout: 5000 }).toBeGreaterThan(before);
});
