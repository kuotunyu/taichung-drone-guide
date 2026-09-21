// 知識測驗:選項位置打散 → 以原始 value 作答 → 評分 → 重新測驗歸零。
import { expect, test } from "@playwright/test";
import { quizQuestions } from "../src/data/content.ts";

// 計畫 20(2026-09-08)起測驗是獨立的一頁 /quiz,不再是首頁裡預設收合的區塊,
// 所以不需要 installMapMocks(這一頁沒有地圖),也不需要先展開收合列。

const QUIZ_IDS = Array.from({ length: 10 }, (_, i) => `quiz-${String(i + 1).padStart(3, "0")}`);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let calls = 0;
    Object.defineProperty(window, "__quizRandomCalls", { get: () => calls });
    Math.random = () => {
      calls += 1;
      return 0;
    };
  });
});

test("1280 寬度時題目置中，重新測驗留在標題操作區", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/quiz");

  const main = (await page.locator("#quiz").boundingBox())!;
  const form = (await page.locator("#quizForm").boundingBox())!;
  const heading = (await page.locator("#quiz .section-heading").boundingBox())!;
  const reset = (await page.locator("#resetQuiz").boundingBox())!;

  expect(Math.abs(form.x + form.width / 2 - (main.x + main.width / 2)), "題目主體水平置中").toBeLessThan(12);
  expect(form.width, "單欄題目維持可讀行長").toBeGreaterThanOrEqual(680);
  expect(form.width, "單欄題目不應撐滿整個內容區").toBeLessThanOrEqual(900);
  expect(reset.y, "重新測驗位於標題附近").toBeLessThan(form.y);
  expect(reset.x, "重新測驗跟隨標題內容起點").toBeGreaterThanOrEqual(heading.x);
  expect(reset.width, "重新測驗不占整個舊左欄").toBeLessThan(180);
});

test("作答評分:滿分、扣分解析、重新測驗", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/quiz");
  await expect(page.locator("#quizResult")).toContainText("尚未作答");

  const firstQuestionValues = await page
    .locator(`#quizForm input[name="${QUIZ_IDS[0]}"]`)
    .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
  expect(firstQuestionValues).toEqual(["1", "2", "0"]);
  await page.screenshot({
    path: testInfo.outputPath("new-order-1440x900.png"),
  });

  const callsAfterEntry = await page.evaluate(
    () => (window as unknown as { __quizRandomCalls: number }).__quizRandomCalls,
  );
  for (const question of quizQuestions) {
    await page
      .locator(`#quizForm input[name="${question.id}"][value="${question.answerIndex}"]`)
      .check();
  }
  await page.locator('#quizForm button[type="submit"]').click();

  await expect(page.locator("#quizResult h3")).toHaveText(/分數：\d+ \/ 10（\d+%）/);
  await expect(page.locator("#quizResult h3")).toHaveText("分數：10 / 10（100%）");
  await expect(page.locator("#quizResult")).toContainText("全部答對");
  expect(
    await page.evaluate(() => (window as unknown as { __quizRandomCalls: number }).__quizRandomCalls),
    "送出與顯示結果不應重新洗牌",
  ).toBe(callsAfterEntry);

  // 改錯一題 → 9/10 + 一筆錯題解析
  await page.locator('#quizForm input[name="quiz-001"][value="1"]').check();
  await page.locator('#quizForm button[type="submit"]').click();
  await expect(page.locator("#quizResult h3")).toHaveText("分數：9 / 10（90%）");
  await expect(page.locator("#quizResult ul.reason-list li")).toHaveCount(1);
  await expect(page.locator("#quizResult ul.reason-list li")).toBeVisible();
  await expect(page.locator("#quizResult"), "聚焦結果本身已會讓讀屏讀取，不再重複使用 live region").not.toHaveAttribute(
    "aria-live",
  );
  await expect(page.locator("#quizResult")).toBeFocused();
  await expect(page.locator("#quizResult")).toBeInViewport();
  await page.screenshot({
    path: testInfo.outputPath("result-1440x900.png"),
  });

  await page.locator("#resetQuiz").click();
  await expect(page.locator("#quizResult")).toContainText("尚未作答");
  expect(await page.locator("#quizForm input:checked").count()).toBe(0);
  await expect(page.locator(`#quizForm input[name="${QUIZ_IDS[0]}"]`).first()).toBeFocused();
  await expect(page.locator("#quizForm .quiz-question").first()).toBeInViewport();
  expect(
    await page.evaluate(() => (window as unknown as { __quizRandomCalls: number }).__quizRandomCalls),
    "重新測驗應生成一次新順序",
  ).toBe(callsAfterEntry * 2);
});
