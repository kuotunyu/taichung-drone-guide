// charts 移植保真測試:純字串產生器輸出必須與 legacy fixture 逐位一致。
// fixture 由 generate-legacy-chart-fixtures.mjs 以 document shim 執行舊版 js/charts.js 捕捉。
import { describe, expect, it } from "vitest";
import {
  buildBarChart,
  buildDistribution,
  buildDonutChart,
  buildGauge,
  buildWeightChart,
} from "../src/charts/renderers.ts";
import type { ChartEntry } from "../src/core/utils.ts";
import type { DroneType } from "../src/types.ts";
import fixtureJson from "./fixtures/legacy-charts.fixture.json";

interface ChartCase {
  label: string;
  args: unknown[];
  html: string;
}

const cases = (fixtureJson as unknown as { cases: Record<string, ChartCase[]> }).cases;

describe("charts 與 legacy 逐位一致", () => {
  for (const item of cases["bar"] ?? []) {
    it(`buildBarChart:${item.label}`, () => {
      const [entries, options] = item.args as [ChartEntry[], { limit?: number } | undefined];
      expect(buildBarChart(entries, options)).toBe(item.html);
    });
  }

  for (const item of cases["donut"] ?? []) {
    it(`buildDonutChart:${item.label}`, () => {
      const [entries, options] = item.args as [ChartEntry[], { label?: string } | undefined];
      expect(buildDonutChart(entries, options)).toBe(item.html);
    });
  }

  for (const item of cases["gauge"] ?? []) {
    it(`buildGauge:${item.label}`, () => {
      const [percent, label] = item.args as [number, string | undefined];
      expect(buildGauge(percent, label)).toBe(item.html);
    });
  }

  for (const item of cases["distribution"] ?? []) {
    it(`buildDistribution:${item.label}`, () => {
      const [entries] = item.args as [ChartEntry[]];
      expect(buildDistribution(entries)).toBe(item.html);
    });
  }

  for (const item of cases["weight"] ?? []) {
    it(`buildWeightChart:${item.label}`, () => {
      const [types] = item.args as [DroneType[]];
      expect(buildWeightChart(types)).toBe(item.html);
    });
  }

  it("fixture 覆蓋 12 個案例(bar3/donut3/gauge3/dist2/weight1)", () => {
    const total = Object.values(cases).reduce((sum, list) => sum + list.length, 0);
    expect(total).toBe(12);
  });
});
