// 同一點落在兩個法律範圍時,兩個都要看得到。
// 座標由 scripts/find-overlaps.mjs 從真實交付資料找出:該點恰好只被兩項法律範圍涵蓋——
//   場域 臺鐵-臺中                      罰款 3-15 萬
//   空域 紅區 臺中清泉崗機場禁止施放範圍  罰款 30-150 萬
// 舊做法(三個 per-layer click handler 靠註冊順序最後贏)只會顯示其中一個。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

const OVERLAP = { lon: 120.59955, lat: 24.295877 };
const ZONE_NAME = "臺鐵-臺中";
const AIRSPACE_NAME = "臺中清泉崗機場禁止施放範圍";

interface TestMap {
  jumpTo(options: { center: [number, number]; zoom: number }): void;
  project(lngLat: [number, number]): { x: number; y: number };
  queryRenderedFeatures(point: { x: number; y: number }, options: { layers: string[] }): unknown[];
}

/**
 * 跳到座標並「等圖層真的畫出來」再點。
 *
 * 原本是 jumpTo 之後 waitForTimeout(2000)——固定等待,在全套 4 個 worker 並行搶 CPU 時
 * 不夠,queryRenderedFeatures 查不到東西、點擊沒有命中,於是這兩條測試在全套跑時紅、
 * 單獨跑綠(2026-09-06 連續兩次)。把猜測的秒數調大只是把問題往後推,改成輪詢實際條件:
 * 等到該點在指定圖層上真的查得到圖徵為止。
 */
async function jumpAndClick(
  page: import("@playwright/test").Page,
  point: { lon: number; lat: number },
  zoom: number,
  waitLayer: string,
): Promise<void> {
  // page.mouse.click 用的是視窗座標,地圖若不在視窗內,點擊會落在畫面外什麼都不會發生。
  await page.locator("#map").scrollIntoViewIfNeeded();
  await page.evaluate(
    ({ lon, lat, z }) => {
      (window as unknown as { __taichungMap: TestMap }).__taichungMap.jumpTo({ center: [lon, lat], zoom: z });
    },
    { ...point, z: zoom },
  );
  await page.waitForFunction(
    ({ lon, lat, layer }) => {
      const map = (window as unknown as { __taichungMap: TestMap }).__taichungMap;
      const px = map.project([lon, lat]);
      return map.queryRenderedFeatures(px, { layers: [layer] }).length > 0;
    },
    { ...point, layer: waitLayer },
    { timeout: 30_000 },
  );
  const box = await page.locator("#map canvas").boundingBox();
  const px = await page.evaluate(({ lon, lat }) => {
    const p = (window as unknown as { __taichungMap: TestMap }).__taichungMap.project([lon, lat]);
    return { x: p.x, y: p.y };
  }, point);
  await page.mouse.click(box!.x + px.x, box!.y + px.y);
}

test("點在重疊處:主選取顯示一個,面板列出另一個並可切換", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClick(page, OVERLAP, 15, "official-zones-fill");

  const panel = page.locator("#mapDetailPanel");
  // 主選取是民航局空域(優先序:標記 > 民航局 > 場域 > 行政區)
  await expect(panel).toContainText(AIRSPACE_NAME);
  // 另一項不能被吃掉
  await expect(panel).toContainText("此點另有 1 項");
  await expect(panel).toContainText(ZONE_NAME);
  // 規則 2:任何情況都不得出現准駁用語
  // 計畫 18:免責聲明搬進側欄 foot(全站一次),而那句話本身含「可以飛」「合法」——
  // 那是規則 2 明定的唯一例外。所以掃描範圍縮到結果本身(#mapHitList),不掃整個側欄;
  // 「foot 有且只有一份免責」由 e2e/mapStage.spec.ts 守。
  await expect(page.locator("#mapHitList")).not.toContainText(/可以飛|合法/);

  // 按清單裡的按鈕可以切換主選取
  await panel.locator("[data-map-hit]").first().click();
  await expect(panel).toContainText(ZONE_NAME);
});

// 對照組:霧峰區境內某點,實測不落在任何場域或空域(見 scripts/find-overlaps.mjs 的資料)。
// 這條同時擋住「什麼都沒發生也會通過」的假綠燈——先斷言真的選到了行政區。
test("點在只有行政區的地方:選到行政區,且不出現「此點另有」", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await jumpAndClick(page, { lon: 120.72, lat: 24.05 }, 13, "districts-fill");
  const panel = page.locator("#mapDetailPanel");
  await expect(panel).toContainText("霧峰區");
  await expect(panel).not.toContainText("此點另有");
});
