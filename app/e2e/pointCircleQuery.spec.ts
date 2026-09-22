import { expect, test, type Page } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { jumpAndClick } from "./helpers/mapClick.ts";

async function start(page: Page) {
  await installMapMocks(page); await page.goto("/"); await waitForAppReady(page);
  await page.getByRole("button", { name: "圈選飛行範圍", exact: true }).click();
}
async function numeric(page: Page, radius = "300") {
  await page.getByRole("button", { name: "以地圖中心設為圓心" }).click();
  await page.getByLabel("半徑（公尺）").fill(radius);
  await page.getByRole("button", { name: "分析範圍", exact: true }).click();
}
test("circle has independent draft, analysis, edit/cancel and clear; no point CTAs", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await start(page);
  await expect(page.locator("#mapSheetTitle")).toHaveText("預計飛行範圍");
  await expect(page.locator("#mapHitList")).toContainText("尚未分析");
  await numeric(page);
  await expect(page.locator("#mapHitList")).toContainText("半徑：300 公尺"); await expect(page.getByRole("button", { name: "取消編輯" })).not.toBeVisible();
  await expect(page.locator("#mapHitList [data-apply-map-query], #mapHitList [data-apply-map-zone]")).toHaveCount(0);
  await page.getByRole("button", { name: "調整範圍", exact: true }).click();
  await page.getByLabel("半徑（公尺）").fill("10001");
  await expect(page.locator("#areaError")).toContainText("1–10000");
  await expect(page.locator("#mapHitList")).toContainText("範圍已修改");
  await page.getByRole("button", { name: "取消編輯" }).click();
  await expect(page.locator("#mapHitList")).toContainText("半徑：300 公尺"); await expect(page.getByRole("button", { name: "取消編輯" })).not.toBeVisible();
  await page.getByRole("button", { name: "清除範圍" }).click();
  await expect(page.locator("#mapHitList")).toContainText("尚未分析");
  await expect(page.locator(".query-area-center")).toHaveCount(0);
});
test("second map click sets edge; ordinary pan does not edit; handle edits and restores dragPan", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await start(page);
  await jumpAndClick(page, { lon: 120.64, lat: 24.16 }, 15, []);
  await jumpAndClick(page, { lon: 120.642, lat: 24.16 }, 15, []);
  const radius = await page.getByLabel("半徑（公尺）").inputValue(); expect(Number(radius)).toBeGreaterThan(100);
  const box = (await page.locator("#map canvas").boundingBox())!;
  await page.mouse.move(box.x + 250, box.y + 220); await page.mouse.down(); await page.mouse.move(box.x + 290, box.y + 260, { steps: 8 }); await page.mouse.up();
  await expect(page.getByLabel("半徑（公尺）")).toHaveValue(radius);
  const handle = page.getByRole("button", { name: "調整圓邊" }); const hb = (await handle.boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down(); await page.mouse.move(hb.x + hb.width / 2 + 60, hb.y + hb.height / 2, { steps: 8 }); await page.mouse.up();
  expect(await page.getByLabel("半徑（公尺）").inputValue()).not.toBe(radius);
  expect(await page.evaluate(() => (window as unknown as { __taichungMap: { dragPan: { isEnabled(): boolean } } }).__taichungMap.dragPan.isEnabled())).toBe(true);
  await page.getByRole("button", { name: "查一個位置", exact: true }).click();
  await expect(page.locator(".query-area-center")).toHaveCount(0);
});
test("keyboard center and radius work on 375px without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 }); await start(page);
  await page.getByRole("button", { name: "以地圖中心設為圓心" }).focus(); await page.keyboard.press("Enter");
  await page.getByLabel("半徑（公尺）").fill("100"); await page.getByRole("button", { name: "分析範圍", exact: true }).focus(); await page.keyboard.press("Enter");
  await expect(page.locator("#mapHitList")).toContainText("半徑：100 公尺");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

import { readFileSync } from "node:fs";
import type { FeatureCollection, Feature, Polygon } from "geojson";
const boxGeometry = (w: number, s: number, e: number, n: number): Polygon => ({ type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] });
async function fixture(page: Page, partial = false) {
  const zones = JSON.parse(readFileSync("public/data/no-fly-zones.geojson", "utf8"));
  // Preserve validated properties/seq coverage; move other polygons far from the test circle.
  zones.features.forEach((f: Feature, i: number) => { f.geometry = i === 0 ? boxGeometry(120.6408, 24.1598, 120.6412, 24.1602) : i === 1 ? boxGeometry(120.6428, 24.159, 120.645, 24.161) : boxGeometry(121.3, 24.4, 121.31, 24.41); });
  await page.route("**/data/no-fly-zones.geojson", route => route.fulfill({ json: zones }));
  await page.route("**/data/caa-airspace.geojson", route => route.fulfill({ status: 503, body: "unavailable" }));
  if (partial) {
    const districts = JSON.parse(readFileSync("public/data/districts.geojson", "utf8"));
    districts.features.forEach((f: Feature) => { f.geometry = boxGeometry(120.63, 24.15, 120.6405, 24.17); });
    await page.route("**/data/districts.geojson", route => route.fulfill({ json: districts }));
  }
  return zones.features.slice(0, 2).map((f: { properties: { id: string } }) => f.properties.id) as string[];
}
async function fixedCircle(page: Page) {
  await jumpAndClick(page, { lon: 120.64, lat: 24.16 }, 15, []);
  await page.getByLabel("半徑（公尺）").fill("300"); await page.getByRole("button", { name: "分析範圍", exact: true }).click();
}
test("edge-only and contained-island announcements remain visible with base layers hidden and CAA missing; view/back retain circle", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); const ids = await fixture(page); await start(page);
  await page.locator("#mapLayersPopover > summary").click(); await page.locator('[data-map-layer="official"]').uncheck(); await page.locator("#mapLayersPopover > summary").click();
  await fixedCircle(page);
  await expect(page.locator("#mapHitList details.hit")).toHaveCount(2);
  for (const id of ids) await expect(page.locator(`[data-hit="zone:${id}"]`)).toHaveCount(1);
  await expect(page.locator("#mapHitList")).toContainText("資料不完整"); await expect(page.locator("#mapHitList")).not.toContainText("未查到已收錄");
  const source = await page.evaluate(async () => (window as unknown as { __taichungMap: { getSource(id: string): { getData(): Promise<FeatureCollection> } } }).__taichungMap.getSource("query-flight-area").getData());
  expect(source.features.filter(f => f.properties?.kind === "official")).toHaveLength(2);
  const before = source.features.find(f => f.properties?.kind === "circle")!.geometry;
  await page.locator("#mapHitList details.hit[open] [data-view-map-zone]").click();
  await expect(page.locator("#areaViewing")).toContainText("正在查看公告範圍"); await expect(page.locator(".query-area-center")).toHaveCount(1);
  await page.getByRole("button", { name: "回到我的範圍" }).click(); await expect(page.locator("#areaViewing")).toBeEmpty();
  expect(await page.evaluate(async () => (await (window as unknown as { __taichungMap: { getSource(id: string): { getData(): Promise<FeatureCollection> } } }).__taichungMap.getSource("query-flight-area").getData()).features.find(f => f.properties?.kind === "circle")!.geometry)).toEqual(before);
  await page.waitForFunction(() => !(window as unknown as { __taichungMap: { isMoving(): boolean } }).__taichungMap.isMoving());
  const fitBounds = await page.evaluate(async () => {
    const map = (window as unknown as { __taichungMap: { getSource(id: string): { getData(): Promise<FeatureCollection> }; project(p: number[]): { x: number; y: number } } }).__taichungMap;
    const feature = (await map.getSource("query-flight-area").getData()).features.find(f => f.properties?.kind === "circle")!;
    const points = (feature.geometry as Polygon).coordinates[0]!.map(p => map.project(p));
    const canvas = document.querySelector("#map canvas")!.getBoundingClientRect();
    return { minY: Math.min(...points.map(p => p.y)) + canvas.y, maxX: Math.max(...points.map(p => p.x)) + canvas.x, toolbarBottom: document.querySelector(".map-query-modes")!.getBoundingClientRect().bottom, panelLeft: document.querySelector("#mapDetailPanel")!.getBoundingClientRect().left };
  });
  expect(fitBounds.minY).toBeGreaterThan(fitBounds.toolbarBottom + 8);
  expect(fitBounds.maxX).toBeLessThan(fitBounds.panelLeft - 8);
});
test("city partial coverage keeps known hits and does not assert no restrictions", async ({ page }) => {
  await fixture(page, true); await start(page); await fixedCircle(page);
  await expect(page.locator("#mapHitList")).toContainText("範圍有部分超出本工具查詢範圍");
  await expect(page.locator("#mapHitList details.hit")).toHaveCount(2);
  await expect(page.locator("#mapHitList")).not.toContainText("未查到已收錄");
});
test("circle entry rejects delayed GPS and search writes; new search leaves area mode", async ({ page }) => {
  await installMapMocks(page); await page.goto("/"); await waitForAppReady(page);
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = success => { (window as unknown as { releaseGps(): void }).releaseGps = () => success({ coords: { longitude: 120.7, latitude: 24.2 } } as GeolocationPosition); }; });
  await page.locator("#gpsLocateButton").click();
  await page.getByRole("button", { name: "圈選飛行範圍", exact: true }).click(); await numeric(page);
  await page.evaluate(() => (window as unknown as { releaseGps(): void }).releaseGps());
  await expect(page.locator("#mapSheetTitle")).toHaveText("預計飛行範圍"); await expect(page.locator(".query-point-marker")).toHaveCount(0);
  let release!: () => void; let requested = false;
  await page.route("https://nominatim.openstreetmap.org/**", async route => { requested = true; await new Promise<void>(resolve => { release = resolve; }); await route.fulfill({ json: [{ lat: "24.2", lon: "120.7", display_name: "late result" }] }).catch(() => {}); });
  await page.locator("#mapSearchInput").fill("不存在的測試地址999"); await page.locator("#mapSearchInput").press("Enter");
  await expect.poll(() => requested).toBe(true); await expect(page.locator("#areaMode")).toHaveAttribute("aria-pressed", "false"); await expect(page.locator("#mapHitList")).not.toContainText("半徑：300 公尺");
  await page.getByRole("button", { name: "圈選飛行範圍", exact: true }).click(); await numeric(page, "400"); release();
  await expect(page.locator("#mapHitList")).toContainText("半徑：400 公尺"); await expect(page.locator("#mapSearchResults")).not.toContainText("late result");
});
test.describe("touch area", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });
  test("two taps select the circle and touch pan preserves radius", async ({ page }) => {
    await start(page);
    const tapCoordinate = async (lon: number) => {
      const point = await page.evaluate(lng => {
        const map = (window as unknown as { __taichungMap: { jumpTo(o: unknown): void; project(p: number[]): { x: number; y: number } } }).__taichungMap;
        map.jumpTo({ center: [lng, 24.16], zoom: 15 }); const p = map.project([lng, 24.16]); const b = document.querySelector("#map canvas")!.getBoundingClientRect(); return { x: b.x + p.x, y: b.y + p.y };
      }, lon);
      await page.touchscreen.tap(point.x, point.y);
    };
    await tapCoordinate(120.64); await tapCoordinate(120.642);
    const radius = await page.getByLabel("半徑（公尺）").inputValue(); expect(Number(radius)).toBeGreaterThan(100);
    const canvas = (await page.locator("#map canvas").boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const touch = (x: number, y: number) => ({ x, y, radiusX: 3, radiusY: 3, force: 1, id: 1 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [touch(canvas.x + 130, canvas.y + 200)] });
    for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [touch(canvas.x + 130 + i * 5, canvas.y + 200 + i * 3)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.getByLabel("半徑（公尺）")).toHaveValue(radius);
    await page.getByRole("button", { name: "分析範圍", exact: true }).tap(); await expect(page.locator("#mapHitList")).toContainText(`半徑：${radius} 公尺`);
    await page.screenshot({ path: "../.superpowers/sdd/2026-09-22-point-circle-query/task-3-mobile.png" });
  });
});




