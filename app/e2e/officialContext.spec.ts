// 計畫 21(U02):官方限制必須持續顯示在風險結果裡。
//
// 2026-09-09 實測改前:官方場域下拉選「中157 高美重要濕地」→ 側欄徽章「禁止飛航」→
// 點「帶入風險檢查器」→ 得到 25 分中風險(公告文字裡的「飛航活動」讓 nearCrowd 被勾起)→
// 取消「靠近人群」再送出 → **0 分、低風險**,而畫面上完全看不到那個「禁止飛航」。
// 分數是教學提示,公告是事實;取消一個 checkbox 不該讓事實消失。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { jumpAndClick } from "./helpers/mapClick.ts";

/** 選場域 → 確認側欄徽章 → 帶入。回傳帶入前側欄顯示的徽章文字。 */
async function applyGaomei(page: import("@playwright/test").Page): Promise<void> {
  await page.locator("#mapZoneSelect").selectOption("中157");
  await expect(page.locator("#mapHitList")).toContainText("高美重要濕地");
  await expect(page.locator("#mapHitList .badge").first()).toHaveText("禁止飛航");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
}

test("帶入禁止飛航的場域:官方限制排在分數之前,焦點移到結果", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await applyGaomei(page);

  const official = page.locator("#riskResult .official-context");
  await expect(official).toBeVisible();
  await expect(official).toContainText("中157 高美重要濕地");
  await expect(official.locator(".badge")).toHaveText("禁止飛航");
  await expect(official).toContainText("不是實際起降座標的比對");
  await expect(official.locator("a")).toHaveAttribute("href", /taichung/);

  // 官方限制必須在分數環之前:使用者第一眼看到的是公告,不是教學分數
  const order = await page.evaluate(() => {
    const result = document.getElementById("riskResult")!;
    const context = result.querySelector(".official-context")!;
    const ring = result.querySelector(".score-ring")!;
    return context.compareDocumentPosition(ring) & Node.DOCUMENT_POSITION_FOLLOWING ? "context-first" : "ring-first";
  });
  expect(order).toBe("context-first");

  // 使用者 2026-09-08 回報「按鈕變成已帶入,但畫面留在地圖」
  await expect(page.locator("#riskResult")).toBeFocused();
  await expect(page.locator("#heroOfficialState")).toHaveText("已選場域:禁止飛航");
  await expect(page.locator("#riskResult")).not.toContainText(/可以飛|合法/);
});

// 計畫 22 改寫。原本這條先斷言「帶入後人群被自動勾起」——那正是 02 文件 A03 要求移除的行為
// (批次 0 實測 514 個場域 100% 會被勾)。斷言的意圖不變:**分數怎麼變,官方限制都不能消失**。
// 改成使用者自己勾人群、看到分數、再取消。
test("手動勾人群讓分數上升、再取消讓分數掉到 0:禁止飛航始終都在(U02 的重現路徑)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await applyGaomei(page);

  await expect(page.locator("#crowdInput")).not.toBeChecked();
  await page.locator("#crowdInput").check();
  await page.locator("#riskForm button.primary-action").click();
  const before = Number(await page.locator("#riskResult .score-ring strong").innerText());
  expect(before).toBeGreaterThan(0);
  await expect(page.locator("#riskResult .official-context")).toContainText("中157 高美重要濕地");

  await page.locator("#crowdInput").uncheck();
  await page.locator("#riskForm button.primary-action").click();

  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("0");
  await expect(page.locator("#riskResult")).toContainText("輸入條件提示分數");
  await expect(page.locator("#riskResult")).toContainText("輸入條件提示等級:低");
  await expect(page.locator("#riskResult")).not.toContainText("低風險");
  await expect(page.locator("#riskResult .score-ring + p .badge")).toHaveClass("badge");
  await expect(page.locator("#riskResult")).toContainText("請先處理上方公告及適用條件");
  // 分數掉到 0,公告不動
  await expect(page.locator("#riskResult .official-context")).toContainText("中157 高美重要濕地");
  await expect(page.locator("#riskResult .official-context .badge")).toHaveText("禁止飛航");
  await expect(page.locator("#heroOfficialState")).toHaveText("已選場域:禁止飛航");
  await expect(page.locator("#riskResult")).not.toContainText(/可以飛|合法/);
});

