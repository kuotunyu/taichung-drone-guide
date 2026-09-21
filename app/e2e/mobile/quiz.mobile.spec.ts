// 計畫 24 Task 3:/quiz 的手機版。
// 改前(正式站 index-CLaalEml.js,390×844,2026-09-12):「重新測驗」101×40;送出時未作答的題目
// 一律算錯,分數看起來像「答錯了」其實是「還沒答」,而且 10 題捲三四個畫面,不知道漏了哪一題。
import { expect, test } from "@playwright/test";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

const QUIZ_IDS = Array.from({ length: 10 }, (_, i) => `quiz-${String(i + 1).padStart(3, "0")}`);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test("漏答就不評分:訊息說還有幾題、跳到第一個沒答的題目並聚焦", async ({ page }, testInfo) => {
  await page.goto("/quiz");
  await page.locator("#quizForm .quiz-question").first().waitFor();

  // 只答前兩題
  await page.locator(`#quizForm input[name="${QUIZ_IDS[0]}"][value="0"]`).check();
  await page.locator(`#quizForm input[name="${QUIZ_IDS[1]}"][value="0"]`).check();
  await page.locator('#quizForm button[type="submit"]').click();

  await expect(page.locator("#quizResult")).toContainText("還有 8 題沒有作答");
  await expect(page.locator("#quizResult")).toContainText("已跳到第 3 題");
  // 訊息本身有「…才會顯示分數」,所以比對的是分數那一行的格式,不是「分數」兩個字
  await expect(page.locator("#quizResult h3"), "沒答完不給分數").toHaveCount(0);
  await expect(page.locator("#quizResult")).not.toContainText(/分數：\d+ \/ 10/);
  await expect(page.locator(`#quizForm input[name="${QUIZ_IDS[0]}"][value="0"]`)).toBeChecked();
  await expect(page.locator(`#quizForm input[name="${QUIZ_IDS[1]}"][value="0"]`)).toBeChecked();

  // 焦點落在第三題的第一個選項
  const focusedName = await page.evaluate(() => document.activeElement?.getAttribute("name"));
  expect(focusedName).toBe(QUIZ_IDS[2]);

  // 那一題要停在頁首下方,不能被 sticky 頁首蓋住
  const geometry = await page.evaluate(() => {
    const active = document.activeElement;
    const card = active instanceof Element ? active.closest(".quiz-question") : null;
    if (!card) return null;
    return {
      cardTop: Math.round(card.getBoundingClientRect().top),
      headerBottom: Math.round(document.querySelector(".site-header")!.getBoundingClientRect().bottom),
    };
  });
  expect(geometry, "焦點應該在某一題的選項裡").not.toBeNull();
  expect(geometry!.cardTop).toBeGreaterThanOrEqual(geometry!.headerBottom);

  await page.locator("#quizResult").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath("missing-390x844.png"),
  });
});

test("全部作答才給分數,分數格式不變", async ({ page }) => {
  await page.goto("/quiz");
  await page.locator("#quizForm .quiz-question").first().waitFor();
  for (const id of QUIZ_IDS) {
    await page.locator(`#quizForm input[name="${id}"][value="0"]`).check();
  }
  await page.locator('#quizForm button[type="submit"]').click();
  await expect(page.locator("#quizResult h3")).toHaveText(/分數：\d+ \/ 10（\d+%）/);
  await expect(page.locator("#quizResult")).not.toContainText("沒有作答");
  await expect(page.locator("#quizResult")).toBeFocused();
  await expect(page.locator("#quizResult")).toBeInViewport();
});

test("補答之後再送出就給分數(漏答訊息不會卡住流程)", async ({ page }) => {
  await page.goto("/quiz");
  await page.locator("#quizForm .quiz-question").first().waitFor();
  await page.locator(`#quizForm input[name="${QUIZ_IDS[0]}"][value="0"]`).check();
  await page.locator('#quizForm button[type="submit"]').click();
  await expect(page.locator("#quizResult")).toContainText("還有 9 題沒有作答");

  for (const id of QUIZ_IDS.slice(1)) {
    await page.locator(`#quizForm input[name="${id}"][value="0"]`).check();
  }
  await page.locator('#quizForm button[type="submit"]').click();
  await expect(page.locator("#quizResult h3")).toHaveText("分數：10 / 10（100%）");
});

test("控制項與選項的命中範圍:重新測驗、提交、每個選項都 ≥44,且無水平溢出", async ({ page }) => {
  await page.goto("/quiz");
  await page.locator("#quizForm .quiz-question").first().waitFor();

  for (const selector of ["#resetQuiz", '#quizForm button[type="submit"]']) {
    const box = (await page.locator(selector).boundingBox())!;
    expect(Math.round(box.height), selector + " 高").toBeGreaterThanOrEqual(44);
  }
  const options = await page.evaluate(() =>
    [...document.querySelectorAll(".quiz-options label")].map((el) => Math.round(el.getBoundingClientRect().height)),
  );
  expect(Math.min(...options), "最矮的選項").toBeGreaterThanOrEqual(44);

  const metrics = await measureHorizontalOverflow(page);
  expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);
});
