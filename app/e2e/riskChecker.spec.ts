// 風險檢查器主流程:填表 → 送出 → 分數環/等級徽章/建議與風險來源渲染、hero 分數同步。
// 表單綁定在 bindEvents()(同步於 DOMContentLoaded),故本 spec 刻意「不等地圖就緒」——
// 順便證明核心教學功能不依賴地圖初始化完成。
import { expect, test } from "@playwright/test";
import { installMapMocks } from "./helpers/mocks.ts";

test("填寫任務條件送出後產生風險結果,hero 分數同步", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  await expect(page.locator("#riskResult")).toContainText("尚未產生結果");

  await page.locator("#districtInput").selectOption("西屯區");
  await page.locator("#crowdInput").check();
  await page.locator("#nightInput").check();
  await page.locator("#altitudeInput").fill("80");
  await page.locator("#riskForm button.primary-action").click();

  const scoreText = await page.locator("#riskResult .score-ring strong").innerText();
  expect(Number(scoreText)).toBeGreaterThan(0);
  await expect(page.locator("#riskResult .badge").first()).toContainText("風險");
  await expect(page.locator("#riskResult")).toContainText("謹慎建議");
  await expect(page.locator("#riskResult")).toContainText("風險來源");

  // hero KPI 與結果面板讀同一份 state.lastRisk,分數必須一致
  await expect(page.locator("#heroRiskScore")).toHaveText(scoreText);
});

// ---- 計畫 21(U03):未填寫與不合理數值不得被當作 0 分 ----
// 2026-09-09 實測改前:重量與高度兩欄清空提交 → 0 分、低風險、KPI 顯示 0。
// 「未知」被呈現成「最安全」,而使用者看到的最醒目結論就是那個綠色的「低風險」。
test("重量與高度空白提交:不產生分數,欄位標錯誤,焦點移到第一個錯誤欄位", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  // 還沒算過就不該印 0(0 與「真的算出 0 分」在同一張卡上長得一樣)
  await expect(page.locator("#heroRiskScore")).toHaveText("尚未評估");

  await page.locator("#weightInput").fill("");
  await page.locator("#altitudeInput").fill("");
  await page.locator("#riskForm button.primary-action").click();

  // 沒有分數環、沒有等級徽章
  await expect(page.locator("#riskResult .score-ring")).toHaveCount(0);
  await expect(page.locator("#riskResult")).toContainText("請先修正上面標示的欄位");
  await expect(page.locator("#heroRiskScore")).toHaveText("尚未評估");

  // 兩欄都標成無效,而且各自有可讀的訊息(以 aria-describedby 關聯)
  await expect(page.locator("#weightInput")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#altitudeInput")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#weightInputError")).toContainText("必須大於 0");
  await expect(page.locator("#altitudeInputError")).toContainText("必須大於 0");
  await expect(page.locator("#weightInput")).toHaveAttribute("aria-describedby", "weightInputError");

  // 焦點移到第一個錯誤欄位:表單捲出視窗時,只把訊息寫進 DOM 使用者不會知道發生什麼事
  await expect(page.locator("#weightInput")).toBeFocused();

  // 規則 2:任何情況都不得出現准駁用語
  await expect(page.locator("#riskResult")).not.toContainText(/可以飛|合法/);
});

test("修正後恢復正常:錯誤標記清除、分數重新產生", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  await page.locator("#weightInput").fill("0");
  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#weightInput")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#altitudeInput")).not.toHaveAttribute("aria-invalid", "true");

  await page.locator("#weightInput").fill("1500");
  await page.locator("#crowdInput").check();
  await page.locator("#riskForm button.primary-action").click();

  await expect(page.locator("#weightInput")).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#weightInputError")).toBeHidden();
  const score = await page.locator("#riskResult .score-ring strong").innerText();
  expect(Number(score)).toBeGreaterThan(0);
  await expect(page.locator("#heroRiskScore")).toHaveText(score);
});

test("超過合理性上限:25,001 g 被擋下,訊息指向單位而不是法規門檻", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  await page.locator("#weightInput").fill("25001");
  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#weightInputError")).toContainText("單位是公克");
  await expect(page.locator("#riskResult .score-ring")).toHaveCount(0);

  // 上限是「這一定是打錯單位」,不是法定門檻:超限任務(15 kg / 400 m)仍要填得進來
  await page.locator("#weightInput").fill("15000");
  await page.locator("#altitudeInput").fill("400");
  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#riskResult .score-ring")).toHaveCount(1);
});
