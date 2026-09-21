// 原樣移植自 legacy app.js renderQuiz()/submitQuiz()。
// submitQuiz 的答案讀取(querySelector radio group)拆成 DOM 層(main.ts),
// 評分邏輯抽成純函式 gradeQuiz,可脫離 DOM 測試。
import { escapeHtml } from "../core/utils.ts";
import type { QuizQuestion } from "../types.ts";

export function shuffledIndexes(length: number, rng = Math.random): number[] {
  const indexes = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indexes[i], indexes[j]] = [indexes[j]!, indexes[i]!];
  }
  return indexes;
}

export function buildQuizForm(
  questions: QuizQuestion[],
  orders?: Record<string, number[]>,
): string {
  const questionsHtml = questions
    .map((question, index) => {
      const optionIndexes = orders?.[question.id] ?? question.options.map((_, optionIndex) => optionIndex);
      const optionsHtml = optionIndexes
        .map(
          (optionIndex) =>
            `<label><input type="radio" name="${escapeHtml(question.id)}" value="${optionIndex}"><span>${escapeHtml(question.options[optionIndex] ?? "")}</span></label>`,
        )
        .join("");
      return `<div class="quiz-question"><h3>${index + 1}. ${escapeHtml(question.question)}</h3><div class="quiz-options">${optionsHtml}</div></div>`;
    })
    .join("");
  return `${questionsHtml}<button class="primary-action" type="submit">提交測驗</button>`;
}

/**
 * 計畫 24 Task 3:還有題目沒作答時的訊息。改前送出會直接評分,未作答一律算錯——
 * 分數看起來像「答錯了」,其實是「還沒答」,而且 10 題捲三四個畫面,使用者不知道漏了哪一題。
 * 現在先擋下來、把人帶到第一個漏答的題目。文字放這裡與結果卡同一個模組(規則 19)。
 */
export function buildQuizMissingHtml(missingCount: number, firstMissingNumber: number): string {
  return (
    `<p class="notice">還有 <strong>${missingCount}</strong> 題沒有作答,` +
    `已跳到第 ${firstMissingNumber} 題。全部作答後再提交才會顯示分數。</p>`
  );
}

export interface QuizWrongAnswer {
  question: string;
  answer: string;
  explanation: string;
}

export interface QuizResult {
  score: number;
  total: number;
  percent: number;
  wrong: QuizWrongAnswer[];
}

/** answers:題目 id → 使用者選擇的選項 index(未作答不應出現在此 map,或給 -1)。 */
export function gradeQuiz(questions: QuizQuestion[], answers: Record<string, number>): QuizResult {
  const wrong: QuizWrongAnswer[] = [];
  let score = 0;
  questions.forEach((question) => {
    const selectedIndex = answers[question.id] ?? -1;
    if (selectedIndex === question.answerIndex) {
      score += 1;
    } else {
      wrong.push({
        question: question.question,
        answer: question.options[question.answerIndex] ?? "",
        explanation: question.explanation,
      });
    }
  });
  const percent = questions.length ? Math.round((score / questions.length) * 100) : 0;
  return { score, total: questions.length, percent, wrong };
}

export const QUIZ_EMPTY_RESULT_HTML = '<p class="muted">尚未作答。</p>';

export function buildQuizResult(result: QuizResult): string {
  const header = `<h3>分數：${result.score} / ${result.total}（${result.percent}%）</h3>`;
  if (!result.wrong.length) {
    return `${header}<p>全部答對。仍請記得正式飛行前查詢官方圖資與公告。</p>`;
  }
  const list = result.wrong
    .map(
      (item) =>
        `<li><strong>${escapeHtml(item.question)}</strong><br>正確答案：${escapeHtml(item.answer)}<br>${escapeHtml(item.explanation)}</li>`,
    )
    .join("");
  return `${header}<ul class="reason-list">${list}</ul>`;
}
