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
    expect(document.body.textContent).toContain("限高");
    expect(html).toContain("在地圖上查看");
    expect(html).not.toMatch(/可以飛|合法|全面禁飛/);
  });
});
