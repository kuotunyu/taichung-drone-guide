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

function make() {
  return createPanelRenderers({
    index,
    demoZones: [] as never,
    filterZones: () => [] as never,
    zoneSourceUrl: zones.metadata.sourceUrl,
    officialMapUrl: "https://drone.caa.gov.tw/",
  });
}

/** renderers 現在回 PanelContent(計畫 18);多數斷言看的是 body。 */
function bodyOf(content: ReturnType<ReturnType<typeof make>["zone"]>): string {
  return content && content.kind === "content" ? content.body : "";
}

describe("createPanelRenderers", () => {
  it("四種選取都回 PanelContent:標題是名稱、body 含該名稱", () => {
    const r = make();
    expect(bodyOf(r.district(firstDistrict))).toContain(firstDistrict);
    expect(r.district(firstDistrict)).toMatchObject({ kind: "content", title: firstDistrict });
    expect(r.point(firstPoint)?.kind).toBe("content");
    expect(r.zone(firstZone)?.kind).toBe("content");
    expect(bodyOf(r.airspace(firstAirspace))).toContain(firstAirspace);
    expect(r.airspace(firstAirspace)).toMatchObject({ kind: "content", title: firstAirspace });
    expect(r.none()).toEqual({ kind: "empty" });
  });

  it("索引查不到一律回 null,不是空字串也不是拋錯", () => {
    const r = make();
    expect(r.district("不存在區")).toBeNull();
    expect(r.point("nope")).toBeNull();
    expect(r.zone("nope")).toBeNull();
    expect(r.airspace("nope")).toBeNull();
  });

  // 「zoneCountPhrase 每次呼叫才求值」那條刪了:計畫 18 把免責搬到側欄 foot 之後,
  // buildOfficialZonePanel 不再需要處數字串,PanelRendererDeps 也不再有這個相依。
  // 「處數來自 manifest、不寫死」仍由 tests/deliveredCopy.test.ts 與 smoke E2E 守著。

  it("沒有任何准駁用語(docs/ROADMAP.md 第 6 節規則 2)", () => {
    const r = make();
    for (const content of [
      r.district(firstDistrict),
      r.point(firstPoint),
      r.zone(firstZone),
      r.airspace(firstAirspace),
      r.none(),
    ]) {
      expect(bodyOf(content)).not.toMatch(/可以飛|合法/);
    }
  });
});
