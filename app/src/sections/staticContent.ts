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

export function computeStaticContent(
  sources: SourceRef[],
  checklistItems: ChecklistItem[],
  officialZoneCount: number,
): StaticContentValues {
  return {
    sourceCount: sources.length,
    checklistCount: checklistItems.length,
    zoneCount: officialZoneCount,
    sourceListHtml: sources
      .map((source) => `<li><a href="${escapeHtml(source.url)}">${escapeHtml(source.name)}</a></li>`)
      .join(""),
  };
}
