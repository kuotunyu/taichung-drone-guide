// 計畫 22 Task 5(02 文件 A06 的一小部分):教學文案要與計分一致。
//
// 改前:/rules 的「400 呎約 120 公尺高度提醒」說超過 120 公尺「會被判定為高風險提醒」,
// 測驗第 3 題問「為什麼…會被本工具列為高風險」;但同一個人把高度填 121 公尺送出,得到的是
// 30 分「中風險」(2026-09-10 批次 0 實測)。不改計分(02 文件:不要為了讓文字對上而改分數),
// 改的是文案——修正表在 scripts/content-text-fixes.json,抽取腳本與這裡讀同一份。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import contentTextFixes from "../scripts/content-text-fixes.json";
import { calculateRisk } from "../src/core/rules.ts";
import { droneRules, quizQuestions } from "../src/data/content.ts";
import { buildQuizForm } from "../src/sections/quiz.ts";
import { buildRuleCards } from "../src/sections/ruleCards.ts";

const here = dirname(fileURLToPath(import.meta.url));
const legacyData = readFileSync(resolve(here, "../../legacy/js/data.js"), "utf8");
const COLLECTIONS = { droneRules, quizQuestions } as const;

function current(fix: (typeof contentTextFixes.fixes)[number]): string {
  const collection = COLLECTIONS[fix.collection as keyof typeof COLLECTIONS] as unknown as Record<string, string>[];
  const item = collection.find((entry) => entry.id === fix.id);
  expect(item, `${fix.collection} 找不到 ${fix.id}`).toBeDefined();
  return item![fix.field]!;
}

describe("修正表(scripts/content-text-fixes.json)", () => {
  it("每一筆:legacy 當時確實這樣寫、content.ts 已改成 after、舊字不再出現", () => {
    expect(contentTextFixes.fixes.length).toBeGreaterThan(0);
    for (const fix of contentTextFixes.fixes) {
      // 抽取腳本對不上 before 會中止,所以 before 必須逐字是 legacy 的原文
      expect(legacyData, `${fix.id}:legacy data.js 裡找不到 before`).toContain(JSON.stringify(fix.before));
      expect(current(fix), fix.id).toBe(fix.after);
    }
    const contentText = JSON.stringify({ droneRules, quizQuestions });
    for (const fix of contentTextFixes.fixes) expect(contentText).not.toContain(fix.before);
  });

  it("修正後的文字不含准駁用語(ROADMAP 規則 2)", () => {
    for (const fix of contentTextFixes.fixes) expect(fix.after, fix.id).not.toMatch(/可以飛|合法|安全通過/);
  });
});

describe("文案與計分一致:用 calculateRisk 實算的數字組出句子,再到文案裡找", () => {
  const detail = droneRules.find((rule) => rule.id === "rule-height-400ft")!.detail;
  const onlyAltitude = (altitude: number) => calculateRisk({ altitude, droneWeight: 249 }, []);

  it("只有高度超過 120 公尺:文案寫的分數與等級就是實算的(改前寫「高風險」,實算 30 分「中」)", () => {
    const risk = onlyAltitude(121);
    expect(detail).toContain(`只有高度這一項時是 ${risk.score} 分「${risk.level.label}」`);
    expect(detail).not.toContain("高風險");
  });

  it("兩個門檻各加幾分,與計分相同;而且不累加(121 公尺只有一條高度理由)", () => {
    const at61 = onlyAltitude(61);
    const at121 = onlyAltitude(121);
    expect(detail).toContain(`超過 60 公尺加 ${at61.score} 分`);
    expect(detail).toContain(`超過 120 公尺加 ${at121.score} 分（不累加）`);
    // 文案寫「不累加」——計分是 else if,121 公尺不會是 15 + 30
    expect(at121.reasons.filter((reason) => reason.reason.includes("公尺"))).toHaveLength(1);
    expect(onlyAltitude(60).score, "60 公尺整不算超過").toBe(0);
    expect(onlyAltitude(120).score, "120 公尺整不算超過 120").toBe(at61.score);
  });

  it("測驗第 3 題不再預設「列為高風險」", () => {
    const question = quizQuestions.find((q) => q.id === "quiz-003")!.question;
    expect(question).not.toContain("高風險");
    expect(question).toContain("120 公尺教學門檻");
  });
});

describe("畫面上的入口(規則 20):/rules 的卡片、/quiz 的表單都用新文字", () => {
  it("法規卡片", () => {
    const html = buildRuleCards(droneRules);
    expect(html).toContain("超過 120 公尺加 30 分");
    expect(html).not.toContain("會被判定為高風險");
  });

  it("測驗表單", () => {
    const html = buildQuizForm(quizQuestions);
    expect(html).toContain("為什麼飛行高度超過本站 120 公尺教學門檻，會增加風險提示？");
    expect(html).not.toContain("列為高風險");
  });
});
