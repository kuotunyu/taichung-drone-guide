// 原樣移植自 legacy app.js renderStaticContent()。
import { escapeHtml } from "../core/utils.ts";
import type { AppMetadata, ChecklistItem } from "../types.ts";

export interface StaticContentValues {
  sourceCount: number;
  checklistCount: number;
  zoneCount: number;
  sourceListHtml: string;
}

export function computeStaticContent(
  metadata: AppMetadata,
  checklistItems: ChecklistItem[],
  demoZoneCount: number,
): StaticContentValues {
  return {
    sourceCount: metadata.sources.length,
    checklistCount: checklistItems.length,
    zoneCount: metadata.officialSnapshot.officialZoneCount || demoZoneCount,
    sourceListHtml: metadata.sources
      .map((source) => `<li><a href="${escapeHtml(source.url)}">${escapeHtml(source.name)}</a></li>`)
      .join(""),
  };
}
