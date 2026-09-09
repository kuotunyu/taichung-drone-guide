// 計畫 21(U02):官方限制必須持續顯示在風險結果裡。
//
// 2026-09-09 實測改前:官方場域下拉選「中157 高美重要濕地」→ 側欄徽章「禁止飛航」→
// 點「帶入風險檢查器」→ 得到 25 分中風險(公告文字裡的「飛航活動」讓 nearCrowd 被勾起)→
// 取消「靠近人群」再送出 → **0 分、低風險**,而畫面上完全看不到那個「禁止飛航」。
// 分數是教學提示,公告是事實;取消一個 checkbox 不該讓事實消失。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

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
