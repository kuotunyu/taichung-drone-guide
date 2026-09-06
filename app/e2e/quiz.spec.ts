// 知識測驗:作答 → 評分(滿分與扣分兩種路徑)→ 重新測驗歸零。
// 「全選第一個選項=滿分」依賴目前題庫 answerIndex 全為 0 的資料事實;若日後題庫調整,
// 主斷言(分數格式 regex)仍成立,精確分數斷言需同步更新。
import { expect, test } from "@playwright/test";
import { installMapMocks } from "./helpers/mocks.ts";

// 2026-09-06 起這一節預設收合(使用者選的「降級為可收合」),要先展開才點得到。
// 這是刻意的行為變更,不是為了讓測試過而放寬斷言。

const QUIZ_IDS = Array.from({ length: 10 }, (_, i) => `quiz-${String(i + 1).padStart(3, "0")}`);

test("作答評分:滿分、扣分解析、重新測驗", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await page.locator("#quiz > details.section-fold > summary").click();
  await expect(page.locator("#quizResult")).toContainText("尚未作答");

  for (const id of QUIZ_IDS) {
    await page.locator(`#quizForm input[name="${id}"][value="0"]`).check();
  }
  await page.locator('#quizForm button[type="submit"]').click();

  await expect(page.locator("#quizResult h3")).toHaveText(/分數：\d+ \/ 10（\d+%）/);
  await expect(page.locator("#quizResult h3")).toHaveText("分數：10 / 10（100%）");
  await expect(page.locator("#quizResult")).toContainText("全部答對");

  // 改錯一題 → 9/10 + 一筆錯題解析
  await page.locator('#quizForm input[name="quiz-001"][value="1"]').check();
  await page.locator('#quizForm button[type="submit"]').click();
  await expect(page.locator("#quizResult h3")).toHaveText("分數：9 / 10（90%）");
  await expect(page.locator("#quizResult ul.reason-list li")).toHaveCount(1);

  await page.locator("#resetQuiz").click();
  await expect(page.locator("#quizResult")).toContainText("尚未作答");
  expect(await page.locator("#quizForm input:checked").count()).toBe(0);
});
