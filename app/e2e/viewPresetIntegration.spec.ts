import type { Map as LibreMap } from "maplibre-gl";
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { expectViewCamera } from "./helpers/viewCamera.ts";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  for (const initialSheet of ["desktop", "half", "full"] as const) {
    test(`${initialSheet} ${reducedMotion}: actual camera reaches 和平, 海線 and reset`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      if (initialSheet !== "desktop") await page.setViewportSize({ width: 390, height: 844 });
      await installMapMocks(page);
      await page.goto("/");
      await waitForAppReady(page);
      await page.locator("#mapSearchInput").fill("清泉崗");
      await page.locator("#mapSearchInput").press("Enter");
      await expect(page.locator("#mapSearchResults")).toContainText("已移到:清泉崗機場");
      // Coordinate search now reveals half immediately.
      if (initialSheet !== "desktop") await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "half");
      if (initialSheet === "full") await page.locator("#mapSheetSize").click();
      if (initialSheet !== "desktop") await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", initialSheet);
      await page.locator("#mapDetailPanel").evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
      if (initialSheet === "full") {
        await page.evaluate(() => document.querySelector<HTMLButtonElement>('[data-map-view="mountain"]')!.click());
      } else {
        await page.locator(".map-toolbar__more > summary").click();
        await page.locator('[data-map-view="mountain"]').click();
      }
      await expect(page.locator("#mapSheetTitle")).toHaveText("點地圖任一處查詢");
      await expectViewCamera(page, "mountain");
      if (initialSheet === "full") await page.locator(".map-toolbar__more > summary").click();
      await page.locator('[data-map-view="coast"]').click();
      await expectViewCamera(page, "coast");
      await page.locator("#mapResetView").click();
      await expectViewCamera(page, "all");
      if (initialSheet === "full") {
        await page.locator("#mapSheetToggle").click();
        await page.locator("#mapSheetSize").click();
        await page.locator(".map-toolbar__more > summary").click();
        await page.locator('[data-map-view="coast"]').click();
        await expectViewCamera(page, "coast");
      }
    });
  }
}

test("rapid targets keep only the last navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#mapSheetToggle").click();
  await page.locator("#mapDetailPanel").evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('[data-map-view="mountain"]')!.click();
    document.querySelector<HTMLButtonElement>('[data-map-view="coast"]')!.click();
  });
  await expectViewCamera(page, "coast");
});

test("manual drag during sheet collapse cancels pending navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expectViewCamera(page, "all");
  await page.locator("#mapSheetToggle").click();
  await page.locator("#mapDetailPanel").evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
  const before = await page.evaluate(() => (window as unknown as { __taichungMap: LibreMap }).__taichungMap.getCenter().lng);
  const canvas = await page.locator(".maplibregl-canvas").boundingBox();
  const modes = await page.locator(".map-query-modes").boundingBox();
  const x = canvas!.x + 100;
  const y = modes!.y + modes!.height + 32;
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.classList.contains("maplibregl-canvas"), { x, y })).toBe(true);
  await page.evaluate(() => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    map.once("dragstart", () => document.querySelector("#map")!.setAttribute("data-test-drag-started", "true"));
  });
  await page.mouse.move(x, y);
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('[data-map-view="mountain"]')!.click());
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 40, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator("#map")).toHaveAttribute("data-test-drag-started", "true");
  await page.waitForFunction(() => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    const sheet = document.querySelector("#mapDetailPanel")!;
    return !map.isMoving() && sheet.getAnimations().length === 0
      && map.getPadding().bottom === Math.round(sheet.getBoundingClientRect().height);
  });
  const result = await page.evaluate(async () => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    const start = map.getCenter().toArray();
    for (let index = 0; index < 4; index++) await new Promise(requestAnimationFrame);
    return { start, end: map.getCenter().toArray() };
  });
  expect(result.end).toEqual(result.start);
  expect(result.end[0]).toBeLessThan(before - 0.001);
});

