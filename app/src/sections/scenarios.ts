// 原樣移植自 legacy app.js getScenarioRows()/renderScenarios()。
// getScenarioRows 原本讀全域 DATA.flightScenarios,改為參數注入(與 rules.ts 同一原則)。
import { badgeClass, boolText, escapeHtml } from "../core/utils.ts";
import { evaluateScenario } from "../core/rules.ts";
import type { DemoZone, FlightScenario } from "../types.ts";

export interface ScenarioRow extends FlightScenario {
  computedScore: number;
  computedLevel: string;
  officialCheck: boolean;
  reasons: { points: number; reason: string }[];
}

export function getScenarioRows(scenarios: FlightScenario[], zones: DemoZone[]): ScenarioRow[] {
  return scenarios.map((scenario) => {
    const evaluated = evaluateScenario(scenario, zones);
    return {
      ...scenario,
      computedScore: evaluated.score,
      computedLevel: evaluated.level.label,
      officialCheck: evaluated.flags.officialCheck,
      reasons: evaluated.reasons,
    };
  });
}

export type ScenarioSort = "score-desc" | "score-asc" | "district-asc";

export function sortScenarioRows(rows: ScenarioRow[], sort: ScenarioSort): ScenarioRow[] {
  const sorted = rows.slice();
  if (sort === "score-asc") {
    sorted.sort((a, b) => a.computedScore - b.computedScore);
  } else if (sort === "district-asc") {
    sorted.sort((a, b) => a.district.localeCompare(b.district, "zh-Hant"));
  } else {
    sorted.sort((a, b) => b.computedScore - a.computedScore);
  }
  return sorted;
}

function metaPill(label: string, value: unknown): string {
  return `<span class="meta-pill">${escapeHtml(label)} ${escapeHtml(value)}</span>`;
}

export function buildScenarioCards(rows: ScenarioRow[]): string {
  return rows
    .map(
      (scenario) =>
        `<article class="card scenario-card"><span class="${badgeClass(scenario.computedLevel)}">${escapeHtml(scenario.computedLevel)}風險</span>` +
        `<h3>${escapeHtml(scenario.title)}</h3><p class="muted">${escapeHtml(scenario.suggestion)}</p>` +
        '<div class="scenario-meta">' +
        metaPill("行政區", scenario.district) +
        metaPill("目的", scenario.purpose) +
        metaPill("高度", `${scenario.altitude}m`) +
        metaPill("重量", `${scenario.droneWeight}g`) +
        metaPill("夜間", boolText(scenario.isNight)) +
        metaPill("人群", boolText(scenario.nearCrowd)) +
        metaPill("道路", boolText(scenario.nearRoad)) +
        `</div><strong class="meta-pill">分數 ${scenario.computedScore}</strong>` +
        '<details><summary>查看風險原因</summary><ul class="reason-list">' +
        scenario.reasons.map((reason) => `<li>+${reason.points} ${escapeHtml(reason.reason)}</li>`).join("") +
        "</ul></details></article>",
    )
    .join("");
}
