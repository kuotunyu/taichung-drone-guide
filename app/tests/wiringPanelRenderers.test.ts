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
    hasCaaLayer: true,
  });
}

/** renderers 現在回 PanelContent(計畫 18);多數斷言看的是 body。 */
function bodyOf(content: ReturnType<ReturnType<typeof make>["zone"]>): string {
  return content && content.kind === "content" ? content.body : "";
}

describe("createPanelRenderers", () => {
  // 計畫 19:head 的標題一律是「地點」(行政區),名稱在 body 的清單裡;副標說明這是什麼。
  // 改前標題放的是項目名稱,與清單第一項一模一樣(2026-09-07 實測相隔 60px 印同一串字)。
  it("四種選取都回 PanelContent:標題是行政區、副標是種類、body 含該名稱", () => {
    const r = make();
    expect(bodyOf(r.district(firstDistrict))).toContain(firstDistrict);
    expect(r.district(firstDistrict)).toMatchObject({ kind: "content", title: firstDistrict });
    expect(r.point(firstPoint)).toMatchObject({
      kind: "content",
      title: points.features[0]!.properties.district,
      subtitle: "教學標記",
    });
    expect(r.zone(firstZone)).toMatchObject({
      kind: "content",
      title: zones.features[0]!.properties.district,
      subtitle: "市府公告場域",
    });
    expect(bodyOf(r.airspace(firstAirspace))).toContain(firstAirspace);
    expect(r.airspace(firstAirspace)).toMatchObject({
      kind: "content",
      title: caa.features[0]!.properties.district,
      subtitle: "民航局空域",
    });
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

  it("沒有任何准駁用語(docs/MAINTENANCE.md 維護規則 2)", () => {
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

describe("hits(計畫 18)", () => {
  it("圖示命中仍可帶入已選場域，但不能冒充點位查詢", () => {
    const html = bodyOf(make().hits([
      { kind: "zone", id: firstZone, severity: 0, specificity: 1, via: "icon" },
    ], firstDistrict));
    expect(html).toContain("點到的是場域圖示");
    expect(html).toContain("data-apply-map-zone");
    expect(html).not.toContain("data-apply-map-query");
  });

  it("混合圖示與幾何命中保留場域入口及完整查詢入口", () => {
    const html = bodyOf(make().hits([
      { kind: "zone", id: firstZone, severity: 0, specificity: 1, via: "icon" },
      { kind: "airspace", id: firstAirspace, severity: 0, specificity: 2, via: "geometry" },
    ], firstDistrict));
    expect(html).toContain("data-apply-map-zone");
    expect(html).toContain("data-apply-map-query");
  });

  it("命中陣列 → 標題是第一項名稱、副標是行政區、body 是清單;查不到的命中略過", () => {
    const r = make();
    const content = r.hits(
      [
        { kind: "zone", id: firstZone, severity: 0, specificity: 1 },
        { kind: "airspace", id: firstAirspace, severity: 0, specificity: 2 },
        { kind: "zone", id: "不存在", severity: 0, specificity: 0 },
      ],
      "西屯區",
    );
    expect(content?.kind).toBe("content");
    if (content?.kind !== "content") throw new Error("unreachable");
    // 計畫 19:head 的標題放地點、副標放計數;清單本身不再印計數
    expect(content.title).toBe("西屯區");
    expect(content.subtitle).toBe("這一點適用 2 項範圍");
    expect(content.body).not.toContain("這一點適用");
    expect(content.body).toContain(firstAirspace);
  });
  it("全部查不到就回 null", () => {
    expect(make().hits([{ kind: "zone", id: "不存在", severity: 0, specificity: 0 }], null)).toBeNull();
  });
  it("民航局缺席:清單頂端有「未能比對」", () => {
    const withoutCaa = createPanelRenderers({
      index,
      demoZones: [] as never,
      filterZones: () => [] as never,
      zoneSourceUrl: zones.metadata.sourceUrl,
      officialMapUrl: "https://drone.caa.gov.tw/",
      hasCaaLayer: false,
    });
    const content = withoutCaa.zone(firstZone);
    expect(content?.kind === "content" ? content.body : "").toContain("未能比對");
  });

  // 計畫 25 Task 2(02 文件 W02):點市界外要有明確狀態。規則 2:只說收錄範圍,不給准駁結論。
  it("outside():標題與內文說明超出收錄範圍,並指出下一步;不含准駁用語", () => {
    const content = make().outside();
    expect(content.kind).toBe("content");
    if (content.kind !== "content") return;
    expect(content.title).toBe("不在臺中市範圍");
    expect(content.body).toContain("臺中市界外");
    expect(content.body).toContain("請改點臺中市內");
    expect(content.title + content.body).not.toMatch(/可以飛|合法|安全通過/);
  });
});
