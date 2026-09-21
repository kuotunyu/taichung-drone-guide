// 原樣移植自 legacy app.js renderChecklist()/renderChecklistSummary()/exportChecklist()。
import { escapeHtml, groupBy } from "../core/utils.ts";
import type { CsvColumn } from "../core/utils.ts";
import type { ChecklistItem } from "../types.ts";
import type { ChecklistSessionMeta } from "../core/checklistSession.ts";
import { CHECKLIST_PHASE_LABELS, getChecklistPhase } from "../core/checklistPhase.ts";

export function buildChecklistGroups(items: ChecklistItem[], checkedIds: Set<string>): string {
  const groups = groupBy(items, "category");
  return Object.keys(groups)
    .map((category) => {
      const groupItems = groups[category] ?? [];
      const requiredCount = groupItems.filter((item) => item.required).length;
      const itemsHtml = groupItems
        .map((item) => {
          const checked = checkedIds.has(item.id) ? " checked" : "";
          return (
            `<label class="checklist-item"><input type="checkbox" data-check-id="${escapeHtml(item.id)}"${checked}>` +
            `<span>${escapeHtml(item.item)}${item.required ? ' <span class="badge medium">必要</span>' : ""}` +
            `<small>${escapeHtml(item.riskIfMissing)}</small></span></label>`
          );
        })
        .join("");
      return (
        `<article class="card checklist-group"><h3>${escapeHtml(category)}<span class="meta-pill">必要 ${requiredCount}</span></h3>` +
        `<div class="checklist-items">${itemsHtml}</div></article>`
      );
    })
    .join("");
}

export interface ChecklistSummary {
  percent: number;
  percentText: string;
  warningText: string;
}

export function computeChecklistSummary(
  items: ChecklistItem[],
  checkedIds: Set<string>,
): ChecklistSummary {
  const checkedCount = items.filter((item) => checkedIds.has(item.id)).length;
  const percent = items.length ? Math.round((checkedCount / items.length) * 100) : 0;
  const missingRequired = items.filter((item) => item.required && !checkedIds.has(item.id));
  return {
    percent,
    percentText: `${percent}% 完成`,
    warningText: missingRequired.length
      ? `尚有 ${missingRequired.length} 個必要項目未完成。`
      : "必要項目已完成，仍請依官方資料進行最後確認。",
  };
}

export const CHECKLIST_EXPORT_COLUMNS: CsvColumn[] = [
  { key: "phase", label: "飛行階段" },
  { key: "category", label: "分類" },
  { key: "item", label: "項目" },
  { key: "required", label: "必要" },
  { key: "checked", label: "狀態" },
  { key: "riskIfMissing", label: "未完成風險" },
  { key: "startedAt", label: "開始時間" },
  { key: "updatedAt", label: "更新時間" },
];

export function buildChecklistExportRows(
  items: ChecklistItem[],
  checkedIds: Set<string>,
  meta: ChecklistSessionMeta | null = null,
): Record<string, string>[] {
  return items.map((item) => ({
    phase: CHECKLIST_PHASE_LABELS[getChecklistPhase(item)],
    category: item.category,
    item: item.item,
    required: item.required ? "是" : "否",
    checked: checkedIds.has(item.id) ? "已完成" : "未完成",
    riskIfMissing: item.riskIfMissing,
    startedAt: meta ? new Date(meta.startedAt).toLocaleString("zh-TW") : "未記錄",
    updatedAt: meta ? new Date(meta.updatedAt).toLocaleString("zh-TW") : "未記錄",
  }));
}