test("GPS start cancels a pending preset before permission settles", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: () => undefined },
    });
  });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expectViewCamera(page, "all");
  await page.locator("#mapSheetToggle").click();
  await page.locator("#mapDetailPanel").evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
  const before = await page.evaluate(() => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    return { center: map.getCenter().toArray(), zoom: map.getZoom() };
  });
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('[data-map-view="mountain"]')!.click();
    document.querySelector<HTMLButtonElement>("#gpsLocateButton")!.click();
  });
  await expect(page.locator("#gpsResult")).toContainText("定位中");
  await page.waitForFunction(() => document.querySelector("#mapDetailPanel")!.getAnimations().length === 0);
  const after = await page.evaluate(async () => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    for (let index = 0; index < 4; index++) await new Promise(requestAnimationFrame);
    return { center: map.getCenter().toArray(), zoom: map.getZoom(), moving: map.isMoving() };
  });
  expect(after.moving).toBe(false);
  expect(after.center).toEqual(before.center);
  expect(after.zoom).toBeCloseTo(before.zoom, 6);
});

test("GPS start stops an active preset at the cancellation camera", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: () => undefined },
    });
  });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expectViewCamera(page, "all");
  await page.locator("#mapSheetToggle").click();
  await page.locator("#mapDetailPanel").evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('[data-map-view="mountain"]')!.click());
  await page.waitForFunction(() => (window as unknown as { __taichungMap: LibreMap }).__taichungMap.isMoving());
  const atCancellation = await page.evaluate(() => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    document.querySelector<HTMLButtonElement>("#gpsLocateButton")!.click();
    return { center: map.getCenter().toArray(), zoom: map.getZoom() };
  });
  await expect(page.locator("#gpsResult")).toContainText("定位中");
  await page.waitForFunction(() => document.querySelector("#mapDetailPanel")!.getAnimations().length === 0);
  const after = await page.evaluate(async () => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    for (let index = 0; index < 4; index++) await new Promise(requestAnimationFrame);
    return { center: map.getCenter().toArray(), zoom: map.getZoom(), moving: map.isMoving() };
  });
  expect(after.moving).toBe(false);
  expect(after.center).toEqual(atCancellation.center);
  expect(after.zoom).toBeCloseTo(atCancellation.zoom, 6);
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`newer search supersedes pending preset during sheet collapse (${reducedMotion})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    await page.locator("#mapSheetToggle").click();
    await page.locator("#mapDetailPanel").evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
    await page.locator("#mapSearchInput").fill("逢甲夜市");
    await page.evaluate(() => {
      document.querySelector<HTMLButtonElement>('[data-map-view="mountain"]')!.click();
      document.querySelector<HTMLFormElement>("#mapSearchForm")!.requestSubmit();
    });
    await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
    await expect(page.locator("#mapHitList")).toContainText("24.18040, 120.64690");
    let settled = 0;
    await expect.poll(async () => {
      const atSearch = await page.evaluate(() => {
        const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
        const sheet = document.querySelector("#mapDetailPanel")!;
        return !map.isMoving() && sheet.getAnimations().length === 0
          && map.getPadding().bottom === Math.round(sheet.getBoundingClientRect().height)
          && Math.abs(map.getCenter().lng - 120.6469) < 0.001
          && Math.abs(map.getCenter().lat - 24.1804) < 0.001 && map.getZoom() >= 12.9;
      });
      settled = atSearch ? settled + 1 : 0;
      return settled >= 2;
    }).toBe(true);
  });
}

test("built-in zoom control supersedes a pending preset", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expectViewCamera(page, "all");
  await page.locator("#mapSheetToggle").click();
  await page.locator("#mapDetailPanel").evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
  const before = await page.evaluate(() => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    const zoom = map.getZoom();
    document.querySelector<HTMLButtonElement>('[data-map-view="mountain"]')!.click();
    document.querySelector<HTMLButtonElement>(".maplibregl-ctrl-zoom-in")!.click();
    return zoom;
  });
  await expect.poll(() => page.evaluate(startZoom => {
    const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
    const sheet = document.querySelector("#mapDetailPanel")!;
    return !map.isMoving() && sheet.getAnimations().length === 0
      && map.getPadding().bottom === Math.round(sheet.getBoundingClientRect().height)
      && Math.abs(map.getZoom() - startZoom - 1) < 0.02;
  }, before)).toBe(true);
});
