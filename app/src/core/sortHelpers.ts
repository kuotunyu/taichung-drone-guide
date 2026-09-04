// 風險等級排序輔助,原樣移植自 legacy app.js(riskRank/valueDesc/riskEntrySort)。
// 供 zoneAnalysis / chartsSection / insights 共用。
import type { ChartEntry } from "./utils.ts";

export const riskRank: Record<string, number> = { 低: 1, 中: 2, 高: 3, 極高: 4 };

export function valueDesc(a: ChartEntry, b: ChartEntry): number {
  return (Number(b.value) || 0) - (Number(a.value) || 0) || String(a.label).localeCompare(String(b.label), "zh-Hant");
}

export function riskEntrySort(a: ChartEntry, b: ChartEntry): number {
  return (riskRank[a.label] || 0) - (riskRank[b.label] || 0);
}
