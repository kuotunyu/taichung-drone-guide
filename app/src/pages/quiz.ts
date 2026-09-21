// 安全知識測驗(/quiz)的 entry。計畫 20 把這一塊從 main.ts 的單頁 bootstrap 拆出來,
// 邏輯原樣搬移,沒有改寫。<script type="module"> 預設是 defer,執行時 DOM 已解析完成,
// 所以不需要再等 DOMContentLoaded。
import { loadFooterSources, mountShell } from "../shell.ts";
import { byId, setHtml } from "../core/dom.ts";
import { quizQuestions } from "../data/content.ts";
import {
  QUIZ_EMPTY_RESULT_HTML,
  buildQuizForm,
  buildQuizMissingHtml,
  buildQuizResult,
  gradeQuiz,
  shuffledIndexes,
} from "../sections/quiz.ts";

mountShell();
loadFooterSources();

function renderQuiz(): void {
  const orders = Object.fromEntries(
    quizQuestions.map((question) => [question.id, shuffledIndexes(question.options.length)]),
  );
  setHtml("quizForm", buildQuizForm(quizQuestions, orders));
}

function submitQuiz(event: SubmitEvent): void {
  event.preventDefault();
  const answers: Record<string, number> = {};
  const missing: number[] = [];
  quizQuestions.forEach((question, index) => {
    const selected = document.querySelector<HTMLInputElement>(`input[name="${question.id}"]:checked`);
    if (selected) answers[question.id] = Number(selected.value);
    else missing.push(index);
  });
  // 計畫 24 Task 3:有漏答就不評分(未作答算錯會讓分數看起來像答錯),
  // 把人帶到第一個漏答的題目——10 題捲三四個畫面,只說「還有 N 題」找不到是哪一題。
  if (missing.length > 0) {
    const firstIndex = missing[0]!;
    setHtml("quizResult", buildQuizMissingHtml(missing.length, firstIndex + 1));
    revealQuestion(quizQuestions[firstIndex]!.id);
    return;
  }
  setHtml("quizResult", buildQuizResult(gradeQuiz(quizQuestions, answers)));
  revealResult();
}

/** 捲到某一題並把焦點放在它的第一個選項。與風險檢查器的 revealRiskResult 同一套做法:
 *  先 scrollIntoView(CSS 的 scroll-margin-top 讓它停在頁首下方),再 focus 但不要再捲一次。 */
function revealQuestion(questionId: string): void {
  const input = document.querySelector<HTMLInputElement>(`#quizForm input[name="${questionId}"]`);
  const card = input?.closest<HTMLElement>(".quiz-question");
  card?.scrollIntoView({ block: "start" });
  input?.focus({ preventScroll: true });
}

/** 完整評分後把結果帶進視窗並聚焦，讓鍵盤與讀屏使用者直接接續讀取結果。 */
function revealResult(): void {
  const result = byId("quizResult");
  result.scrollIntoView({ block: "start", behavior: "auto" });
  result.focus({ preventScroll: true });
}

byId("quizForm").addEventListener("submit", submitQuiz);
byId("resetQuiz").addEventListener("click", () => {
  renderQuiz();
  setHtml("quizResult", QUIZ_EMPTY_RESULT_HTML);
  revealQuestion(quizQuestions[0]!.id);
});

renderQuiz();
