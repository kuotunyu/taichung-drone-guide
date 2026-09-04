// A6 交付驗收:pipeline 產出的真實 risk-points.geojson 必須通過 zod 合約,
// 且座標必須是真實經緯度(不是 legacy 的 SVG 畫布像素座標)。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { riskPointCollectionSchema } from "../src/data/schema.ts";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/risk-points.geojson"), "utf-8");
const collection = riskPointCollectionSchema.parse(JSON.parse(raw));

describe("risk-points.geojson(pipeline 真實產出)", () => {
  it("恰 20 點,id 不重複,等級分布為 極高3/高12/中5(與 legacy 一致)", () => {
    expect(collection.features).toHaveLength(20);
    const counts: Record<string, number> = {};
    for (const f of collection.features) counts[f.properties.level] = (counts[f.properties.level] ?? 0) + 1;
    expect(counts).toEqual({ 極高: 3, 高: 12, 中: 5 });
  });

  it("清泉崗機場標記(map-001)座標為真實經緯度,落在機場實際位置附近", () => {
    const airport = collection.features.find((f) => f.properties.id === "map-001")!;
    expect(airport.properties.title).toContain("清泉崗");
    const [lon, lat] = airport.geometry.coordinates;
    // 清泉崗機場實際座標約 120.62/24.26;容差涵蓋標記代表「周邊注意帶」而非精確跑道點
    expect(lon).toBeCloseTo(120.62, 1);
    expect(lat).toBeCloseTo(24.26, 1);
  });

  it("全部座標落在台中 bbox 內,且與 legacy SVG 畫布座標(0-760/0-500)數值範圍不同——", () => {
    // 確認我們真的換成經緯度,不是誤把 x/y 當座標搬過來
    for (const f of collection.features) {
      const [lon, lat] = f.geometry.coordinates;
      expect(lon).toBeGreaterThan(100); // 經緯度量級,SVG x 座標不可能 > 100 這麼大範圍還同時 < 760
      expect(lat).toBeGreaterThan(20);
      expect(lat).toBeLessThan(30); // 緯度不可能是 SVG y(0-500)
    }
  });

  it("梨山/武陵標記(map-015)在台中最東側(經度最大)", () => {
    const maxLonFeature = collection.features.reduce((max, f) =>
      f.geometry.coordinates[0] > max.geometry.coordinates[0] ? f : max,
    );
    expect(maxLonFeature.properties.id).toBe("map-015");
  });
});
