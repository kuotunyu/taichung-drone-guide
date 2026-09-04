// 原樣移植自 legacy app.js renderKpis()。拆成純函式(可測)+ 薄 DOM wrapper。
import { escapeHtml } from "../core/utils.ts";
import type { RiskResult } from "../types.ts";
import type { ScenarioRow } from "./scenarios.ts";

export interface KpiCard {
  label: string;
  value: number;
}

export interface KpiInputs {
  rulesCount: number;
  officialZoneCount: number;
  /** 例如「2026.07 官方禁限區」。由 zones-manifest 的生效日推導,不寫死在標籤裡。 */
  officialZoneLabel: string;
  checklistCount: number;
  scenarios: ScenarioRow[];
  lastRisk: RiskResult | null;
}

export function computeKpiCards(inputs: KpiInputs): KpiCard[] {
  const highScenarios = inputs.scenarios.filter((s) => s.computedScore >= 50);
  const officialScenarios = inputs.scenarios.filter((s) => s.officialCheck);
  const riskScore = inputs.lastRisk ? inputs.lastRisk.score : 0;
  return [
    { label: "法規提醒數", value: inputs.rulesCount },
    { label: inputs.officialZoneLabel, value: inputs.officialZoneCount },
    { label: "飛行前檢查項目數", value: inputs.checklistCount },
    { label: "高風險情境數", value: highScenarios.length },
    { label: "需要官方查詢的情境數", value: officialScenarios.length },
    { label: "使用者目前風險分數", value: riskScore },
  ];
}

export function buildKpiCards(cards: KpiCard[]): string {
  return cards
    .map(
      (card) =>
        `<article class="card kpi-card"><span>${escapeHtml(card.label)}</span><strong>${escapeHtml(card.value)}</strong></article>`,
    )
    .join("");
}

export function heroRiskScore(lastRisk: RiskResult | null): number {
  return lastRisk ? lastRisk.score : 0;
}

export function heroOfficialState(lastRisk: RiskResult | null): string {
  return lastRisk && lastRisk.flags.officialCheck ? "建議查詢" : "待查詢";
}
