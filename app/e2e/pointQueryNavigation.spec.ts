import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { jumpAndClick } from "./helpers/mapClick.ts";
import { selectToolbarZone } from "./helpers/toolbar.ts";

test.beforeEach(async ({ page }) => {
  await installMapMocks(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await waitForAppReady(page);
});

test("point result owns a labelled pin and selected-feature navigation clears it", async ({ page }) => {
  await jumpAndClick(page, { lon: 120.64059, lat: 24.16261 }, 16, []);
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  await expect(page.locator(".query-point-marker")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("24.16261, 120.64059");
  await expect(page.locator("#mapHitList [data-apply-map-query]")).toHaveCount(1);
  await selectToolbarZone(page, "中303");
  await expect(page.locator(".query-point-marker")).toHaveCount(0);
  await expect(page.locator("#mapHitList [data-apply-map-zone]")).toHaveCount(1);
});

test("teaching tools stay in their named secondary entry after desktop resize", async ({ page }) => {
  await expect(page.locator("#mapPointSelect")).not.toBeVisible();
  await page.locator(".map-toolbar__more > summary").click();
  await page.getByText("教學地標與等級", { exact: true }).click();
  await expect(page.locator("#mapPointSelect")).toBeVisible();
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect(page.locator("#mapTeachingTools #mapPointSelect")).toHaveCount(1);
  await expect(page.locator("#mapTeachingTools #mapLevelFilter")).toHaveCount(1);
});

test("district search prompts a point; landmark search queries its approximate source coordinate", async ({ page }) => {
  await page.locator("#mapSearchInput").fill("北屯區");
  await page.locator("#mapSearchInput").press("Enter");
  await page.locator('[data-search-result-index]').filter({ hasText: "行政區" }).click();
  await expect(page.locator("#mapHitList")).toContainText("請點選地圖上的預計起降位置");
  await expect(page.locator("#mapHitList")).not.toContainText("洲際棒球場");
  await expect(page.locator(".query-point-marker")).toHaveCount(0);
  await page.locator("#mapSearchInput").fill("逢甲夜市");
  await page.locator("#mapSearchInput").press("Enter");
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("概略座標");
  await expect(page.locator(".query-point-marker")).toHaveCount(1);
});

test("no-hit point has only its own location and clears district highlight", async ({ page }) => {
  await jumpAndClick(page, { lon: 120.72, lat: 24.05 }, 13, []);
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("霧峰區");
  await expect(page.locator("#mapHitList")).toContainText("此點位未查到已收錄的禁限飛範圍");
  await expect(page.locator("#mapHitList")).not.toContainText(/demo|高風險|中風險/);
  await expect(page.locator("#mapHitList [data-apply-map-query]")).toHaveCount(0);
  await expect(page.locator(".query-point-marker")).toHaveCount(1);
});

test("a later map point rejects delayed GPS marker, camera and panel writes", async ({ page }) => {
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = success => {
      (window as unknown as { releaseGps: () => void }).releaseGps = () => success({
        coords: { longitude: 120.64059, latitude: 24.16261, accuracy: 10 },
      } as GeolocationPosition);
    };
  });
  await page.locator("#gpsLocateButton").click();
  await expect(page.locator("#gpsResult")).toContainText("定位中");
  await jumpAndClick(page, { lon: 120.72, lat: 24.05 }, 13, []);
  await page.evaluate(() => (window as unknown as { releaseGps: () => void }).releaseGps());
  await expect(page.locator("#mapHitList")).toContainText("24.05000, 120.72000");
  await expect(page.locator("#gpsResult")).toBeEmpty();
  await expect(page.locator(".query-point-marker")).toHaveCount(1);
  const center = await page.evaluate(() => (window as unknown as { __taichungMap: { getCenter(): { lng: number; lat: number } } }).__taichungMap.getCenter());
  expect(center.lng).toBeCloseTo(120.72, 3);
  expect(center.lat).toBeCloseTo(24.05, 3);
});
