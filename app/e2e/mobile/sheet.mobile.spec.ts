// 計畫 23 Task 5(規格 S4):手機抽屜的三態與自動半開。改前(正式站 375×812,2026-09-11):查到結果不自動展開,
// 只露一行標題;展開後標題重複;把手只有一個小箭頭。這裡點地圖走 dev 的 window.__taichungMap(helpers/mapClick.ts)。
import { expect, test } from "@playwright/test";
import { jumpAndClick } from "../helpers/mapClick.ts";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";

// 中303 大甲淨水廠(市府公告場域)與只落在行政區、沒有場域的一點
const ZONE_POINT = { lon: 120.626902, lat: 24.339611 };
const DISTRICT_ONLY = { lon: 120.72, lat: 24.05 };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 90_000 });

async function paddingBottom(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __taichungMap: { getPadding(): { bottom: number } } }).__taichungMap.getPadding().bottom,
  );
}

test("點地圖 → 自動 half、兩顆具名鈕;map.getPadding().bottom 跟著抽屜實高(peek 132 → half)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const sheet = page.locator("#mapDetailPanel");
  await expect(sheet).toHaveAttribute("data-sheet-state", "peek");
  expect(await paddingBottom(page)).toBe(132);

  await jumpAndClick(page, ZONE_POINT, 15, [{ layer: "official-zones-fill", min: 1 }]);
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
  await expect(page.locator("#mapSheetToggle")).toHaveText(/收合結果/);
  await expect(page.locator("#mapSheetSize")).toHaveText("完整結果");
  await expect(page.locator("#mapHitList")).toContainText("大甲淨水廠");
  // 390×844:half = clamp(132, 844 − 56 − 76 − 240 = 472, 0.45 × 844 = 379.8) → 380;padding 在抽屜長到位後跟上
  const box = (await sheet.boundingBox())!;
  await expect.poll(() => paddingBottom(page)).toBeGreaterThanOrEqual(Math.round(box.height) - 4);
  expect(await paddingBottom(page)).toBeLessThanOrEqual(Math.round(box.height) + 4);
});

test("只點到行政區:half,body 裡沒有第二個行政區標題(head 已經是)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await jumpAndClick(page, DISTRICT_ONLY, 13, [{ layer: "districts-fill", min: 1 }]);
  const sheet = page.locator("#mapDetailPanel");
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
  const title = (await page.locator("#mapSheetTitle").textContent())!.trim();
  expect(title).toBe("查詢位置");
  await expect(page.locator("#mapHitList .hit__district-title")).toHaveCount(0);
  await expect(page.locator("#mapHitList")).toContainText("霧峰區");
  await expect(page.locator("#mapHitList")).toContainText("此點位未查到已收錄的禁限飛範圍");
});

// 計畫 27(review 第二輪 N01,規格 S4 變更):原本斷言「收合過就不再自動展開」。R08 的實測感受是
// 「收合後點了新位置,抽屜沒起來,我懷疑自己沒點到」,改成收合後的新查詢仍然半開。
test("手動收合後再點地圖:新結果仍然自動半開;兩顆鈕的來回不變", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const sheet = page.locator("#mapDetailPanel");
  const toggle = page.locator("#mapSheetToggle");
  await jumpAndClick(page, ZONE_POINT, 15, [{ layer: "official-zones-fill", min: 1 }]);
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");

  await toggle.tap();
  await expect(sheet).toHaveAttribute("data-sheet-state", "peek");
  await jumpAndClick(page, DISTRICT_ONLY, 13, [{ layer: "districts-fill", min: 1 }]);
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("霧峰區");
  await expect(sheet, "收合後的新查詢仍然自動半開").toHaveAttribute("data-sheet-state", "half");

  await toggle.tap();
  await expect(sheet).toHaveAttribute("data-sheet-state", "peek");
  await toggle.tap();
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
});

test("重載還原上次選取:內容回來但抽屜是 peek(不是剛查到結果)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator(".map-toolbar__more > summary").tap();
  await page.locator("#mapZoneSelect").selectOption("中303");
  await page.keyboard.press("Escape");
  const sheet = page.locator("#mapDetailPanel");
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");

  await page.reload();
  // 不能用 waitForAppReady:它等空狀態標題「點地圖任一處查詢」,而這裡還原的是上次選取,標題是「大甲區」。
  // 等同樣的另外兩個就緒信號(A 段注入視角鈕、B 段插完圖層開關)
  await page.waitForSelector("#mapViewFilter [data-map-view]", { state: "attached" });
  await page.waitForSelector("#mapLayerToggles input", { state: "attached" });
  await expect(page.locator("#mapHitList")).toContainText("大甲淨水廠");
  await expect(sheet).toHaveAttribute("data-sheet-state", "peek");
});

test.describe("定位", () => {
  test.use({ geolocation: { longitude: 120.64059, latitude: 24.16261 }, permissions: ["geolocation"] });

  test("按定位鈕:立刻「定位中」並半開;結果到了仍是 half、標題「定位查詢」", async ({ page }) => {
    // 假定位幾乎是同步回來的,看不到「定位中」。第一版用 setTimeout 700ms 拖住,2026-09-12 另一個專案的
    // Playwright 同時在跑、機器很忙時紅了一次:點下去到第一次檢查之間超過 700ms,結果已經把「定位中」蓋掉。
    // 改成把定位扣住,斷言完中間狀態再由測試放行——不靠猜秒數。
    await page.addInitScript(() => {
      const original = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      navigator.geolocation.getCurrentPosition = (success, error, options) => {
        (window as unknown as { __releaseGeolocation?: () => void }).__releaseGeolocation = () =>
          original(success, error, options);
      };
    });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const sheet = page.locator("#mapDetailPanel");
    await page.locator("#gpsLocateButton").tap();
    await expect(page.locator("#gpsResult")).toContainText("定位中");
    await expect(sheet).toHaveAttribute("data-sheet-state", "half");
    await page.waitForFunction(() => typeof (window as unknown as { __releaseGeolocation?: unknown }).__releaseGeolocation === "function");
    await page.evaluate(() => (window as unknown as { __releaseGeolocation: () => void }).__releaseGeolocation());
    await expect(page.locator("#gpsResult")).toContainText("臺中國家歌劇院");
    await expect(sheet).toHaveAttribute("data-sheet-state", "half");
    await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  });
});

for (const size of [
  { w: 375, h: 667 },
  { w: 812, h: 375 },
]) {
  test(`${size.w}×${size.h}:half 的上半地圖高(只記錄)與抽屜不撐出舞台`, async ({ page }) => {
    await page.setViewportSize({ width: size.w, height: size.h });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    await page.locator(".map-toolbar__more > summary").tap();
    await page.locator("#mapZoneSelect").selectOption("中303");
    await page.keyboard.press("Escape");
    const sheet = page.locator("#mapDetailPanel");
    await expect(sheet).toHaveAttribute("data-sheet-state", "half");
    await expect.poll(async () => (await sheet.boundingBox())!.height).toBeGreaterThanOrEqual(132);
    const box = (await sheet.boundingBox())!;
    const toolbar = (await page.locator(".map-toolbar").boundingBox())!;
    const operable = Math.round(box.y - (toolbar.y + toolbar.height));
    test.info().annotations.push({ type: "half", description: `${size.w}×${size.h} 抽屜 ${Math.round(box.height)} 高,上半地圖可操作 ${operable}px` });
    expect(box.y, "抽屜上緣在頁首之下").toBeGreaterThanOrEqual(56);
    expect(box.y + box.height).toBeCloseTo(size.h, 0);
  });
}
