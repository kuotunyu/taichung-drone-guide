// 原樣移植自 legacy app.js renderQuiz()/submitQuiz()。
// submitQuiz 的答案讀取(querySelector radio group)拆成 DOM 層(main.ts),
// 評分邏輯抽成純函式 gradeQuiz,可脫離 DOM 測試。
import { escapeHtml } from "../core/utils.ts";
import type { QuizQuestion } from "../types.ts";

export function buildQuizForm(questions: QuizQuestion[]): string {
  const questionsHtml = questions
    .map((question, index) => {
      const optionsHtml = question.options
        .map(
          (option, optionIndex) =>
            `<label><input type="radio" name="${escapeHtml(question.id)}" value="${optionIndex}"><span>${escapeHtml(option)}</span></label>`,
        )
        .join("");
      return `<div class="quiz-question"><h3>${index + 1}. ${escapeHtml(question.question)}</h3><div class="quiz-options">${optionsHtml}</div></div>`;
    })
    .join("");
  return `${questionsHtml}<button class="primary-action" type="submit">提交測驗</button>`;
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
