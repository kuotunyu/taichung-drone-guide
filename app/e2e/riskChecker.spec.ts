// 風險檢查器主流程:填表 → 送出 → 分數環/等級徽章/建議與風險來源渲染、hero 分數同步。
// 表單綁定在 bindEvents()(同步於 DOMContentLoaded),故本 spec 刻意「不等地圖就緒」——
// 順便證明核心教學功能不依賴地圖初始化完成。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { selectToolbarZone } from "./helpers/toolbar.ts";

test("填寫任務條件送出後產生風險結果,hero 分數同步", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  await expect(page.locator("#risk-checker .section-heading p")).toContainText("不代表位置查核");
  await expect(page.locator("#riskResult")).toContainText("尚未產生結果");

  await page.locator("#districtInput").selectOption("西屯區");
  await page.locator("#crowdInput").check();
  await page.locator("#nightInput").check();
  await page.locator("#altitudeInput").fill("80");
  await page.locator("#riskForm button.primary-action").click();

  const scoreText = await page.locator("#riskResult .score-ring strong").innerText();
  expect(Number(scoreText)).toBeGreaterThan(0);
  await expect(page.locator("#riskResult .badge").first()).toContainText("輸入條件提示程度:");
  await expect(page.locator("#riskResult")).toContainText("尚未帶入位置查核結果");
  await expect(page.locator('#riskResult a[href="#taichung-map"]')).toHaveText("返回地圖查核實際起降點");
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

// ---- 計畫 23(規則 20):送出後捲到結果,只在表單與結果上下疊時 ----
// .panel-grid 在 ≤1180 變一欄(base.css):結果在表單下面、視窗外,送出要把人帶過去。>1180 並排,
// scrollIntoView 會把同一列的表單一起捲走,所以不捲、焦點不搬。手機那一側在 e2e/mobile/riskForm.mobile.spec.ts。
test("1280(表單與結果並排):送出不捲動、焦點不搬到結果區", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await installMapMocks(page);
  await page.goto("/");
  const submit = page.locator("#riskForm button.primary-action");
  await submit.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await submit.click();
  await expect(page.locator("#riskResult .score-ring")).toHaveCount(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await expect(page.locator("#riskResult")).not.toBeFocused();
});

test("1024(上下疊):送出後捲到結果、焦點在結果區", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await installMapMocks(page);
  await page.goto("/");
  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#riskResult .score-ring")).toHaveCount(1);
  await expect(page.locator("#riskResult")).toBeFocused();
  await expect(page.locator("#riskResult")).toBeInViewport();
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

// 計畫 26(R2-P3-12):`.field-error { display: block }` 蓋掉了 hidden 屬性——沒有錯誤時上下 margin 還在,
// 重量 / 高度兩格比旁邊的下拉高。計畫 23 只在 ≤820 收掉,桌機那一份到這一輪才修。
test("桌機:沒有錯誤時,隱藏的欄位錯誤不佔任何高度", async ({ page }) => {
  await page.goto("/");
  await page.locator("#riskForm").waitFor();
  const metrics = await page.evaluate(() => {
    const error = document.querySelector("#riskForm .field-error")!;
    const weightLabel = document.querySelector("#weightInput")!.closest("label")!;
    const selectLabel = document.querySelector("#riskForm select")!.closest("label")!;
    return {
      hidden: error.hasAttribute("hidden"),
      display: getComputedStyle(error).display,
      errorHeight: Math.round(error.getBoundingClientRect().height),
      weightLabelHeight: Math.round(weightLabel.getBoundingClientRect().height),
      selectLabelHeight: Math.round(selectLabel.getBoundingClientRect().height),
    };
  });
  expect(metrics.hidden, "預設沒有錯誤").toBe(true);
  expect(metrics.display).toBe("none");
  expect(metrics.errorHeight, "隱藏時不佔高度").toBe(0);
  // 剩下的 3–4px 是 <input> 與 <select> 的邊框 / 內距差,不是幽靈 margin
  expect(Math.abs(metrics.weightLabelHeight - metrics.selectLabelHeight)).toBeLessThanOrEqual(5);
});
test("249g、40m、夜間仍是 20 分，但操作限制提醒先於教學分數", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await selectToolbarZone(page, "中303");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await page.locator("#nightInput").check();
  await page.locator("#riskForm button.primary-action").click();

  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("20");
  const reminders = page.locator("#riskResult .operation-reminders");
  await expect(reminders).toContainText("夜間操作原則受限制");
  await expect(reminders).toContainText("請先核對下列操作限制與適用例外；此分數僅整理輸入條件");
  await expect(page.locator("#riskResult")).not.toContainText("風險較低");
  const order = await page.locator("#riskResult").evaluate((result) => ({
    official: Array.from(result.children).findIndex((node) => node.classList.contains("official-context")),
    reminder: Array.from(result.children).findIndex((node) => node.classList.contains("operation-reminders")),
    score: Array.from(result.children).findIndex(
      (node) => node.matches("h3") && node.textContent === "輸入條件提示分數",
    ),
  }));
  expect(order.official).toBeLessThan(order.reminder);
  expect(order.reminder).toBeLessThan(order.score);
});
