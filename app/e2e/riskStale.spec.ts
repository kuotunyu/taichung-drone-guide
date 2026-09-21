// 計畫 22(A08):欄位修改後,舊結果要標成待重新計算。
//
// 2026-09-10 基線實測(改前):帶入中303 後把重量改成 2500 但不送出,畫面仍是「25 中風險」,
// 沒有任何「待更新」提示——舊結果被當成目前的結果。
// 與地圖無關的部分放這裡;帶入官方限制之後的「地點已變更」在 officialContext.spec.ts。
// 表單綁定在 bindEvents()(同步於 DOMContentLoaded),所以這裡不等地圖就緒,與 riskChecker.spec.ts 相同。
import { expect, test } from "@playwright/test";
import { installMapMocks } from "./helpers/mocks.ts";

const STALE_TEXT = "條件已變更,請重新計算。下方仍是上一次的結果。";

test("夜間欄位修改未重算時，提醒與分數維持上一次快照；重算後一起更新", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#riskResult .operation-reminders")).toHaveCount(0);

  await page.locator("#nightInput").check();
  await expect(page.locator("#riskResult .result-stale")).toBeVisible();
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("0");
  await expect(page.locator("#riskResult .operation-reminders")).toHaveCount(0);

  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("20");
  await expect(page.locator("#riskResult .operation-reminders")).toContainText("夜間操作原則受限制");
});

test("有結果之後改重量:提示待重新計算、分數環去色、KPI 與洞察不再說「目前」;重新產生後恢復", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  await page.locator("#riskForm button.primary-action").click();
  const score = await page.locator("#riskResult .score-ring strong").innerText();
  await expect(page.locator("#heroRiskScore")).toHaveText(score);
  await expect(page.locator("#riskResult .result-stale")).toHaveCount(0);

  await page.locator("#weightInput").fill("2500");

  const notice = page.locator("#riskResult .result-stale");
  await expect(notice).toHaveText(STALE_TEXT);
  // 提示在分數環正上方;舊分數還看得到,但標成過期
  await expect(page.locator("#riskResult .result-stale + .score-ring")).toHaveCount(1);
  await expect(page.locator("#riskResult .score-ring")).toHaveClass(/is-stale/);
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText(score);
  // 分數出現的另外兩處也不再把舊分數叫做「目前」
  await expect(page.locator("#heroRiskScore")).toHaveText("待重新計算");
  await expect(page.locator("#insightList")).toContainText("任務條件已變更，分數待重新計算。");
  await expect(page.locator("#insightList")).not.toContainText("目前輸入條件分數為");

  await page.locator("#riskForm button.primary-action").click();
  await expect(notice).toHaveCount(0);
  await expect(page.locator("#riskResult .score-ring")).not.toHaveClass(/is-stale/);
  const newScore = await page.locator("#riskResult .score-ring strong").innerText();
  // 2500 g 跨過 2 公斤門檻,分數確實重算了
  expect(Number(newScore)).toBeGreaterThan(Number(score));
  await expect(page.locator("#heroRiskScore")).toHaveText(newScore);
  await expect(page.locator("#insightList")).toContainText(`目前輸入條件分數為 ${newScore}`);
});

test("改掉又改回原值:提示消失(過期是比較出來的,不是一按就永遠亮著的開關)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  await page.locator("#riskForm button.primary-action").click();
  const score = await page.locator("#riskResult .score-ring strong").innerText();
  const notice = page.locator("#riskResult .result-stale");

  await page.locator("#altitudeInput").fill("121");
  await expect(notice).toBeVisible();
  await page.locator("#altitudeInput").fill("40");
  await expect(notice).toHaveCount(0);
  await expect(page.locator("#heroRiskScore")).toHaveText(score);

  // 勾選框與下拉也算
  await page.locator("#nightInput").check();
  await expect(notice).toBeVisible();
  await page.locator("#nightInput").uncheck();
  await expect(notice).toHaveCount(0);

  const purpose = page.locator("#purposeInput");
  const original = await purpose.inputValue();
  const other = await purpose
    .locator("option")
    .evaluateAll((options, current) => options.map((o) => (o as HTMLOptionElement).value).find((v) => v !== current), original);
  await purpose.selectOption(other!);
  await expect(notice).toBeVisible();
  await purpose.selectOption(original);
  await expect(notice).toHaveCount(0);
});

test("還沒有結果時改欄位:不出現待更新提示(沒有舊結果可以過期)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  await page.locator("#weightInput").fill("2500");
  await page.locator("#crowdInput").check();
  await page.locator("#districtInput").selectOption("西屯區");

  await expect(page.locator("#riskResult")).toContainText("尚未產生結果");
  await expect(page.locator("#riskResult .result-stale")).toHaveCount(0);
  await expect(page.locator("#heroRiskScore")).toHaveText("尚未評估");
});

test("有結果之後把重量清空:先標過期;送出之後是「請先修正」,不是過期的舊分數", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  await page.locator("#riskForm button.primary-action").click();
  await page.locator("#weightInput").fill("");
  await expect(page.locator("#riskResult .result-stale")).toBeVisible();

  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#riskResult .score-ring")).toHaveCount(0);
  await expect(page.locator("#riskResult .result-stale")).toHaveCount(0);
  await expect(page.locator("#riskResult")).toContainText("請先修正上面標示的欄位");
  await expect(page.locator("#heroRiskScore")).toHaveText("尚未評估");
});
