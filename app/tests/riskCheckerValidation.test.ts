// 計畫 21(U03):風險表單的輸入驗證。
//
// 改前 readRiskInput() 與 core/rules.ts 都用 `Number(value) || 0` 讀值,兩欄清空提交會得到
// 0 分「低風險」(2026-09-09 實測)——把「未知」呈現成「最安全」。這兩支函式是 legacy
// 逐位元保真的,不能動;驗證因此放在呼叫它們之前,是一支自己的純函式。
import { describe, expect, it } from "vitest";
import {
  MAX_ALTITUDE_M,
  MAX_WEIGHT_G,
  validateRiskFormValues,
  type RiskFormValidation,
} from "../src/sections/riskChecker.ts";

const check = (weight: string, altitude: string): RiskFormValidation =>
  validateRiskFormValues({ weight, altitude });
const fields = (result: RiskFormValidation): string[] =>
  result.ok ? [] : result.errors.map((error) => error.field);

describe("validateRiskFormValues:有效輸入", () => {
  it("預設值 249 / 40 通過,並回傳解析後的數字", () => {
    expect(check("249", "40")).toEqual({ ok: true, weight: 249, altitude: 40 });
  });

  it("前後空白會被 Number 吃掉,不算錯誤", () => {
    expect(check(" 249 ", " 40 ")).toEqual({ ok: true, weight: 249, altitude: 40 });
  });

  it("科學記號是合法的數字輸入", () => {
    expect(check("1e3", "4e1")).toEqual({ ok: true, weight: 1000, altitude: 40 });
  });

  it("小數:規則是「大於 0」,不是「至少 1」", () => {
    expect(check("0.5", "0.5")).toEqual({ ok: true, weight: 0.5, altitude: 0.5 });
  });

  it("邊界值本身通過:25,000 g 與 5,000 m 都是上限「含」", () => {
    expect(check(String(MAX_WEIGHT_G), String(MAX_ALTITUDE_M)).ok).toBe(true);
  });
});

describe("validateRiskFormValues:無效輸入不得產生分數", () => {
  it("兩欄皆空白:兩個欄位都報錯(U03 的重現路徑)", () => {
    const result = check("", "");
    expect(result.ok).toBe(false);
    expect(fields(result)).toEqual(["weightInput", "altitudeInput"]);
  });

  it("只有一欄空白時只報那一欄", () => {
    expect(fields(check("", "40"))).toEqual(["weightInput"]);
    expect(fields(check("249", ""))).toEqual(["altitudeInput"]);
  });

  it("0 與負數都不是有效輸入(加了 novalidate 之後改由這裡擋負數)", () => {
    expect(fields(check("0", "0"))).toEqual(["weightInput", "altitudeInput"]);
    expect(fields(check("-1", "-40"))).toEqual(["weightInput", "altitudeInput"]);
  });

  it("非數字與非有限數", () => {
    expect(fields(check("abc", "40"))).toEqual(["weightInput"]);
    expect(fields(check("249", "Infinity"))).toEqual(["altitudeInput"]);
    expect(fields(check("NaN", "40"))).toEqual(["weightInput"]);
  });

  it("超過合理性上限:25,001 g 與 5,001 m", () => {
    expect(fields(check(String(MAX_WEIGHT_G + 1), "40"))).toEqual(["weightInput"]);
    expect(fields(check("249", String(MAX_ALTITUDE_M + 1)))).toEqual(["altitudeInput"]);
  });

  it("訊息說得出哪裡錯,而且不出現准駁用語(MAINTENANCE 規則 2)", () => {
    const result = check("", "99999");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]?.message).toContain("必須大於 0");
    expect(result.errors[1]?.message).toContain("單位");
    result.errors.forEach((error) => expect(error.message).not.toMatch(/可以飛|合法/));
  });
});

describe("合理性上限不是法定門檻", () => {
  it("上限遠高於 core/rules.ts 的計分門檻,超限任務仍填得進來", () => {
    // 250 / 2000 g 與 60 / 120 m 是 rules.ts 的計分門檻。把它們當成表單上限,
    // 使用者就無法輸入「需要申請的超限任務」——評估 U03 明確提醒過這件事。
    expect(MAX_WEIGHT_G).toBeGreaterThan(2000);
    expect(MAX_ALTITUDE_M).toBeGreaterThan(120);
    expect(check("15000", "400").ok).toBe(true);
  });
});
