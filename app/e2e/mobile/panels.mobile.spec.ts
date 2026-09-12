// 計畫 25 Task 1(02 文件 W03):三個浮動面板互斥、點外側關閉、點地圖那一下不連帶查詢。
// 改前(正式站 d92b2a4 的 build,375×667 / 390×844 / 430×932,2026-09-12):
//   .map-toolbar__more[open] 與 #mapLayersPopover[open] 可同時為真;點面板外側兩個都不關。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";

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

  // 選單開著時開地圖面板 → 選單關。用圖層鈕而不是「⋯」:選單面板就蓋在工具列上方,
  // 手指根本碰不到「⋯」(Playwright 會報 intercepts pointer events);圖層鈕在地圖左下角,蓋不到。
  await page.locator("#mapLayersPopover > summary").tap();
  expect(await openStates(page)).toEqual({ more: false, layers: true, nav: false });
});

test("面板開著時點地圖:只關面板、不查詢;再點一次才查詢", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const sheet = page.locator("#mapDetailPanel");
  const title = page.locator(".map-sheet__title");
  // 從「還沒查過」開始:不用 #mapSheetToggle 收回 peek——手動收合會設 suppressAutoOpen,
  // 之後的新結果就不再自動半開(計畫 23 Task 5 的規格),那會讓這條測試量錯東西。
  await expect(sheet).toHaveAttribute("data-sheet-state", "peek");
  const titleBefore = await title.innerText();

  await page.locator(".map-toolbar__more > summary").tap();
  expect((await openStates(page)).more).toBe(true);

  // 規則 22:固定比例會踩到面板。「⋯」展開後的 max-height 是
  // calc(100svh − header − sheet − 100px),390×844 時可到 556px——從工具列往下蓋掉大半個地圖。
  // 用 elementFromPoint 由下往上找一個真的打在地圖 canvas 上、又在抽屜上方的點。
  const spot = (await page.evaluate(() => {
    const canvas = document.querySelector("#map canvas")!.getBoundingClientRect();
    const panel = document.querySelector("#mapDetailPanel")!.getBoundingClientRect();
    for (let frac = 0.9; frac > 0.05; frac -= 0.05) {
      const y = canvas.top + canvas.height * frac;
      if (y > panel.top - 12) continue;
      const x = canvas.left + canvas.width * 0.5;
      const el = document.elementFromPoint(x, y);
      if (el?.closest("#map") && !el.closest(".maplibregl-ctrl")) return { x, y };
    }
    return null;
  }))!;
  expect(spot, "找不到一個沒有被面板蓋住的地圖點").not.toBeNull();

  await page.mouse.click(spot.x, spot.y);
  expect((await openStates(page)).more, "第一次點地圖:面板要關").toBe(false);
  await expect(sheet, "第一次點地圖:不查詢,抽屜不動").toHaveAttribute("data-sheet-state", "peek");
  expect(await title.innerText(), "第一次點地圖:內容不變").toBe(titleBefore);

  // 第二次點同一處:這次才查詢(市內會是行政區、市外會是「不在臺中市範圍」,兩者都會半開)
  await page.mouse.click(spot.x, spot.y);
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
  expect(await title.innerText()).not.toBe(titleBefore);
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