test.describe("mobile announcement camera", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });
  test("view and back fit geometry between tools and the actual half sheet", async ({ page }) => {
    await fixture(page); await start(page); await fixedCircle(page);
    await page.locator("#mapSheetSize").tap();
    await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "full");
    await page.locator("#mapHitList details.hit[open] [data-view-map-zone]").tap();
    await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "half");
    const visible = async (kind: string) => page.evaluate(async selectedKind => {
      const map = (window as unknown as { __taichungMap: { isMoving(): boolean; getSource(id: string): { getData(): Promise<FeatureCollection> }; project(p: number[]): { x: number; y: number } } }).__taichungMap;
      if (map.isMoving()) return false;
      const feature = (await map.getSource("query-flight-area").getData()).features.find(f => f.properties?.kind === selectedKind)!;
      const points = (feature.geometry as Polygon).coordinates[0]!.map(p => map.project(p));
      const canvas = document.querySelector("#map canvas")!.getBoundingClientRect();
      const top = document.querySelector(".map-query-modes")!.getBoundingClientRect().bottom;
      const bottom = document.querySelector("#mapDetailPanel")!.getBoundingClientRect().top;
      return Math.min(...points.map(p => p.y)) + canvas.y > top + 8 && Math.max(...points.map(p => p.y)) + canvas.y < bottom - 8 && Math.min(...points.map(p => p.x)) > 8 && Math.max(...points.map(p => p.x)) < canvas.width - 8;
    }, kind);
    await expect.poll(() => visible("official")).toBe(true);
    await page.getByRole("button", { name: "回到我的範圍" }).tap();
    await expect.poll(() => visible("circle")).toBe(true);
  });
});
