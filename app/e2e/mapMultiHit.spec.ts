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
import { jumpAndClick } from "./helpers/mapClick.ts";

const OVERLAP = { lon: 120.59955, lat: 24.295877 };
const ZHONGKE = { lon: 120.6070835, lat: 24.201639 };
// pipeline/.venv 的 Shapely representative_point() 從實際交付的中157幾何算出；
// 這是已知內點，不模擬 GPS，也不把搜尋結果或區域中心當成使用者座標。
const GAOMEI = { lon: 120.54452934276642, lat: 24.322736 };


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
  await expect(page.locator("#mapHitList")).toContainText("此點位查到 2 項");
  await expect(list).not.toContainText("這一點適用");
  const items = list.locator("details.hit");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toHaveAttribute("data-hit", "airspace:臺中清泉崗機場禁止施放範圍");
  await expect(items.nth(0)).toHaveAttribute("open", "");
  await expect(items.nth(1)).toHaveAttribute("data-hit", "zone:臺鐵-臺中");
  await expect(items.nth(1)).not.toHaveAttribute("open", "");
  // 計畫 19:head 的標題是地點(該點的行政區),項目名稱在清單裡
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  await expect(page.locator("#mapSheetSubtitle")).toHaveText("清水區");
  await expect(list.locator("[data-apply-map-query]")).toHaveCount(1);
  await expect(list.locator("[data-apply-map-zone]")).toHaveCount(0);
  await expect(list).not.toContainText("請在地圖上點選實際起降點");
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
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  await expect(page.locator("#mapSheetSubtitle")).toHaveText("西屯區");
  await expect(page.locator("#mapHitList")).toContainText("此點位查到 4 項");
});

// 對照組:霧峰區境內某點,實測不落在任何場域或空域(scripts/find-overlaps.mjs 的資料)。
// 這條同時擋住「什麼都沒發生也會通過」的假綠燈——先斷言真的選到了行政區。
test("點在只有行政區的地方:head 顯示行政區,沒有清單", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await jumpAndClick(page, { lon: 120.72, lat: 24.05 }, 13, [{ layer: "districts-fill", min: 1 }]);
  await expect(page.locator("#mapHitList")).toContainText("霧峰區");
  await expect(page.locator("#mapSheetSubtitle")).not.toContainText("這一點適用");
});

// ---- 計畫 21(U01):命中不得取決於圖層開關 ----
// 2026-09-09 實測改前:中科點民航局圖層 ON 4 項 / OFF 3 項;關「市府公告」517 處全消失。
// 現在法律範圍的命中來自幾何(core/pointQuery.ts),圖層開關只影響繪製。
// jumpAndClick 的 waitFor 只能等「還開著」的圖層——命中不需要圖層畫出來,只需要 canvas 收到點擊。
type LayerKey = "districts" | "official" | "caa";

async function setLayersOff(page: import("@playwright/test").Page, off: LayerKey[]): Promise<void> {
  const popover = page.locator("#mapLayersPopover");
  await popover.locator("> summary").click();
  for (const key of ["districts", "official", "caa"] as LayerKey[]) {
    const box = page.locator('#mapLayerToggles input[data-map-layer="' + key + '"]');
    if (off.includes(key)) await box.uncheck();
    else await box.check();
  }
  await popover.locator("> summary").click();
}

const ALL_ON = [
  { layer: "official-zones-fill", min: 3 },
  { layer: "caa-airspace-fill", min: 1 },
  { layer: "districts-fill", min: 1 },
];

for (const off of [["caa"], ["official"], ["districts"], ["caa", "official", "districts"]] as LayerKey[][]) {
  test("關掉 " + off.join("+") + " 圖層:中科點仍是 4 項且名稱相同,head 仍是西屯區", async ({ page }) => {
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);

    await jumpAndClick(page, ZHONGKE, 14, ALL_ON);
    const baseline = await page.locator("#mapHitList details.hit .hit__name").allTextContents();
    expect(baseline).toHaveLength(4);

    await setLayersOff(page, off);
    const stillOn = ALL_ON.filter(
      (w) =>
        !(off.includes("official") && w.layer === "official-zones-fill") &&
        !(off.includes("caa") && w.layer === "caa-airspace-fill") &&
        !(off.includes("districts") && w.layer === "districts-fill"),
    );
    await jumpAndClick(page, ZHONGKE, 14, stillOn);

    await expect(page.locator("#mapHitList details.hit")).toHaveCount(4);
    expect(await page.locator("#mapHitList details.hit .hit__name").allTextContents()).toEqual(baseline);
    await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
    await expect(page.locator("#mapSheetSubtitle")).toHaveText("西屯區");
    await expect(page.locator("#mapHitList")).toContainText("此點位查到 4 項");
    // 幾何命中的項目不該有「點到圖示」的提示；其他時段與高度說明也使用 .hit__note。
    await expect(page.locator("#mapHitList")).not.toContainText("點到的是場域圖示");
  });
}

test("高美中157內點:隱藏市府圖層前後命中 ID 完全相同", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClick(page, GAOMEI, 14, [
    { layer: "official-zones-fill", min: 1 },
    { layer: "districts-fill", min: 1 },
  ]);
  const hitItems = page.locator("#mapHitList details.hit");
  const baselineIds = await hitItems.evaluateAll((items) => items.map((item) => item.getAttribute("data-hit")));
  expect(baselineIds).toContain("zone:中157");

  await setLayersOff(page, ["official"]);
  await jumpAndClick(page, GAOMEI, 14, [{ layer: "districts-fill", min: 1 }]);

  const hiddenLayerIds = await hitItems.evaluateAll((items) => items.map((item) => item.getAttribute("data-hit")));
  expect(hiddenLayerIds).toEqual(baselineIds);
  expect(hiddenLayerIds).toContain("zone:中157");
});
