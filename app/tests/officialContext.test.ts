// 計畫 21(U02):官方限制與教學分數分開呈現。
//
// 改前:側欄標著「禁止飛航」的場域帶入風險檢查器後,結果只剩教學分數;取消一個 checkbox
// 就變成 0 分「低風險」(2026-09-09 實測 中157 高美重要濕地 25 → 0)。官方公告與教學分數
// 是性質不同的兩種資訊,分數不能蓋掉公告——所以官方限制是**並列**的一段,不進 calculateRisk。
import { describe, expect, it } from "vitest";
import { calculateRisk } from "../src/core/rules.ts";
import {
  buildInvalidRiskResult,
  buildOfficialContextHtml,
  buildRiskResult,
} from "../src/sections/riskChecker.ts";
import { heroOfficialState } from "../src/sections/kpis.ts";
import type { OfficialContext } from "../src/types.ts";

const GAOMEI: OfficialContext = {
  source: "zone",
  label: "中157 高美重要濕地",
  restriction: "禁止飛航",
  badgeClass: "badge danger",
  precision: "selected-zone",
  sourceUrl: "https://traffic.taichung.gov.tw/example",
  capturedAt: "2026-09-09T04:00:00.000Z",
};

/** 分數 0 的有效輸入:U02 的重點就是「0 分也不能遮蔽禁止資訊」。 */
const zeroRisk = calculateRisk({ district: "清水區", droneWeight: 249, altitude: 40 }, []);

describe("buildOfficialContextHtml", () => {
  it("沒有 context 就是空字串(既有輸出一個位元都不變)", () => {
    expect(buildOfficialContextHtml(null)).toBe("");
    expect(buildOfficialContextHtml(undefined)).toBe("");
  });

  it("有 context:場域名稱、徽章、來源連結與「不是起降座標比對」的說明都在", () => {
    const html = buildOfficialContextHtml(GAOMEI);
    expect(html).toContain("中157 高美重要濕地");
    expect(html).toContain('<span class="badge danger">禁止飛航</span>');
    expect(html).toContain(GAOMEI.sourceUrl);
    expect(html).toContain("不是實際起降座標的比對");
    expect(html).toContain("不代表官方限制已解除");
  });

  it("不出現准駁用語——連否定句也不行(ROADMAP 規則 2 的守門測試逐字比對)", () => {
    expect(buildOfficialContextHtml(GAOMEI)).not.toMatch(/可以飛|合法/);
  });

  it("逸出 HTML,場域名稱不會變成標記", () => {
    const html = buildOfficialContextHtml({ ...GAOMEI, label: '<img src=x onerror="alert(1)">' });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("buildRiskResult:第二個參數不傳時輸出不變", () => {
  it("不傳 / 傳 null / 傳 undefined 三者逐位元相同", () => {
    const base = buildRiskResult(zeroRisk);
    expect(buildRiskResult(zeroRisk, null)).toBe(base);
    expect(buildRiskResult(zeroRisk, undefined)).toBe(base);
    expect(base).not.toContain("official-context");
  });

  it("空狀態同理", () => {
    expect(buildRiskResult(null, null)).toBe(buildRiskResult(null));
  });
});

describe("buildRiskResult:有 context 時官方限制排在分數之前", () => {
  it("0 分也不能遮蔽禁止資訊(U02 的重現路徑)", () => {
    const html = buildRiskResult(zeroRisk, GAOMEI);
    expect(zeroRisk.score, "這一組輸入本來就是 0 分").toBe(0);
    expect(html).toContain("中157 高美重要濕地");
    expect(html).toContain("禁止飛航");
    // 使用者第一眼看到的必須是公告,不是分數環
    expect(html.indexOf("official-context")).toBeLessThan(html.indexOf("score-ring"));
    expect(html).toMatch(/^<section class="official-context"/);
  });

  it("還沒算分數時也顯示(帶入之後、送出之前)", () => {
    const html = buildRiskResult(null, GAOMEI);
    expect(html).toContain("中157 高美重要濕地");
    expect(html).toContain("尚未產生結果");
  });

  it("輸入無效時照樣顯示:公告是事實,與使用者填了什麼無關", () => {
    const html = buildInvalidRiskResult(GAOMEI);
    expect(html).toContain("中157 高美重要濕地");
    expect(html).toContain("請先修正上面標示的欄位");
    expect(html).not.toMatch(/可以飛|合法/);
    expect(buildInvalidRiskResult(null)).not.toContain("official-context");
  });
});

describe("heroOfficialState", () => {
  it("有 context 時說出限制類型,不再停在「待查詢」", () => {
    expect(heroOfficialState(null, GAOMEI)).toBe("已選場域:禁止飛航");
    expect(heroOfficialState(zeroRisk, GAOMEI)).toBe("已選場域:禁止飛航");
  });

  it("沒有 context 時與改前相同", () => {
    expect(heroOfficialState(null)).toBe("待查詢");
    expect(heroOfficialState(null, null)).toBe("待查詢");
  });
});
