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
