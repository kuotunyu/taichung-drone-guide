// 減噪契約(規格 §6):zoom < 12 小場域是點、大場域是 polygon;zoom >= 12 全部 polygon;
// 教學標記預設關。座標:中科超高壓變電所 bbox 中心(見 mapMultiHit.spec)——該點在
// zoom 10 下被 中517(bbox 11.65 km²,>= 5 所以是大場域)涵蓋。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

const ZHONGKE: [number, number] = [120.6070835, 24.201639];

interface TestMap {
  jumpTo(options: { center: [number, number]; zoom: number }): void;
  project(lngLat: [number, number]): { x: number; y: number };
  queryRenderedFeatures(point: { x: number; y: number }, options: { layers: string[] }): unknown[];
  getLayer(id: string): { minzoom?: number; maxzoom?: number } | undefined;
  getLayoutProperty(layer: string, name: string): unknown;
  once(type: string, handler: () => void): unknown;
}

/** 跳到指定 zoom 並等這一格真的畫完(idle),再回報各層在該點的命中數。 */
async function counts(page: import("@playwright/test").Page, zoom: number) {
  return page.evaluate(
    async ({ center, z }) => {
      const map = (window as unknown as { __taichungMap: TestMap }).__taichungMap;
      map.jumpTo({ center, zoom: z });
      await new Promise<void>((resolve) => {
        map.once("idle", () => resolve());
        setTimeout(resolve, 8000);
      });
      const px = map.project(center);
      const q = (layer: string) => map.queryRenderedFeatures(px, { layers: [layer] }).length;
      return {
        dots: q("official-zones-dots"),
        fill: q("official-zones-fill"),
        large: q("official-zones-large-fill"),
        fillMinzoom: map.getLayer("official-zones-fill")?.minzoom,
        dotsMaxzoom: map.getLayer("official-zones-dots")?.maxzoom,
      };
    },
    { center: ZHONGKE, z: zoom },
  );
}

test("zoom 10:小場域只剩點、大場域(中517 11.65 km²)仍是 polygon;zoom 13:全部 polygon、沒有點", async ({
  page,
}) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const low = await counts(page, 10);
  expect(low.fillMinzoom).toBe(12);
  expect(low.dotsMaxzoom).toBe(12);
  expect(low.fill, "zoom 10 不畫一般 polygon").toBe(0);
  expect(low.large, "zoom 10 大場域仍畫 polygon").toBeGreaterThan(0);
  const high = await counts(page, 13);
  expect(high.dots, "zoom 13 沒有點").toBe(0);
  expect(high.fill, "zoom 13 畫 polygon").toBeGreaterThan(0);
});

test("教學標記預設關:開關不勾、圖層 visibility 是 none;勾了才開", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const toggle = page.locator('#mapLayerToggles input[data-map-layer="markers"]');
  await expect(toggle).not.toBeChecked();
  const before = await page.evaluate(() =>
    (window as unknown as { __taichungMap: TestMap }).__taichungMap.getLayoutProperty(
      "risk-points-circle",
      "visibility",
    ),
  );
  expect(before).toBe("none");
  await page.locator("#mapLayersPopover > summary").click();
  await toggle.check();
  const after = await page.evaluate(() =>
    (window as unknown as { __taichungMap: TestMap }).__taichungMap.getLayoutProperty(
      "risk-points-circle",
      "visibility",
    ),
  );
  expect(after).toBe("visible");
});

// 民航局紅區(清泉崗禁止施放範圍)bbox 87.7 km²:zoom >= 13 在西半部時它就是整個視窗。
// 2026-09-07 實測 zoom 14 中科一帶,視窗四角 + 中央五個取樣點全部落在它的 fill 裡——
// 0.12 等於給整張地圖套一層粉紅濾鏡(使用者截圖)。這條把平常態的值釘住。
test("民航局紅區平常態填色 <= 0.05(整片粉紅的來源,計畫 19)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const expr = await page.evaluate(() =>
    (
      window as unknown as { __taichungMap: { getPaintProperty(l: string, p: string): unknown } }
    ).__taichungMap.getPaintProperty("caa-airspace-fill", "fill-opacity"),
  );
  // 表達式是 ["case", selected, <match>, hover, <match>, <平常態 match>];
  // 平常態的 match 是 ["match", ["get","severity"], "altitude", 0, <紅區的值>]
  const fallback = (expr as unknown[]).at(-1) as unknown[];
  expect(fallback[0]).toBe("match");
  expect(fallback.at(-1), "紅區平常態").toBeLessThanOrEqual(0.05);
  expect(fallback.at(-2), "黃區平常態仍是 0(只留虛線)").toBe(0);
});
