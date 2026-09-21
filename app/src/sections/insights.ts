// 原樣移植自 legacy app.js renderInsights()/topEntry()。
import { countBy, escapeHtml, toEntries, type ChartEntry } from "../core/utils.ts";
import { riskRank, valueDesc } from "../core/sortHelpers.ts";
import type { ChecklistItem, DemoZone, DroneRule, RiskResult } from "../types.ts";
import type { ScenarioRow } from "./scenarios.ts";
import { itemsForPhase } from "../core/checklistPhase.ts";

function topEntry(entries: ChartEntry[]): ChartEntry {
  return entries.slice().sort(valueDesc)[0] ?? { label: "", value: 0 };
}

export interface InsightInputs {
  zones: DemoZone[];
  scenarios: ScenarioRow[];
  checklistItems: ChecklistItem[];
  checkedIds: Set<string>;
  droneRules: DroneRule[];
  /** 來自 zones-manifest.json 的官方版次事實,不再從寫死的 content.ts 讀 */
  officialData: { monthLabel: string; zoneCount: number };
  lastRisk: RiskResult | null;
  /** 計畫 22(A08):表單改過還沒重算——那個分數不是「目前輸入條件」的分數。不傳時與 legacy 相同。 */
  riskStale?: boolean;
}

export function computeInsights(inputs: InsightInputs): string[] {
  const missingRequired = itemsForPhase(inputs.checklistItems, "preflight").filter(
    (item) => item.required && !inputs.checkedIds.has(item.id),
  );
  const topZoneType = topEntry(
    toEntries(countBy(inputs.zones.filter((zone) => (riskRank[zone.riskLevel] || 0) >= 3), "zoneType")),
  );
  const topDistrict = topEntry(toEntries(countBy(inputs.zones, "district")));
  const highPurpose = topEntry(
    toEntries(countBy(inputs.scenarios.filter((s) => s.computedScore >= 50), "purpose")),
  );
  const topRuleCategory = topEntry(toEntries(countBy(inputs.droneRules, "category")));
  const officialRatio = inputs.zones.length
    ? Math.round(
        (inputs.zones.filter((zone) => zone.needOfficialCheck).length / inputs.zones.length) * 100,
      )
    : 0;
  const currentRisk = !inputs.lastRisk
    ? "尚未輸入自訂任務，KPI 使用 demo 情境作為基準。"
    : inputs.riskStale
      ? "任務條件已變更，分數待重新計算。"
      : `目前輸入條件分數為 ${inputs.lastRisk.score}，等級為「${inputs.lastRisk.level.label}」。`;

  return [
    `${inputs.officialData.monthLabel}生效的臺中市公告版本列示禁限區共 ${inputs.officialData.zoneCount} 處，本工具已將其全數上圖。`,
    `高風險 demo 場域最多的類型是「${topZoneType.label || "無"}」，共 ${topZoneType.value || 0} 筆。`,
    `demo 場域數量最多的行政區是「${topDistrict.label || "無"}」，共 ${topDistrict.value || 0} 筆。`,
    `高風險情境最常出現在「${highPurpose.label || "無"}」用途。`,
    `目前 checklist 還有 ${missingRequired.length} 個起飛前必要項目未完成。`,
    `法規提醒最常出現的分類是「${topRuleCategory.label || "無"}」。`,
    `demo 場域中有 ${officialRatio}% 被標記為需要官方查詢。`,
    currentRisk,
  ];
}

export function buildInsightCards(insights: string[]): string {
  return insights
    .map(
      (insight, index) =>
        `<article class="card insight-card"><span class="meta-pill">Insight ${index + 1}</span><p>${escapeHtml(insight)}</p></article>`,
    )
    .join("");
}
