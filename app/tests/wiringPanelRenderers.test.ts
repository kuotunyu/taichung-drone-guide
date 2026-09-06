// 選取 → 面板 HTML 的對應表。用真實交付資料建索引,不用手捏假物件——
// 手捏的形狀一旦與 schema 漂移,測試就在驗一個不存在的東西。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  caaAirspaceCollectionSchema,
  districtCollectionSchema,
  officialZoneCollectionSchema,
  riskPointCollectionSchema,
} from "../src/data/schema.ts";
import { createMapDataIndex } from "../src/map/dataIndex.ts";
import { createPanelRenderers } from "../src/map/wiring/panelRenderers.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => JSON.parse(readFileSync(resolve(here, "../public/data", name), "utf-8"));
const districts = districtCollectionSchema.parse(read("districts.geojson"));
const points = riskPointCollectionSchema.parse(read("risk-points.geojson"));
const zones = officialZoneCollectionSchema.parse(read("no-fly-zones.geojson"));
const caa = caaAirspaceCollectionSchema.parse(read("caa-airspace.geojson"));

const index = createMapDataIndex(districts.features, points.features, zones.features, caa.features);
const firstDistrict = districts.features[0]!.properties.name;
const firstPoint = points.features[0]!.properties.id;
const firstZone = zones.features[0]!.properties.id;
const firstAirspace = caa.features[0]!.properties.name;

function make(phrase = "臺中市政府公告的 517 處禁限飛區") {
  return createPanelRenderers({
    index,
    demoZones: [] as never,
    filterZones: () => [] as never,
    zoneSourceUrl: zones.metadata.sourceUrl,
    officialMapUrl: "https://drone.caa.gov.tw/",
    zoneCountPhrase: () => phrase,
  });
}

describe("createPanelRenderers", () => {
  it("四種選取都回含該名稱的 HTML", () => {
    const r = make();
    expect(r.district(firstDistrict)).toContain(firstDistrict);
    expect(r.point(firstPoint)).toBeTruthy();
    expect(r.zone(firstZone)).toBeTruthy();
    expect(r.airspace(firstAirspace)).toContain(firstAirspace);
    expect(r.none()).toBeTruthy();
  });

  it("索引查不到一律回 null,不是空字串也不是拋錯", () => {
    const r = make();
    expect(r.district("不存在區")).toBeNull();
    expect(r.point("nope")).toBeNull();
    expect(r.zone("nope")).toBeNull();
    expect(r.airspace("nope")).toBeNull();
  });

  it("zoneCountPhrase 每次呼叫才求值(manifest 可能比地圖晚到)", () => {
    let phrase = "載入中";
    const r = createPanelRenderers({
      index,
      demoZones: [] as never,
      filterZones: () => [] as never,
      zoneSourceUrl: zones.metadata.sourceUrl,
      officialMapUrl: "https://drone.caa.gov.tw/",
      zoneCountPhrase: () => phrase,
    });
    expect(r.zone(firstZone)).toContain("載入中");
    phrase = "517 處";
    expect(r.zone(firstZone)).toContain("517 處");
  });

  it("沒有任何准駁用語(docs/ROADMAP.md 第 6 節規則 2)", () => {
    const r = make();
    for (const html of [
      r.district(firstDistrict),
      r.point(firstPoint),
      r.zone(firstZone),
      r.airspace(firstAirspace),
      r.none(),
    ]) {
      expect(html ?? "").not.toMatch(/可以飛|合法/);
    }
  });
});
