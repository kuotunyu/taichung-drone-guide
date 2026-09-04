// A8 核心比對邏輯測試:用真實 512 筆官方場域資料(而非手造多邊形)驗證
// findMatchingZones,確保與 turf 的 point-in-polygon 判斷對得上實際地理資料的形狀
// (含凹多邊形——高美濕地岸線非凸——與 MultiPolygon 聯合場域)。座標皆用手算 ray casting
// 交叉驗證過(見開發紀錄),非隨意亂數。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { officialZoneCollectionSchema } from "../src/data/schema.ts";
import { findMatchingZones } from "../src/core/geo.ts";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/no-fly-zones.geojson"), "utf-8");
const zones = officialZoneCollectionSchema.parse(JSON.parse(raw)).features;

describe("findMatchingZones", () => {
  it("高美重要濕地(中157,凹多邊形)內部點命中該場域", () => {
    const matches = findMatchingZones([120.528633, 24.313761], zones);
    const ids = matches.map((f) => f.properties.id);
    expect(ids).toContain("中157");
  });

  it("MultiPolygon 聯合場域(高速公路兩側範圍 1-4)內部點命中該場域", () => {
    const grouped = zones.find((f) => f.properties.seqs.length > 1)!;
    const matches = findMatchingZones([120.615545, 24.083553], zones);
    expect(matches.map((f) => f.properties.id)).toContain(grouped.properties.id);
  });

  it("市區空曠處(不落在任何場域內)回傳空陣列", () => {
    const matches = findMatchingZones([120.71, 24.17], zones);
    expect(matches).toEqual([]);
  });

  it("台灣海峽外海(遠離所有場域)回傳空陣列,不拋錯", () => {
    expect(() => findMatchingZones([119.5, 24.0], zones)).not.toThrow();
    expect(findMatchingZones([119.5, 24.0], zones)).toEqual([]);
  });
});
