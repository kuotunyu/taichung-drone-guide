// 原樣移植自 legacy app.js renderRuleCards()。
import { badgeClass, escapeHtml } from "../core/utils.ts";
import { ruleReferences, type RuleReference } from "../data/ruleReferences.ts";
import type { DroneRule } from "../types.ts";

function buildReference(reference: RuleReference | undefined): string {
  if (!reference) return '<p class="muted rule-reference">來源細節待核對</p>';
  const label = reference.kind === "guidance" ? "官方安全指引" : "官方依據（法規）";
  const scope = reference.applicability
    ? `<br>適用說明：${escapeHtml(reference.applicability)}<br>內容摘要：${escapeHtml(reference.summary ?? "")}`
    : "";
  return (
    '<p class="muted rule-reference">' +
    `<a href="${escapeHtml(reference.url)}" target="_blank" rel="noopener">${label}：${escapeHtml(reference.sourceTitle)}</a><br>` +
    `核對日期：${escapeHtml(reference.checkedAt)}<br>定位：${escapeHtml(reference.locator)}${scope}</p>`
  );
}

export function buildRuleCards(rules: DroneRule[], references: RuleReference[] = ruleReferences): string {
  const referencesByRuleId = new Map(references.map((reference) => [reference.ruleId, reference]));
  return rules
    .map(
      (rule) =>
        `<article class="card rule-card"><span class="${badgeClass(rule.riskLevel)}">${escapeHtml(rule.riskLevel)}</span>` +
        `<h3>${escapeHtml(rule.title)}</h3><p><strong>${escapeHtml(rule.category)}：</strong>${escapeHtml(rule.summary)}</p>` +
        `<p class="muted">${escapeHtml(rule.detail)}</p>${buildReference(referencesByRuleId.get(rule.id))}</article>`,
    )
    .join("");
}
