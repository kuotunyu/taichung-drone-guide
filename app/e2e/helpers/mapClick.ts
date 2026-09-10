// 地圖點擊的共用 helper。原本是 e2e/mapMultiHit.spec.ts 的區域函式,計畫 22 的
// e2e/officialContext.spec.ts 也要在固定座標點地圖——複製一份就是規則 19 說的重複來源,
// 所以搬到這裡。靠 main.ts 只在 DEV 暴露的 window.__taichungMap(production build 沒有)。
import type { Page } from "@playwright/test";

interface TestMap {
  jumpTo(options: { center: [number, number]; zoom: number }): void;
  project(lngLat: [number, number]): { x: number; y: number };
  queryRenderedFeatures(point: { x: number; y: number }, options: { layers: string[] }): unknown[];
}

/**
 * 跳到座標並「等圖層真的畫出來」再點。
 *
 * 不用 waitForTimeout:固定等待在全套並行搶 CPU 時不夠,queryRenderedFeatures 查不到
 * 東西、點擊沒有命中,於是這些測試在全套跑時紅、單獨跑綠(2026-09-06 實測)。把猜測的
 * 秒數調大只是把問題往後推。改成輪詢實際條件——而且要等到「該點應該命中的每一項都
 * 畫出來了」,否則會斷言到一份還在補齊的清單。
 */
export async function jumpAndClick(
  page: Page,
  point: { lon: number; lat: number },
  zoom: number,
  waitFor: { layer: string; min: number }[],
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
    ({ lon, lat, expected }) => {
      const map = (window as unknown as { __taichungMap: TestMap }).__taichungMap;
      const px = map.project([lon, lat]);
      return expected.every((e) => map.queryRenderedFeatures(px, { layers: [e.layer] }).length >= e.min);
    },
    { ...point, expected: waitFor },
    { timeout: 30_000 },
  );
  const box = await page.locator("#map canvas").boundingBox();
  const px = await page.evaluate(({ lon, lat }) => {
    const p = (window as unknown as { __taichungMap: TestMap }).__taichungMap.project([lon, lat]);
    return { x: p.x, y: p.y };
  }, point);
  await page.mouse.click(box!.x + px.x, box!.y + px.y);
}
