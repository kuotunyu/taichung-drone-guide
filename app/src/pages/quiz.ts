// 安全知識測驗(/quiz)的 entry。計畫 20 把這一塊從 main.ts 的單頁 bootstrap 拆出來,
// 邏輯原樣搬移,沒有改寫。<script type="module"> 預設是 defer,執行時 DOM 已解析完成,
// 所以不需要再等 DOMContentLoaded。
import { loadFooterSources, mountShell } from "../shell.ts";
import { byId, setHtml } from "../core/dom.ts";
import { quizQuestions } from "../data/content.ts";
import { QUIZ_EMPTY_RESULT_HTML, buildQuizForm, buildQuizResult, gradeQuiz } from "../sections/quiz.ts";

mountShell();
loadFooterSources();

function renderQuiz(): void {
  setHtml("quizForm", buildQuizForm(quizQuestions));
}

function submitQuiz(event: SubmitEvent): void {
  event.preventDefault();
  const answers: Record<string, number> = {};
  quizQuestions.forEach((question) => {
    const selected = document.querySelector<HTMLInputElement>(`input[name="${question.id}"]:checked`);
    if (selected) answers[question.id] = Number(selected.value);
  });
  setHtml("quizResult", buildQuizResult(gradeQuiz(quizQuestions, answers)));
}

byId("quizForm").addEventListener("submit", submitQuiz);
byId("resetQuiz").addEventListener("click", () => {
  renderQuiz();
  setHtml("quizResult", QUIZ_EMPTY_RESULT_HTML);
});

renderQuiz();