test("把重量清空再送出:沒有分數,官方限制照樣在", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await applyGaomei(page);
  await page.locator("#weightInput").fill("");
  await page.locator("#riskForm button.primary-action").click();

  await expect(page.locator("#riskResult .score-ring")).toHaveCount(0);
  await expect(page.locator("#riskResult")).toContainText("請先修正上面標示的欄位");
  await expect(page.locator("#riskResult .official-context")).toContainText("中157 高美重要濕地");
  await expect(page.locator("#heroRiskScore")).toHaveText("尚未評估");
});

// 計畫 22 改寫(規格變更,不是預期值錯了)。計畫 21 的這條斷言「手動改行政區 → 官方限制清掉」;
// 02 文件 A08 要求的是**保留**並顯示「地點已變更,請重新選點查詢」,讓舊公告帶失效提示,
// 而不是讓它消失。原斷言的意圖——改了地點之後,不能再把上一個場域的公告當成這個地點的——不變:
// 「官方查詢」KPI 同樣不再說「已選場域」。
test("手動改行政區:官方限制保留並標「地點已變更」,分數也標待重新計算;改回帶入時那一區,兩個提示都消失", async ({
  page,
}) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await applyGaomei(page);
  await expect(page.locator("#districtInput")).toHaveValue("清水區");
  const official = page.locator("#riskResult .official-context");
  await expect(official).toBeVisible();

  await page.locator("#districtInput").selectOption("西屯區");
  // 區塊還在,內容也還在
  await expect(official).toContainText("中157 高美重要濕地");
  await expect(official.locator(".badge")).toHaveText("禁止飛航");
  // 標題正下方一行失效提示,說出這份公告對應的是哪一區
  const stale = official.locator("h3 + .official-context__stale");
  await expect(stale).toHaveText("地點已變更,請重新選點查詢。下列公告是先前帶入的地點(清水區)的資訊。");
  await expect(official).toHaveClass(/is-stale/);
  // 行政區也是計分條件:分數同樣待重新計算
  await expect(page.locator("#riskResult .result-stale")).toBeVisible();
  await expect(page.locator("#heroOfficialState")).toHaveText("待重新查詢");
  await expect(page.locator("#heroOfficialState")).not.toHaveText(/已選場域/);
  await expect(page.locator("#riskResult")).not.toContainText(/可以飛|合法|安全通過/);

  // 改回帶入時那一區:公告又對應目前的地點了
  await page.locator("#districtInput").selectOption("清水區");
  await expect(official.locator(".official-context__stale")).toHaveCount(0);
  await expect(official).not.toHaveClass(/is-stale/);
  await expect(page.locator("#riskResult .result-stale")).toHaveCount(0);
  await expect(page.locator("#heroOfficialState")).toHaveText("已選場域:禁止飛航");
});

test("帶入後改重量:只標「條件已變更」,官方限制**沒有**「地點已變更」(地點沒變)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await applyGaomei(page);
  await page.locator("#weightInput").fill("2500");

  await expect(page.locator("#riskResult .result-stale")).toHaveText("條件已變更,請重新計算。下方仍是上一次的結果。");
  await expect(page.locator("#riskResult .official-context__stale")).toHaveCount(0);
  await expect(page.locator("#riskResult .official-context")).not.toHaveClass(/is-stale/);
  await expect(page.locator("#heroOfficialState")).toHaveText("已選場域:禁止飛航");
  await expect(page.locator("#heroRiskScore")).toHaveText("待重新計算");

  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#riskResult .result-stale")).toHaveCount(0);
  await expect(page.locator("#riskResult .official-context")).toContainText("中157 高美重要濕地");
});

test("地點變更後按產生結果:分數更新了,地點提示仍在(重算分數不會讓舊地點變成新地點);重新帶入才消失", async ({
  page,
}) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await applyGaomei(page);
  await page.locator("#districtInput").selectOption("西屯區");
  await page.locator("#riskForm button.primary-action").click();

  await expect(page.locator("#riskResult .result-stale")).toHaveCount(0);
  await expect(page.locator("#riskResult .official-context__stale")).toBeVisible();
  await expect(page.locator("#heroOfficialState")).toHaveText("待重新查詢");
  // 分數是依目前表單(西屯區)算的,所以 KPI 是數字,不是「待重新計算」
  await expect(page.locator("#heroRiskScore")).toHaveText(/^\d+$/);

  // 重新帶入同一個場域:行政區回到清水區,官方限制又對應目前的地點
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await expect(page.locator("#districtInput")).toHaveValue("清水區");
  await expect(page.locator("#riskResult .official-context__stale")).toHaveCount(0);
  await expect(page.locator("#heroOfficialState")).toHaveText("已選場域:禁止飛航");
});

