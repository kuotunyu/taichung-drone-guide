// 底圖(OpenFreeMap)整個不可達時,GPS 判定與場域下拉不依賴底圖,必須照常可用,
// 而且面板要明說底圖沒載到(docs/ROADMAP.md 第 6 節規則 5:不能靜默)。
// 接手時整個地圖區都排在 style.load 之後,底圖掛掉就什麼都不會初始化(R2-P2-4)。
import { expect, test } from "@playwright/test";
import { MINIMAL_STYLE } from "./helpers/mocks.ts";

test.describe.configure({ timeout: 120_000 });
test.use({ geolocation: { longitude: 120.64059, latitude: 24.16261 }, permissions: ["geolocation"] });

test("底圖抓不到:面板明說,GPS 與場域下拉仍可查", async ({ page }) => {
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await page.route("https://s3.amazonaws.com/**", (route) => route.abort());
  await page.goto("/");

  // A 段接線不等 style:視角按鈕與場域下拉要在逾時之前就出現
  await page.waitForSelector("#mapViewFilter [data-map-view]", { state: "attached", timeout: 15_000 });
  await expect(page.locator("#mapZoneSelect optgroup").first()).toBeAttached();

  // GPS 判定用原始座標,不需要底圖
  await page.locator("#gpsLocateButton").click();
  await expect(page.locator("#gpsResult")).toContainText("臺中國家歌劇院", { timeout: 15_000 });

  // 場域下拉照常開面板
  await page.locator("#mapZoneSelect").selectOption("中1");
  await expect(page.locator("#mapDetailPanel")).toContainText("臺中國家歌劇院");

  // 規則 5:8 秒逾時之後要明說底圖沒載到
  await expect(page.locator("#mapDataStatus")).toContainText("底圖", { timeout: 20_000 });

  // 規則 2:任何情況都不得出現准駁用語
  // 計畫 18:免責聲明搬進側欄 foot(全站一次),而那句話本身含「可以飛」「合法」——
  // 那是規則 2 明定的唯一例外。所以掃描範圍縮到結果本身(#mapHitList),不掃整個側欄;
  // 「foot 有且只有一份免責」由 e2e/mapStage.spec.ts 守。
  await expect(page.locator("#mapHitList")).not.toContainText(/可以飛|合法/);
});

// 計畫 23:手機抽屜收成一行時 foot 看不到,通知要寫在 body 頂端(不必展開就看得到)
test.describe("375×812", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("底圖抓不到:通知在 peek 的抽屜裡就看得到;foot 那一行也還在", async ({ page }) => {
    // 直接 mock Geolocation API 回傳公開場域座標,此案例不使用真實裝置定位。
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (success) => {
        success({
          coords: {
            latitude: 24.16261,
            longitude: 120.64059,
            accuracy: 5,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
            toJSON: () => ({ latitude: 24.16261, longitude: 120.64059, accuracy: 5 }),
          },
          timestamp: 0,
          toJSON: () => ({ timestamp: 0 }),
        });
      };
    });
    await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
    await page.route("https://s3.amazonaws.com/**", (route) => route.abort());
    await page.goto("/");
    await page.waitForSelector("#mapViewFilter [data-map-view]", { state: "attached", timeout: 15_000 });
    const notice = page.locator("#mapSheetNotice");
    await expect(notice).toContainText("底圖", { timeout: 20_000 });
    await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "peek");
    await expect(notice).toBeInViewport();
    await expect(page.locator("#mapDataStatus")).toContainText("底圖");
    await expect(notice).not.toContainText(/可以飛|合法/);

    const moreMenu = page.locator(".map-toolbar__more");
    const moreButton = moreMenu.locator("summary");
    const gpsButton = page.locator("#gpsLocateButton");
    await expect(moreButton).toBeVisible();
    await expect(moreButton).toBeInViewport();
    await expect(gpsButton).toBeVisible();
    await expect(gpsButton).toBeInViewport();

    await moreButton.click();
    const zoneSelect = moreMenu.locator("#mapZoneSelect");
    await expect(zoneSelect).toBeVisible();
    await zoneSelect.selectOption("中1");
    await expect(page.locator("#mapDetailPanel")).toContainText("臺中國家歌劇院");
    await moreMenu.press("Escape");
    await expect(moreMenu).not.toHaveAttribute("open", "");
    await expect(moreButton).toBeFocused();

    await gpsButton.click();
    await expect(page.locator("#gpsResult")).toContainText("臺中國家歌劇院", { timeout: 15_000 });
    await expect(notice).toContainText("底圖");
    await page.screenshot({
      path: "../docs/usability-review-2026-09-21-v2/implementation-evidence/W09-fix1-mobile-permanent-abort.png",
      fullPage: false,
    });
  });
});

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
] as const) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test(`底圖樣式逾時後晚到:通知會隨 ${viewport.name} 恢復狀態清除`, async ({ page }) => {
      let releaseStyle!: () => void;
      const styleRelease = new Promise<void>((resolve) => {
        releaseStyle = resolve;
      });

      await page.route("https://tiles.openfreemap.org/**", async (route) => {
        if (route.request().url().includes("/fonts/")) {
          return route.fulfill({ status: 200, contentType: "application/x-protobuf", body: Buffer.alloc(0) });
        }
        await styleRelease;
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(MINIMAL_STYLE) });
      });
      await page.route("https://s3.amazonaws.com/**", (route) => route.abort());
      await page.goto("/");
      await page.waitForSelector("#mapViewFilter [data-map-view]", { state: "attached", timeout: 15_000 });

      const banner = page.locator("#mapDataStatus");
      const sheetNotice = page.locator("#mapSheetNotice");
      await expect(banner).not.toContainText("底圖暫時無法載入");
      await page.screenshot({
        path: `../docs/usability-review-2026-09-21-v2/implementation-evidence/W09-${viewport.name}-timeout-before.png`,
        fullPage: false,
      });

      await expect(sheetNotice).toContainText("底圖暫時無法載入", { timeout: 15_000 });
      await expect(sheetNotice).toBeVisible();
      await expect(banner.locator("[data-basemap-notice]")).toHaveCount(1);
      await page.screenshot({
        path: `../docs/usability-review-2026-09-21-v2/implementation-evidence/W09-${viewport.name}-timeout-after.png`,
        fullPage: false,
      });

      releaseStyle();
      await page.waitForSelector("#mapLayerToggles input", { state: "attached", timeout: 15_000 });
      await expect(sheetNotice).toBeHidden();
      await expect(sheetNotice).toHaveText("");
      await expect(banner).not.toContainText("底圖暫時無法載入");
      await expect(banner.locator("[data-basemap-notice]")).toHaveCount(0);
      await page.screenshot({
        path: `../docs/usability-review-2026-09-21-v2/implementation-evidence/W09-${viewport.name}-recovered.png`,
        fullPage: false,
      });
    });
  });
}
