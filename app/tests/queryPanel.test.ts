import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildPointQueryPanel } from "../src/map/queryPanel.ts";
import { caaAirspaceCollectionSchema, districtCollectionSchema, officialZoneCollectionSchema } from "../src/data/schema.ts";
import type { PointQueryResult } from "../src/core/pointQuery.ts";

const read = (name: string) => JSON.parse(readFileSync(new URL("../public/data/" + name, import.meta.url), "utf8"));
const districts = districtCollectionSchema.parse(read("districts.geojson"));
const zones = officialZoneCollectionSchema.parse(read("no-fly-zones.geojson"));
const caa = caaAirspaceCollectionSchema.parse(read("caa-airspace.geojson"));
const options = { zoneSourceUrl: zones.metadata.sourceUrl, officialMapUrl: "https://drone.caa.gov.tw/" };
const point: [number, number] = [120.71234, 24.18765];
const empty: PointQueryResult = { zones: [], airspace: [], district: districts.features.find(f => f.properties.name === "北屯區")!, caaAvailable: true };

describe("point query panel", () => {
  const prohibited = zones.features.find(f => f.properties.restriction === "prohibited")!;
  const conditional = zones.features.find(f => f.properties.restriction === "conditional")!;
  const red = caa.features.find(f => f.properties.severity === "prohibited")!;
  const yellow = caa.features.find(f => f.properties.severity === "altitude")!;
  const primaryStatus = (query: PointQueryResult): string => {
    document.body.innerHTML = buildPointQueryPanel(point, query, options);
    return document.querySelector('[role="status"]')!.textContent!;
  };
  it.each([
    { name: "municipal prohibition", zones: [prohibited], airspace: [] },
    { name: "CAA prohibition", zones: [], airspace: [red] },
  ])("$name has the prohibited primary summary", ({ zones, airspace }) => {
    expect(primaryStatus({ ...empty, zones, airspace })).toBe("此點位落在公告禁止範圍");
    expect(document.querySelector(".query-hit-count")?.textContent).toContain("1 項");
  });
  it.each([
    { name: "conditional-only municipal zone", zones: [conditional], airspace: [] },
    { name: "height-only CAA zone", zones: [], airspace: [yellow] },
  ])("$name has the conditions primary summary", ({ zones, airspace }) => {
    expect(primaryStatus({ ...empty, zones, airspace })).toBe("此點位有飛行限制，請查看適用條件");
    expect(document.querySelector(".query-hit-count")?.textContent).toContain("1 項");
  });
  it("mixed restrictions use prohibition as the primary summary and retain all conditions separately", () => {
    expect(primaryStatus({ ...empty, zones: [prohibited, conditional], airspace: [yellow] })).toBe("此點位落在公告禁止範圍");
    expect(document.querySelector(".query-hit-count")?.textContent).toContain("3 項");
    expect(document.querySelectorAll("details.hit")).toHaveLength(3);
    expect(document.body.textContent).toContain(conditional.properties.restrictionText);
    expect(document.body.textContent).toContain(yellow.properties.description);
  });
  it("incomplete and outside statuses retain precedence even when prohibited hits are known", () => {
    expect(primaryStatus({ ...empty, zones: [prohibited], caaAvailable: false })).toContain("資料不完整");
    expect(document.querySelectorAll("details.hit")).toHaveLength(1);
    expect(primaryStatus({ ...empty, zones: [prohibited], district: null })).toContain("超出本工具收錄範圍");
    expect(document.querySelectorAll("details.hit")).toHaveLength(1);
  });
  it("shows the coordinate and no-hit result without district teaching cards", () => {
    const html = buildPointQueryPanel(point, empty, options);
    expect(html).toContain("此點位未查到已收錄的禁限飛範圍");
    expect(html).toContain("北屯區");
    expect(html).toContain("24.18765, 120.71234");
    expect(html).not.toMatch(/洲際棒球場|demo|高風險|中風險|data-apply-map/);
  });
  it("distinguishes incomplete and outside from successful no-hit", () => {
    const incomplete = buildPointQueryPanel(point, { ...empty, caaAvailable: false }, options);
    expect(incomplete).toContain("資料不完整");
    expect(incomplete).toContain("未能比對");
    expect(incomplete).not.toContain("此點位未查到已收錄的禁限飛範圍");
    const outside = buildPointQueryPanel(point, { ...empty, district: null }, options);
    expect(outside).toContain("超出本工具收錄範圍");
    expect(outside).not.toContain("此點位未查到已收錄的禁限飛範圍");
  });
  it("keeps every official overlap, raw conditions and one point CTA", () => {
    const prohibited = zones.features.find(f => f.properties.restriction === "prohibited")!;
    const conditional = zones.features.find(f => f.properties.restriction === "conditional")!;
    const yellow = caa.features.find(f => f.properties.severity === "altitude")!;
    const html = buildPointQueryPanel(point, { ...empty, zones: [prohibited, conditional], airspace: [yellow] }, options);
    document.body.innerHTML = html;
    expect(document.querySelectorAll("details.hit")).toHaveLength(3);
    expect(document.querySelectorAll("[data-apply-map-query]")).toHaveLength(1);
    expect(document.querySelectorAll("[data-apply-map-zone]")).toHaveLength(0);
    expect(document.body.textContent).toContain(conditional.properties.restrictionText);
    expect(document.body.textContent).toContain("黃區");
    expect(document.body.textContent).toContain("高度限制:200 呎以上禁止");
    expect(html).toContain("在地圖上查看");
    expect(html).not.toMatch(/可以飛|合法|全面禁飛/);
  });
});

