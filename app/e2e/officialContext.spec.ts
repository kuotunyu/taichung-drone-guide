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

test("取消「靠近人群」讓分數掉到 0:禁止飛航仍然在(U02 的重現路徑)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await applyGaomei(page);

  // 公告文字含「飛航活動」,legacy 的正規表示式因此勾起「靠近人群」——這是既有行為
  await expect(page.locator("#crowdInput")).toBeChecked();
  const before = Number(await page.locator("#riskResult .score-ring strong").innerText());
  expect(before).toBeGreaterThan(0);

  await page.locator("#crowdInput").uncheck();
  await page.locator("#riskForm button.primary-action").click();

  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("0");
  await expect(page.locator("#riskResult")).toContainText("低風險");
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

test("手動改行政區:官方限制清掉——已經換地點了,上一個場域的公告不再適用", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await applyGaomei(page);
  await expect(page.locator("#districtInput")).toHaveValue("清水區");
  await expect(page.locator("#riskResult .official-context")).toBeVisible();

  await page.locator("#districtInput").selectOption("西屯區");
  await expect(page.locator("#riskResult .official-context")).toHaveCount(0);
  await expect(page.locator("#heroOfficialState")).not.toHaveText(/已選場域/);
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
  // 側欄第一項是市府中303(禁止,嚴重度 0),點它的帶入鈕
  await page.locator('#mapHitList details.hit[data-hit="zone:中303"] [data-apply-map-zone]').click();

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