test("帶入教學標記不會產生官方限制(demo 資料不能冒充公告)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  // 地標下拉走的是 data-apply-map-point 那條分流
  const select = page.locator("#mapPointSelect");
  await select.selectOption({ index: 1 });
  await page.locator("#mapDetailPanel [data-apply-map-point]").first().click();

  await expect(page.locator("#riskResult .official-context")).toHaveCount(0);
  await expect(page.locator("#heroOfficialState")).not.toHaveText(/已選場域/);
});

// ---- 計畫 22(A01):點座標帶入 vs 已選場域帶入 ----
// 固定測試點由幾何本身算出(docs/usability-review-2026-09-10/批次0-基線重現與盤點-2026-09-10.md §5):
// 中303 範圍內的這一點實測命中 2 項——市府中303 與民航局 200 呎黃區。
const DAJIA = { lon: 120.626902, lat: 24.339611 };

test("選單帶入 中303:「已選場域資訊」,只有 1 項,並給出去點實際起降點的下一步", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中303");
  await expect(page.locator("#mapHitList")).toContainText("大甲淨水廠");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();

  const official = page.locator("#riskResult .official-context");
  await expect(official.locator("h3")).toHaveText("官方限制(已選場域資訊)");
  await expect(official).toContainText("中303 大甲淨水廠");
  await expect(official).toContainText("在地圖上點選實際起降點");
  // 已選場域不得冒充座標比對:沒有座標、沒有民航局那一項
  await expect(official).not.toContainText("查詢座標");
  await expect(official).not.toContainText("清泉崗");
  await expect(page.locator("#heroOfficialState")).toHaveText("已選場域:禁止飛航");
});

test("在中303 範圍內點地圖再帶入:「此查詢點命中 2 項公告」,含民航局黃區與座標", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClick(page, DAJIA, 15, [
    { layer: "official-zones-fill", min: 1 },
    { layer: "caa-airspace-fill", min: 1 },
  ]);
  await expect(page.locator("#mapHitList details.hit")).toHaveCount(2);
  await page.locator("#mapHitList [data-apply-map-query]").click();

  const official = page.locator("#riskResult .official-context");
  await expect(official.locator("h3")).toHaveText("此查詢點命中 2 項公告");
  await expect(official.locator("li")).toHaveCount(2);
  await expect(official).toContainText("中303 大甲淨水廠");
  await expect(official).toContainText("臺中清泉崗機場200呎以上禁止施放範圍");
  await expect(official).toContainText("民航局即時狀態");
  await expect(official).toContainText("查詢座標 24.3396");
  await expect(official).not.toContainText("已選場域資訊");
  await expect(page.locator("#heroOfficialState")).toHaveText("查詢點命中 2 項");
  await expect(page.locator("#riskResult")).not.toContainText(/可以飛|合法/);
});

test("CAA-only 點位可明確帶入完整查詢,不自動勾選環境條件", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClick(page, { lon: 120.6217, lat: 24.2647 }, 15, [
    { layer: "caa-airspace-fill", min: 1 },
    { layer: "districts-fill", min: 1 },
  ]);
  await expect(page.locator("#mapHitList details.hit")).toHaveCount(1);
  await expect(page.locator("#mapHitList [data-apply-map-query]")).toHaveCount(1);
  await page.locator("#mapHitList [data-apply-map-query]").click();

  const official = page.locator("#riskResult .official-context");
  await expect(official.locator("h3")).toHaveText("此查詢點命中 1 項公告");
  await expect(official).toContainText("臺中清泉崗機場禁止施放範圍");
  await expect(page.locator("#districtInput")).toHaveValue("清水區");
  for (const id of ["crowdInput", "buildingInput", "roadInput", "airportInput"]) {
    await expect(page.locator("#" + id), id).not.toBeChecked();
  }
});