import { buildAreaQueryPanel } from "../src/map/queryPanel.ts";
import { createCircleGeometry, type AreaQueryResult } from "../src/core/areaQuery.ts";
const circle = { center: point, radiusM: 500 };
const area: AreaQueryResult = { circle, geometry: createCircleGeometry(circle), zones: [], airspace: [], coverage: "inside", complete: true, caaAvailable: true, errors: [] };
describe("area panel", () => {
  it("keeps all known announcements and conditions without any point CTA", () => {
    const html = buildAreaQueryPanel({ ...area, zones: zones.features.slice(0, 2), airspace: caa.features.slice(0, 1) }, "2026-09-22T00:00:00Z", options);
    document.body.innerHTML = html;
    expect(document.querySelectorAll("details.hit")).toHaveLength(3);
    expect(html).toContain("半徑：500 公尺"); expect(html).toContain("公告範圍"); expect(html).not.toContain("data-apply-map");
    expect(document.body.textContent).toContain(zones.features[0]!.properties.restrictionText);
  });
  it.each(["partial", "outside"] as const)("does not claim no-hit for %s coverage", coverage => {
    const html = buildAreaQueryPanel({ ...area, coverage }, "now", options);
    expect(html).toContain("超出本工具查詢範圍"); expect(html).not.toContain("未查到已收錄");
  });
  it("incomplete retains known hits and identifies sources, never claiming no-hit", () => {
    const html = buildAreaQueryPanel({ ...area, zones: [zones.features[0]!], complete: false, caaAvailable: false, errors: ["zones[1]: bad ring", "districts: no coverage data"] }, "now", options);
    expect(html).toContain("資料不完整"); expect(html).toContain("市府公告"); expect(html).toContain("市界"); expect(html).toContain("民航局"); expect(html).not.toContain("未查到已收錄");
    document.body.innerHTML = html; expect(document.querySelectorAll("details.hit")).toHaveLength(1);
  });
});

it("does not call the circle outside when coverage data failed", () => {
  const html = buildAreaQueryPanel({ ...area, complete: false, coverage: "outside", errors: ["districts: no coverage data"] }, "now", options);
  expect(html).toContain("資料不完整"); expect(html).not.toContain("整個範圍超出");
});
