import { expect, test } from "@playwright/test";
import { installMapMocks } from "./helpers/mocks.ts";

const DISTRICT_DATA_URL = "**/data/districts.geojson";

test("search submit stays on the page while map data loads, then works after a fresh submit", async ({ page }) => {
  await installMapMocks(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let requested = false;
  await page.route(DISTRICT_DATA_URL, async (route) => {
    requested = true;
    await gate;
    await route.continue();
  });

  await page.goto("/");
  await expect.poll(() => requested).toBe(true);
  const initialUrl = page.url();
  const input = page.locator("#mapSearchInput");
  await input.fill("高美");
  await input.press("Enter");

  await expect(page).toHaveURL(initialUrl);
  await expect(input).toHaveValue("高美");
  await expect(page.locator("#mapSearchResults")).toContainText("地圖資料載入中");

  release();
  await expect(page.locator("#mapSearchResults")).toBeEmpty();
  await input.press("Enter");
  await expect(page.locator("#mapSearchResults")).toContainText("高美濕地");
});

test("failed map data keeps native navigation blocked and shows a terminal status", async ({ page }) => {
  await installMapMocks(page);
  await page.route(DISTRICT_DATA_URL, (route) => route.abort("failed"));
  await page.goto("/");
  const initialUrl = page.url();
  const input = page.locator("#mapSearchInput");
  await input.fill("高美");
  await input.press("Enter");

  await expect(page).toHaveURL(initialUrl);
  await expect(input).toHaveValue("高美");
  await expect(page.locator("#mapSearchResults")).toContainText("地圖資料載入失敗");
});
