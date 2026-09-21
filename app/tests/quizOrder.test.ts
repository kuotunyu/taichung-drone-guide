import { describe, expect, it } from "vitest";
import type { QuizQuestion } from "../src/types.ts";
import { buildQuizForm, gradeQuiz, shuffledIndexes } from "../src/sections/quiz.ts";

const questions: QuizQuestion[] = [
  {
    id: "quiz-order-test",
    question: "哪一個是正確選項?",
    options: ["正確答案", "干擾選項 A", "干擾選項 B", "干擾選項 C"],
    answerIndex: 0,
    explanation: "測試原始索引的評分。",
  },
];

describe("shuffledIndexes", () => {
  it("以可注入亂數產生每個原始索引各一次的 Fisher-Yates 順序", () => {
    expect(shuffledIndexes(4, () => 0)).toEqual([1, 2, 3, 0]);
    expect([...shuffledIndexes(4, () => 0)].sort()).toEqual([0, 1, 2, 3]);
  });

  it("長度 0 與 1 都是合法輸入", () => {
    expect(shuffledIndexes(0, () => 0)).toEqual([]);
    expect(shuffledIndexes(1, () => 0)).toEqual([0]);
  });

  it("不會修改題目的 options", () => {
    const originalOptions = [...questions[0]!.options];
    shuffledIndexes(questions[0]!.options.length, () => 0);
    expect(questions[0]!.options).toEqual(originalOptions);
  });
});

describe("buildQuizForm 選項順序", () => {
  it("依 orders 改變畫面位置，但 radio value 保留原始選項索引", () => {
    const html = buildQuizForm(questions, { "quiz-order-test": [1, 2, 3, 0] });
    expect(html.indexOf("干擾選項 A")).toBeLessThan(html.indexOf("正確答案"));
    expect(html).toContain('value="0"><span>正確答案</span>');
    expect(html).toContain('value="1"><span>干擾選項 A</span>');
  });

  it("重排後選原始正確 value 得分，選相同畫面位置的錯誤 value 不得分", () => {
    expect(gradeQuiz(questions, { "quiz-order-test": 0 }).score).toBe(1);
    expect(gradeQuiz(questions, { "quiz-order-test": 1 }).score).toBe(0);
  });
});
