// 同一點落在多個法律範圍時,全部都要列出來、依嚴重度與面積排序、預設展開最嚴重最具體的那項。
// 座標與面積由 pipeline 的 venv(shapely)對真實交付資料算出(2026-09-06):
//   OVERLAP  只被兩項涵蓋:場域 臺鐵-臺中(禁止,bbox 787.9 km²)與
//            空域 臺中清泉崗機場禁止施放範圍(紅區禁止,bbox 87.7 km²)
//            → 兩者同嚴重度,面積小的紅區排第一
//   ZHONGKE  中科超高壓變電所的 bbox 中心,實測命中 4 項:
//            中509(禁止 0.25)→ 中517(禁止 11.65)→ 中509-1(演習期間 99.63)→
//            清泉崗 200 呎黃區(限高 479.72)。這就是使用者 2026-09-06 抱怨
//            「點到哪都冒出清泉崗」的那個點——現在清泉崗黃區墊底。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

const OVERLAP = { lon: 120.59955, lat: 24.295877 };
const ZHONGKE = { lon: 120.6070835, lat: 24.201639 };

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
async function jumpAndClick(
  page: import("@playwright/test").Page,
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

test("點在重疊處:兩項都列出、紅區(面積小)排第一且展開,點第二項會切換展開與高亮", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await jumpAndClick(page, OVERLAP, 15, [
    { layer: "official-zones-fill", min: 1 },
    { layer: "caa-airspace-fill", min: 1 },
    { layer: "districts-fill", min: 1 },
  ]);

  const list = page.locator("#mapHitList");
  // 計畫 19:計數搬到 head 的副標,清單本身不再印
  await expect(page.locator("#mapSheetSubtitle")).toHaveText("這一點適用 2 項範圍");
  await expect(list).not.toContainText("這一點適用");
  const items = list.locator("details.hit");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toHaveAttribute("data-hit", "airspace:臺中清泉崗機場禁止施放範圍");
  await expect(items.nth(0)).toHaveAttribute("open", "");
  await expect(items.nth(1)).toHaveAttribute("data-hit", "zone:臺鐵-臺中");
  await expect(items.nth(1)).not.toHaveAttribute("open", "");
  // 計畫 19:head 的標題是地點(該點的行政區),項目名稱在清單裡
  await expect(page.locator("#mapSheetTitle")).toHaveText("清水區");
  // 規則 2:結果本身任何情況都不得出現准駁用語。
  // 免責聲明搬進側欄 foot(全站一次),而那句話本身含「可以飛」「合法」——那是規則 2
  // 明定的唯一例外。所以掃描範圍是 #mapHitList,不是整個側欄;「foot 有且只有一份
  // 免責」由 e2e/mapStage.spec.ts 守。
  await expect(list).not.toContainText(/可以飛|合法/);

  // 直接子代:每個 .hit 內層還有「官方原文 / 罰則原文」的 details,各自也有 summary
  await items.nth(1).locator("> summary").click();
  await expect(items.nth(1)).toHaveAttribute("open", "");
  await expect(items.nth(0)).not.toHaveAttribute("open", "");
});

test("使用者的中科案例:市府禁止區排第一,清泉崗 200 呎黃區墊底", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  // 命中的每一層都要畫出來才點,否則會斷言到一份還在補齊的清單。
  // districts-fill 一定要等:副標的行政區名來自它,2026-09-06 全套並行時就是因為
  // 少等這一層,#mapSheetSubtitle 收到空字串(單獨跑則永遠來得及,看不出問題)。
  await jumpAndClick(page, ZHONGKE, 14, [
    { layer: "official-zones-fill", min: 3 },
    { layer: "caa-airspace-fill", min: 1 },
    { layer: "districts-fill", min: 1 },
  ]);

  const items = page.locator("#mapHitList details.hit");
  await expect(items).toHaveCount(4);
  await expect(items.nth(0).locator(".badge")).toHaveText("禁止飛航");
  await expect(items.nth(0).locator(".hit__name")).toContainText("中509 ");
  await expect(items.nth(3).locator(".hit__name")).toContainText("200呎以上");
  await expect(items.nth(3).locator(".badge")).toHaveText("黃區");
  // 市府場域沒有罰則欄位:第一項的關鍵事實不得編金額
  // 市府場域沒有罰則欄位:關鍵事實不得編金額。
  // 中509 是「第一句就是通用文」的例外之一(506 處 prohibited 裡有 2 個):它的第一句是
  // 「本區禁止遙控無人機飛航活動,因執行業務得經臺中市政府同意」——全形逗號不是句號,
  // 多說了實質資訊,所以計畫 19 的抑制不適用,這一項仍會印關鍵事實。
  await expect(items.nth(0).locator(".hit__fact")).not.toContainText("萬");
  // 第二項 中517 的第一句正好是通用文,抑制生效
  await expect(items.nth(1).locator(".hit__fact")).toHaveCount(0);
  // 行政區顯示在 head 的小字,不進清單
  await expect(page.locator("#mapSheetTitle")).toHaveText("西屯區");
  await expect(page.locator("#mapSheetSubtitle")).toHaveText("這一點適用 4 項範圍");
});

// 對照組:霧峰區境內某點,實測不落在任何場域或空域(scripts/find-overlaps.mjs 的資料)。
// 這條同時擋住「什麼都沒發生也會通過」的假綠燈——先斷言真的選到了行政區。
test("點在只有行政區的地方:head 顯示行政區,沒有清單", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await jumpAndClick(page, { lon: 120.72, lat: 24.05 }, 13, [{ layer: "districts-fill", min: 1 }]);
  await expect(page.locator("#mapSheetTitle")).toContainText("霧峰區");
  await expect(page.locator("#mapSheetSubtitle")).not.toContainText("這一點適用");
});
