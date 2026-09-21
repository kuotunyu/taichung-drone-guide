import { describe, expect, it } from "vitest";
import { droneRules } from "../src/data/content.ts";
import { ruleReferences, type RuleReference } from "../src/data/ruleReferences.ts";
import { buildRuleCards } from "../src/sections/ruleCards.ts";

describe("法規卡片來源 sidecar", () => {
  it("每筆來源對應現有且不重複的卡片，並使用可定位的官方 URL 與核對日", () => {
    const ruleIds = new Set(droneRules.map((rule) => rule.id));
    const referencedIds = ruleReferences.map((reference) => reference.ruleId);

    expect(new Set(referencedIds).size).toBe(referencedIds.length);
    expect(ruleReferences).toHaveLength(14);
    for (const reference of ruleReferences) {
      expect(ruleIds.has(reference.ruleId), reference.ruleId).toBe(true);
      expect(new URL(reference.url).hostname).toMatch(/^(www\.caa\.gov\.tw|www\.traffic\.taichung\.gov\.tw|motclaw\.motc\.gov\.tw)$/);
      expect(Number.isNaN(Date.parse(reference.checkedAt)), reference.ruleId).toBe(false);
      expect(reference.checkedAt).toBe("2026-09-21");
      expect(reference.sourceTitle.trim(), reference.ruleId).not.toBe("");
      expect(reference.locator.trim(), reference.ruleId).not.toBe("");
    }
  });

  it("14 張卡片都呈現真實來源狀態，只有完成核對者顯示連結與日期", () => {
    const html = buildRuleCards(droneRules);

    expect(html.match(/官方依據（法規）/g)).toHaveLength(11);
    expect(html.match(/>官方安全指引：/g)).toHaveLength(3);
    expect(html.match(/核對日期：2026-09-21/g)).toHaveLength(14);
    expect(html).not.toContain("來源細節待核對");
    expect(html).toContain("適用說明");
    expect(html).toContain('target="_blank" rel="noopener"');
    expect(html).not.toContain("rule-privacy</a>");
  });

  it("來源標題、定位資訊與 URL 都經 HTML escape", () => {
    const unsafe: RuleReference = {
      ruleId: "rule-registration-250",
      url: 'https://www.caa.gov.tw/Article.aspx?a=3820&lang=1&x=" onclick="alert(1)',
      sourceTitle: '<img src=x onerror="alert(2)">',
      checkedAt: "2026-09-21",
      locator: '<script>alert("locator")</script>',
    };

    const html = buildRuleCards([droneRules[0]!], [unsafe]);
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(2)&quot;&gt;");
    expect(html).toContain("&lt;script&gt;alert(&quot;locator&quot;)&lt;/script&gt;");
    expect(html).toContain("&amp;x=&quot; onclick=&quot;alert(1)");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain('onclick="alert(1)"');
  });
});
