// axe 掃描的共用入口:桌機 a11y.spec.ts 與計畫 23 的手機 a11y.mobile.spec.ts 用同一份規則與過濾
// (規則 19:同一份判準只有一份)。只擋 critical / serious;地圖 canvas(#map)排除——MapLibre 內部
// DOM 不是我們的。KNOWN_VIOLATIONS 是「決定暫不修」的清單,每一筆都要在 docs/ROADMAP.md「已知問題與待辦」有對應列。
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

export const KNOWN_VIOLATIONS: string[] = [];

export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] as const;

export interface AxeOptions {
  /** 預設 WCAG 2.1 AA;手機 spec 加 "wcag22aa"(target-size 等 2.2 規則) */
  tags?: readonly string[];
}

export async function seriousViolations(page: Page, options: AxeOptions = {}) {
  const results = await new AxeBuilder({ page })
    .withTags([...(options.tags ?? WCAG_TAGS)])
    .exclude("#map")
    .analyze();
  return results.violations
    .filter((v) => (v.impact === "critical" || v.impact === "serious") && !KNOWN_VIOLATIONS.includes(v.id))
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    }));
}
