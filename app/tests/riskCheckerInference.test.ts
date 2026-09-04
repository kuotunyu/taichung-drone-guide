// getPrimaryDistrict/inferRiskFlagsFromText 保真測試:對照 legacy app.js:1579,1581-1585
// 的原始正規表示式與邏輯,並用真實 20 個風險標記資料驗證推斷結果合理。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { getPrimaryDistrict, inferRiskFlagsFromText } from "../src/sections/riskChecker.ts";
import { riskPointCollectionSchema } from "../src/data/schema.ts";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/risk-points.geojson"), "utf-8");
const points = riskPointCollectionSchema.parse(JSON.parse(raw)).features.map((f) => f.properties);

describe("getPrimaryDistrict", () => {
  it("多區字串取第一段並去除前後空白", () => {
    expect(getPrimaryDistrict("沙鹿區 / 清水區 / 大雅區 / 神岡區")).toBe("沙鹿區");
  });
  it("單一區名原樣回傳", () => {
    expect(getPrimaryDistrict("大甲區")).toBe("大甲區");
  });
  it("空字串/undefined 不拋錯", () => {
    expect(getPrimaryDistrict("")).toBe("");
  });
});

describe("inferRiskFlagsFromText(legacy 正規表示式原樣移植)", () => {
  it("逐條規則與 legacy app.js:1581-1585 一致", () => {
    expect(inferRiskFlagsFromText("機場周邊", false).nearAirport).toBe(true);
    expect(inferRiskFlagsFromText("清泉崗", false).nearAirport).toBe(true);
    expect(inferRiskFlagsFromText("人群聚集", false).nearCrowd).toBe(true);
    expect(inferRiskFlagsFromText("宗教活動", false).nearCrowd).toBe(true);
    expect(inferRiskFlagsFromText("鐵路車站", false).nearRoad).toBe(true);
    expect(inferRiskFlagsFromText("交流道", false).nearRoad).toBe(true);
    expect(inferRiskFlagsFromText("校園建築", false).nearBuilding).toBe(true);
    expect(inferRiskFlagsFromText("住宅商圈", false).nearBuilding).toBe(true);
    expect(inferRiskFlagsFromText("燈會煙火", false).isNight).toBe(true);
    expect(inferRiskFlagsFromText("完全無關文字", false)).toEqual({
      nearAirport: false,
      nearCrowd: false,
      nearRoad: false,
      nearBuilding: false,
      isNight: false,
    });
  });

  it("isNight 只會保留原本已勾選(previousNight=true)不會被文字清掉", () => {
    expect(inferRiskFlagsFromText("完全無關文字", true).isNight).toBe(true);
  });

  it("國道不在 road 正規式內(legacy 此版本正規式與行政區版本不同,故意不含「國道」)", () => {
    expect(inferRiskFlagsFromText("國道系統", false).nearRoad).toBe(false);
  });
});

describe("對真實 20 個風險標記的推斷結果 sanity check", () => {
  const buildText = (p: (typeof points)[number]) =>
    [p.title, p.district, p.category, p.reason].join(" ");

  it("map-001 清泉崗機場 → nearAirport=true", () => {
    const point = points.find((p) => p.id === "map-001")!;
    expect(inferRiskFlagsFromText(buildText(point), false).nearAirport).toBe(true);
  });

  it("map-002 大甲鎮瀾宮宗教活動 → nearCrowd=true", () => {
    const point = points.find((p) => p.id === "map-002")!;
    expect(inferRiskFlagsFromText(buildText(point), false).nearCrowd).toBe(true);
  });

  it("map-012 國道交流道 → nearRoad=true(道路/交流道關鍵字命中,即使不含「國道」)", () => {
    const point = points.find((p) => p.id === "map-012")!;
    expect(inferRiskFlagsFromText(buildText(point), false).nearRoad).toBe(true);
  });

  it("每個標記的 primary district 都是有效非空字串", () => {
    for (const point of points) {
      expect(getPrimaryDistrict(point.district).length).toBeGreaterThan(0);
    }
  });
});
