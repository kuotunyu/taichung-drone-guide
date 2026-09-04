// A5 保真測試:views.ts 的 bounds 計算對照真實 pipeline 產出的 districts.geojson。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { districtCollectionSchema } from "../src/data/schema.ts";
import { ALL_VIEW_KEYS, computeDistrictBounds, computeViewBounds } from "../src/map/views.ts";

// jsdom test environment 下 import.meta.url 不是 file:// scheme,readFileSync 不接受 URL 物件;
// 用 fileURLToPath 先轉成真實檔案路徑字串。
const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/districts.geojson"), "utf-8");
const collection = districtCollectionSchema.parse(JSON.parse(raw));
const districts = collection.features;

describe("districts.geojson(pipeline 真實產出)", () => {
  it("恰 29 區,4 個 group(urban12/hills4/mountain5/coast8)", () => {
    expect(districts).toHaveLength(29);
    const counts: Record<string, number> = {};
    for (const d of districts) counts[d.properties.group] = (counts[d.properties.group] ?? 0) + 1;
    expect(counts).toEqual({ urban: 12, hills: 4, mountain: 5, coast: 8 });
  });
});

describe("computeViewBounds", () => {
  it("all 涵蓋全部 29 區,bounds 符合台中已知範圍(120.45–121.46 / 23.95–24.45)", () => {
    const bounds = computeViewBounds(districts, "all");
    expect(bounds).not.toBeNull();
    const [[minLon, minLat], [maxLon, maxLat]] = bounds!;
    expect(minLon).toBeGreaterThan(120.4);
    expect(maxLon).toBeLessThan(121.5);
    expect(minLat).toBeGreaterThan(23.9);
    expect(maxLat).toBeLessThan(24.5);
  });

  it("4 個 group 視角 bounds 皆存在且落在 all 範圍內", () => {
    const allBounds = computeViewBounds(districts, "all")!;
    for (const view of ALL_VIEW_KEYS) {
      if (view === "all") continue;
      const bounds = computeViewBounds(districts, view);
      expect(bounds, `${view} bounds`).not.toBeNull();
      const [[minLon, minLat], [maxLon, maxLat]] = bounds!;
      expect(minLon).toBeGreaterThanOrEqual(allBounds[0][0]);
      expect(minLat).toBeGreaterThanOrEqual(allBounds[0][1]);
      expect(maxLon).toBeLessThanOrEqual(allBounds[1][0]);
      expect(maxLat).toBeLessThanOrEqual(allBounds[1][1]);
    }
  });

  it("mountain(和平區)bounds 應在東側且範圍較大(和平區面積遠大於市區)", () => {
    const mountainBounds = computeViewBounds(districts, "mountain")!;
    const urbanBounds = computeViewBounds(districts, "urban")!;
    // 和平區(mountain)在台中最東側
    expect(mountainBounds[1][0]).toBeGreaterThan(urbanBounds[1][0]);
  });

  it("找不到成員的 group 回傳 null(防禦性測試,現行資料不會觸發)", () => {
    expect(computeViewBounds([], "urban")).toBeNull();
  });
});

describe("computeDistrictBounds", () => {
  it("西屯區存在且 bounds 合理", () => {
    const bounds = computeDistrictBounds(districts, "西屯區");
    expect(bounds).not.toBeNull();
    const [[minLon, minLat], [maxLon, maxLat]] = bounds!;
    expect(maxLon).toBeGreaterThan(minLon);
    expect(maxLat).toBeGreaterThan(minLat);
  });

  it("不存在的行政區名稱回傳 null", () => {
    expect(computeDistrictBounds(districts, "不存在區")).toBeNull();
  });

  it("29 區全部可查得 bounds", () => {
    for (const feature of districts) {
      expect(computeDistrictBounds(districts, feature.properties.name)).not.toBeNull();
    }
  });
});
