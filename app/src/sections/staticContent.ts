// 原樣移植自 legacy app.js renderStaticContent()。
// 2026-09-05:官方處數與來源清單改由呼叫端注入(來自 zones-manifest.json),
// 不再讀 metadata.officialSnapshot.officialZoneCount 那個寫死的 515。
import { escapeHtml } from "../core/utils.ts";
import type { ChecklistItem, SourceRef } from "../types.ts";

export interface StaticContentValues {
  sourceCount: number;
  checklistCount: number;
  zoneCount: number;
  sourceListHtml: string;
}

/**
 * 頁尾來源清單的 HTML。計畫 20 從 computeStaticContent 抽出:五個頁面的頁尾都要這一段,
 * 但只有首頁需要 computeStaticContent 的其餘欄位,子頁不該為了一份 <ul> 去湊
 * checklistItems 與官方處數兩個它們用不到的參數。
 */
export function buildSourceListHtml(sources: SourceRef[]): string {
  return sources
    .map((source) => `<li><a href="${escapeHtml(source.url)}">${escapeHtml(source.name)}</a></li>`)
    .join("");
}

export function computeStaticContent(
  sources: SourceRef[],
  checklistItems: ChecklistItem[],
  officialZoneCount: number,
): StaticContentValues {
  return {
    sourceCount: sources.length,
    checklistCount: checklistItems.length,
    zoneCount: officialZoneCount,
    sourceListHtml: buildSourceListHtml(sources),
  };
}
