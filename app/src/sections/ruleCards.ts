// 原樣移植自 legacy app.js renderRuleCards()。
import { badgeClass, escapeHtml } from "../core/utils.ts";
import type { DroneRule } from "../types.ts";

export function buildRuleCards(rules: DroneRule[]): string {
  return rules
    .map(
      (rule) =>
        `<article class="card rule-card"><span class="${badgeClass(rule.riskLevel)}">${escapeHtml(rule.riskLevel)}</span>` +
        `<h3>${escapeHtml(rule.title)}</h3><p><strong>${escapeHtml(rule.category)}：</strong>${escapeHtml(rule.summary)}</p>` +
        `<p class="muted">${escapeHtml(rule.detail)}</p></article>`,
    )
    .join("");
}
