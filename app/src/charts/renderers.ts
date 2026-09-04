// 自 legacy js/charts.js 原樣移植的原生 SVG/CSS 圖表(零圖表庫依賴,作品集賣點保留)。
// 結構調整(同 buildCsv 模式):每支圖表拆成「純字串產生器 buildXxx(可測)」+
// 「renderXxx DOM wrapper(byId + innerHTML)」;字串輸出以 legacy fixture 逐位鎖定。

import { setHtml } from "../core/dom.ts";
import { clamp, escapeHtml } from "../core/utils.ts";
import type { ChartEntry } from "../core/utils.ts";
import type { DroneType } from "../types.ts";

const palette = [
  "#22c55e",
  "#0ea5e9",
  "#f59e0b",
  "#ef4444",
  "#14b8a6",
  "#64748b",
  "#a855f7",
  "#f97316",
] as const;

const EMPTY_HTML = '<p class="empty">尚無資料</p>';

export interface BarChartOptions {
  limit?: number;
}

export interface DonutChartOptions {
  label?: string;
}

export function buildBarChart(entries: ChartEntry[] | undefined, options?: BarChartOptions): string {
  const data = (entries || []).slice(0, (options && options.limit) || 12);
  if (!data.length) return EMPTY_HTML;
  const max = Math.max(...data.map((item) => Number(item.value) || 0));
  const rows = data
    .map((item, index) => {
      const value = Number(item.value) || 0;
      const width = max ? Math.max(5, Math.round((value / max) * 100)) : 0;
      return (
        '<div class="bar-row">' +
        `<span class="bar-label" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>` +
        `<div class="bar-track"><span class="bar-fill" style="width:${width}%;background:${palette[index % palette.length]}"></span></div>` +
        `<strong class="bar-value">${escapeHtml(item.value)}</strong>` +
        "</div>"
      );
    })
    .join("");
  return `<div class="bar-chart">${rows}</div>`;
}

export function buildDonutChart(
  entries: ChartEntry[] | undefined,
  options?: DonutChartOptions,
): string {
  const data = entries || [];
  const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  if (!total) return EMPTY_HTML;
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const circles = data
    .map((item, index) => {
      const value = Number(item.value) || 0;
      const length = (value / total) * circumference;
      const circle =
        `<circle r="${radius}" cx="60" cy="60" fill="transparent" stroke="${palette[index % palette.length]}"` +
        ` stroke-width="18" stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}" />`;
      offset += length;
      return circle;
    })
    .join("");
  const legend = data
    .map(
      (item, index) =>
        `<span><i style="background:${palette[index % palette.length]}"></i>${escapeHtml(item.label)} ${escapeHtml(item.value)}</span>`,
    )
    .join("");
  return (
    `<div class="donut-wrap"><svg viewBox="0 0 120 120" role="img" aria-label="${escapeHtml((options && options.label) || "donut chart")}">` +
    `<circle r="${radius}" cx="60" cy="60" fill="transparent" stroke="var(--chart-track)" stroke-width="18" />` +
    circles +
    `<text x="60" y="57" text-anchor="middle" class="donut-total">${total}</text>` +
    `<text x="60" y="74" text-anchor="middle" class="donut-caption">筆</text></svg>` +
    `<div class="chart-legend">${legend}</div></div>`
  );
}

export function buildGauge(percent: unknown, label?: string): string {
  const safePercent = clamp(percent, 0, 100);
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const dash = (safePercent / 100) * circumference;
  return (
    `<div class="gauge-wrap"><svg viewBox="0 0 128 128" role="img" aria-label="${escapeHtml(label || "完成率")}">` +
    `<circle cx="64" cy="64" r="${radius}" fill="transparent" stroke="var(--chart-track)" stroke-width="14" />` +
    `<circle cx="64" cy="64" r="${radius}" fill="transparent" stroke="var(--accent)" stroke-width="14" stroke-linecap="round"` +
    ` transform="rotate(-90 64 64)" stroke-dasharray="${dash} ${circumference - dash}" />` +
    `<text x="64" y="62" text-anchor="middle" class="gauge-value">${safePercent}%</text>` +
    `<text x="64" y="80" text-anchor="middle" class="gauge-label">${escapeHtml(label || "完成率")}</text></svg></div>`
  );
}

export function buildDistribution(entries: ChartEntry[] | undefined): string {
  const data = entries || [];
  const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  if (!total) return EMPTY_HTML;
  const segments = data
    .map((item, index) => {
      const value = Number(item.value) || 0;
      const width = Math.max(4, (value / total) * 100);
      return `<span style="width:${width}%;background:${palette[index % palette.length]}" title="${escapeHtml(item.label + " " + value)}"></span>`;
    })
    .join("");
  const legend = data
    .map(
      (item, index) =>
        `<span><i style="background:${palette[index % palette.length]}"></i>${escapeHtml(item.label)} ${escapeHtml(item.value)}</span>`,
    )
    .join("");
  return `<div class="stacked-bar">${segments}</div><div class="chart-legend">${legend}</div>`;
}

export function buildWeightChart(types: DroneType[] | undefined): string {
  const rows = (types || [])
    .filter((type) => type.id !== "type-organization")
    .map((type, index) => {
      const max = type.maxWeight == null ? 16000 : type.maxWeight;
      const width = Math.min(100, Math.max(10, (max / 16000) * 100));
      const range =
        type.maxWeight == null
          ? `${type.minWeight}g 以上`
          : `${type.minWeight}g - ${type.maxWeight}g`;
      return (
        `<div class="weight-row"><div><strong>${escapeHtml(type.name)}</strong><span>${escapeHtml(range)}</span></div>` +
        `<div class="weight-track"><span style="width:${width}%;background:${palette[index % palette.length]}"></span></div></div>`
      );
    })
    .join("");
  return `<div class="weight-chart">${rows}</div>`;
}

// ---- DOM wrappers(與 legacy 對外介面一致;A4 起由各 section 呼叫)----

export function renderBarChart(
  targetId: string,
  entries: ChartEntry[] | undefined,
  options?: BarChartOptions,
): void {
  setHtml(targetId, buildBarChart(entries, options));
}

export function renderDonutChart(
  targetId: string,
  entries: ChartEntry[] | undefined,
  options?: DonutChartOptions,
): void {
  setHtml(targetId, buildDonutChart(entries, options));
}

export function renderGauge(targetId: string, percent: unknown, label?: string): void {
  setHtml(targetId, buildGauge(percent, label));
}

export function renderDistribution(targetId: string, entries: ChartEntry[] | undefined): void {
  setHtml(targetId, buildDistribution(entries));
}

export function renderWeightChart(targetId: string, types: DroneType[] | undefined): void {
  setHtml(targetId, buildWeightChart(types));
}