test("點座標查詢之後改用選單選別的場域再帶入:回到「已選場域資訊」,不沿用上一次的座標", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClick(page, DAJIA, 15, [{ layer: "official-zones-fill", min: 1 }]);
  await expect(page.locator("#mapHitList details.hit")).toHaveCount(2);
  await page.locator("#mapZoneSelect").selectOption("中157");
  await expect(page.locator("#mapHitList")).toContainText("高美重要濕地");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();

  const official = page.locator("#riskResult .official-context");
  await expect(official.locator("h3")).toHaveText("官方限制(已選場域資訊)");
  await expect(official).not.toContainText("查詢座標");
});

test("演習期間的場域:說「時段狀態待確認」,不寫成已解除也不寫成永久禁止(02 文件 T03)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中509-1");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();

  const official = page.locator("#riskResult .official-context");
  await expect(official).toContainText("演習期間限制");
  await expect(official.locator(".official-context__timing")).toContainText("時段狀態待確認");
});

// ---- 計畫 22(A03):帶入不再替使用者勾環境條件 ----
test("帶入 中303:不勾人群、分數 0;鎮瀾宮只在收合的「同區教學案例」裡(02 文件 T22)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中303");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();

  // 2026-09-10 改前:人群被自動勾起、25 分中風險
  for (const id of ["crowdInput", "buildingInput", "roadInput", "airportInput"]) {
    await expect(page.locator("#" + id), id).not.toBeChecked();
  }
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("0");
  // 大甲淨水廠的名稱沒有任何環境線索,所以不該有建議
  await expect(page.locator(".field-suggestion")).toHaveCount(0);
  await expect(page.locator("#riskSuggestionNote")).toBeHidden();

  // 鎮瀾宮:收在說明「不描述目前選定的場域」的收合區塊裡,預設收合
  const demo = page.locator("#riskResult details.demo-zones");
  await expect(demo.locator("summary")).toHaveText("同區教學案例(不描述目前選定的場域)");
  await expect(demo).not.toHaveAttribute("open", "");
  await expect(page.locator("#riskResult h3", { hasText: "demo 場域" })).toHaveCount(0);
});

test("帶入名稱有線索的場域:「建議確認」但不勾;使用者自己勾了之後建議標記消失", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("高鐵-臺中");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();

  const roadLabel = page.locator("label", { has: page.locator("#roadInput") });
  await expect(page.locator("#roadInput")).not.toBeChecked();
  await expect(roadLabel.locator(".field-suggestion")).toHaveText("建議確認");
  // 完整比對:名稱只出現一次(改前 7 個 id 與 name 相同的場域會拼成「高鐵-臺中 高鐵-臺中」)
  await expect(page.locator("#riskSuggestionNote")).toContainText("依場域「高鐵-臺中」的名稱推測");
  await expect(page.locator("#riskSuggestionNote")).toContainText("不計入分數");
  // 建議不計分:分數仍是 0
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("0");

  await page.locator("#roadInput").check();
  await expect(roadLabel.locator(".field-suggestion")).toHaveCount(0);
  await expect(page.locator("#riskSuggestionNote")).toBeHidden();
});

// 計畫 22 施工中截圖發現、計畫 21 起就在正式站上的版面問題:#risk-checker 讓表單卡片與結果
// 等高,grid 把多出來的高度平分給表單每一列。2026-09-10 正式站帶入中303 後按鈕高 284px、
// 勾選格 197/223px。修法是 .risk-form { align-content: start }。
test("帶入後表單的列不被右側結果撐開(桌機並排版面)", async ({ page }) => {
  await installMapMocks(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中303");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await expect(page.locator("#riskResult .official-context")).toBeVisible();

  const form = (await page.locator("#riskForm").boundingBox())!;
  const result = (await page.locator("#riskResult").boundingBox())!;
  // 前提:兩欄並排,而且結果比表單內容高很多——不然這條測不到東西
  expect(result.x, "表單與結果並排").toBeGreaterThan(form.x + form.width - 1);
  expect(result.height, "結果高到足以撐開表單").toBeGreaterThan(1000);
  // 卡片照樣與結果等高(設計本意)
  expect(Math.abs(form.height - result.height)).toBeLessThan(2);

  // 內容維持自然高度:按鈕 48px、勾選格 80/105px 左右
  const button = (await page.locator("#riskForm .primary-action").boundingBox())!;
  expect(button.height).toBeLessThan(80);
  const labelHeights = await page
    .locator(".toggle-grid label")
    .evaluateAll((labels) => labels.map((label) => label.getBoundingClientRect().height));
  expect(Math.max(...labelHeights)).toBeLessThan(140);
});
