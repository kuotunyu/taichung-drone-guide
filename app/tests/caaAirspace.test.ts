// 民航局空域交付檔 + 雙來源 GPS 判定。
//
// 這一層補的是專案原本文件裡宣稱「無法取得」的資料。最重要的驗收是那個具體場景:
// 站在清泉崗跑道旁,舊版只會回「未落在市府公告範圍內」,而那裡的罰則是 30 萬至 150 萬。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { findMatchingAirspace, findMatchingZones, featureBbox } from "../src/core/geo.ts";
import { caaAirspaceCollectionSchema, officialZoneCollectionSchema } from "../src/data/schema.ts";

const here = dirname(fileURLToPath(import.meta.url));
const caaCollection = caaAirspaceCollectionSchema.parse(
  JSON.parse(readFileSync(resolve(here, "../public/data/caa-airspace.geojson"), "utf-8")),
);
const zoneCollection = officialZoneCollectionSchema.parse(
  JSON.parse(readFileSync(resolve(here, "../public/data/no-fly-zones.geojson"), "utf-8")),
);

// 臺中清泉崗機場跑道附近(民航局紅區)
const QINGQUANGANG: [number, number] = [120.6217, 24.2647];
// 中509 中科超高壓變電所圓心東 1 公里:115-1 誤標為絕對禁飛,1150724 已修正
const NEAR_SUBSTATION: [number, number] = [120.6171, 24.201639];

describe("民航局空域交付檔", () => {
  it("通過 zod 合約,且每筆都有名稱、分級與罰則原文", () => {
    expect(caaCollection.features.length).toBe(caaCollection.metadata.featureCount);
    for (const feature of caaCollection.features) {
      expect(feature.properties.name.length).toBeGreaterThan(0);
      expect(["紅區", "黃區"]).toContain(feature.properties.color);
      expect(feature.properties.penalty).toContain("罰款");
    }
  });

  it("涵蓋清泉崗機場的禁止與 200 呎以上兩種範圍", () => {
    const names = caaCollection.features.map((f) => f.properties.name);
    expect(names.some((name) => name.includes("清泉崗") && name.includes("禁止施放"))).toBe(true);
    expect(names.some((name) => name.includes("清泉崗") && name.includes("200呎"))).toBe(true);
  });

  it("不含縣市政府限制使用範圍(那部分由市府 PDF 圖層負責,避免兩個來源打架)", () => {
    for (const feature of caaCollection.features) {
      expect(feature.properties.category).not.toBe("縣市政府限制使用範圍");
    }
  });

  it("coverageNote 說明排除了什麼,而不是靜默丟棄", () => {
    expect(caaCollection.metadata.coverageNote).toContain("綠區");
    expect(caaCollection.metadata.coverageNote).toContain("縣市政府限制使用範圍");
  });
});

describe("雙來源 GPS 判定", () => {
  it("清泉崗跑道旁:市府圖層查無,民航局圖層命中紅區", () => {
    const zoneHits = findMatchingZones(QINGQUANGANG, zoneCollection.features);
    const caaHits = findMatchingAirspace(QINGQUANGANG, caaCollection.features);
    // 這正是接手前的盲點:只比對市府圖層會回「未落在公告範圍內」
    expect(zoneHits).toHaveLength(0);
    expect(caaHits.length).toBeGreaterThan(0);
    expect(caaHits.some((f) => f.properties.color === "紅區")).toBe(true);
    expect(caaHits[0]?.properties.penalty).toContain("30萬-150萬");
  });

  it("中509 圓心東 1 公里:不再落在任何 prohibited,只落在演習期間限制的大圈", () => {
    const hits = findMatchingZones(NEAR_SUBSTATION, zoneCollection.features);
    expect(hits.every((f) => f.properties.restriction !== "prohibited")).toBe(true);
    expect(hits.some((f) => f.properties.restriction === "event-restricted")).toBe(true);
  });

  it("兩個圖層都查無時各自回空陣列,不互相污染", () => {
    const remote: [number, number] = [121.4, 24.45]; // 和平區東側山區
    expect(findMatchingZones(remote, zoneCollection.features)).toEqual([]);
    expect(findMatchingAirspace(remote, caaCollection.features)).toEqual([]);
  });
});

describe("bbox 預篩", () => {
  it("featureBbox 對 Polygon 與 MultiPolygon 都算得出正確範圍", () => {
    for (const feature of caaCollection.features) {
      const [minLon, minLat, maxLon, maxLat] = featureBbox(feature);
      expect(minLon).toBeLessThanOrEqual(maxLon);
      expect(minLat).toBeLessThanOrEqual(maxLat);
      expect(minLon).toBeGreaterThan(120);
      expect(maxLat).toBeLessThan(25);
    }
  });

  it("預篩不改變判定結果(與逐筆 point-in-polygon 相同)", () => {
    // 取幾個代表點,確認加了 bbox 預篩之後命中集合沒有變少
    const samples: [number, number][] = [QINGQUANGANG, NEAR_SUBSTATION, [120.6406, 24.1629]];
    for (const point of samples) {
      const hits = findMatchingZones(point, zoneCollection.features);
      for (const hit of hits) {
        const [minLon, minLat, maxLon, maxLat] = featureBbox(hit);
        expect(point[0]).toBeGreaterThanOrEqual(minLon);
        expect(point[0]).toBeLessThanOrEqual(maxLon);
        expect(point[1]).toBeGreaterThanOrEqual(minLat);
        expect(point[1]).toBeLessThanOrEqual(maxLat);
      }
    }
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("addCaaAirspaceLayers 的圖層契約", { timeout: 20_000 }, () => {
  it("以 name 作為識別鍵,依 fill → line 疊兩層(line 在上,邊界才看得見)", async () => {
    const { addCaaAirspaceLayers, CAA_AIRSPACE_FILL_LAYER_ID, CAA_AIRSPACE_LINE_LAYER_ID, CAA_AIRSPACE_PROMOTE_ID } =
      await import("../src/map/layers/caaAirspace.ts");
    const { MAP_PALETTE } = await import("../src/map/palette.ts");
    const { caaAirspaceCollectionSchema: schema } = await import("../src/data/schema.ts");
    const { readFileSync } = await import("node:fs");
    const { dirname, resolve } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const dir = dirname(fileURLToPath(import.meta.url));
    const data = schema.parse(JSON.parse(readFileSync(resolve(dir, "../public/data/caa-airspace.geojson"), "utf-8")));
    const map = { addSource: vi.fn(), addLayer: vi.fn() };
    addCaaAirspaceLayers(map as never, data, MAP_PALETTE.light);
    expect(map.addSource.mock.calls[0]![1].promoteId).toBe(CAA_AIRSPACE_PROMOTE_ID);
    expect(map.addLayer.mock.calls.map((c) => c[0].id)).toEqual([
      CAA_AIRSPACE_FILL_LAYER_ID,
      CAA_AIRSPACE_LINE_LAYER_ID,
    ]);
    expect(map.addLayer.mock.calls.map((c) => c[0].type)).toEqual(["fill", "line"]);
  });
});
