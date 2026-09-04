// B4 交付驗收:pipeline 產出的真實 no-fly-zones.geojson 必須通過前端 zod 合約,
// 且 manifest 的 hash/筆數與檔案實況一致。這是 Track B → Track A 的交接檢查點。
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { officialZoneCollectionSchema } from "../src/data/schema.ts";

// jsdom test environment 下 import.meta.url 不是 file:// scheme,readFileSync 不接受;
// 用 fileURLToPath 先轉成真實檔案路徑字串,環境無關。
const here = dirname(fileURLToPath(import.meta.url));
const geojsonRaw = readFileSync(resolve(here, "../public/data/no-fly-zones.geojson"), "utf-8");
const manifest = JSON.parse(
  readFileSync(resolve(here, "../public/data/zones-manifest.json"), "utf-8"),
) as {
  announcementVersion: string;
  zoneCount: number;
  featureCount: number;
  restrictionCounts: Record<string, number>;
  sample: boolean;
  files: Record<string, { bytes: number; sha256: string }>;
};

describe("官方禁限區交付檔(pipeline 真實產出)", () => {
  const collection = officialZoneCollectionSchema.parse(JSON.parse(geojsonRaw));

  // 一律以 manifest 為準,不寫死任何期別的數字——換期(515 → 517)時不需要改測試,
  // 但只要交付檔與 manifest 對不起來就會失敗。
  it("通過 zod 合約,且筆數與 manifest 完全一致", () => {
    expect(collection.metadata.zoneCount).toBe(manifest.zoneCount);
    expect(collection.metadata.featureCount).toBe(manifest.featureCount);
    expect(collection.features).toHaveLength(manifest.featureCount);
    const covered = collection.features.flatMap((f) => f.properties.seqs).sort((a, b) => a - b);
    expect(covered).toEqual(Array.from({ length: manifest.zoneCount }, (_, i) => i + 1));
  });

  it("正式資料(非樣本),含來源與涵蓋範圍聲明", () => {
    expect(collection.metadata.sample).toBe(false);
    expect(collection.metadata.coverageNote).toContain("不含");
    expect(collection.metadata.sourceUrl).toContain("traffic.taichung.gov.tw");
  });

  it("關鍵場域抽驗:中159 限高 300 呎;中300/301 有條件開放;聯合幾何為項次 6-9", () => {
    const byId = new Map(collection.features.map((f) => [f.properties.id, f.properties]));
    expect(byId.get("中159")).toMatchObject({ restriction: "altitude", altitudeLimitFt: 300 });
    expect(byId.get("中300")?.restriction).toBe("conditional");
    expect(byId.get("中301")?.restriction).toBe("conditional");
    const grouped = collection.features.find((f) => f.properties.seqs.length > 1);
    expect(grouped?.properties.seqs).toEqual([6, 7, 8, 9]);
    expect(collection.metadata.groupedSeqs).toEqual([[6, 7, 8, 9]]);
  });

  it("manifest 的 sha256 與 bytes 與交付檔一致(完整性)", () => {
    const entry = manifest.files["no-fly-zones.geojson"]!;
    const bytes = Buffer.byteLength(geojsonRaw, "utf-8");
    const sha = createHash("sha256").update(geojsonRaw, "utf-8").digest("hex");
    expect(bytes).toBe(entry.bytes);
    expect(sha).toBe(entry.sha256);
    expect(manifest.sample).toBe(false);
  });

  it("管理事項原文全數非空,且標準禁止文字仍是最大宗", () => {
    const standard = collection.features.filter(
      (f) => f.properties.restrictionText === "本區禁止遙控無人機飛航活動。",
    );
    expect(collection.features.every((f) => f.properties.restrictionText.length > 0)).toBe(true);
    expect(standard.length).toBeGreaterThan(collection.features.length * 0.9);
    // 聯合 feature 讓「項次數」大於「feature 數」,兩者關係必須自洽
    const standardSeqs = standard.reduce((sum, f) => sum + f.properties.seqs.length, 0);
    expect(standardSeqs).toBeGreaterThanOrEqual(standard.length);
  });

  it("restriction 分布與 manifest 的統計一致", () => {
    const counts: Record<string, number> = {};
    for (const feature of collection.features) {
      const key = feature.properties.restriction;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    expect(counts).toEqual(manifest.restrictionCounts);
  });

  it("圓形場域帶 radiusM 與 geometrySource,供 UI 說明界線是依半徑推導", () => {
    const circles = collection.features.filter((f) => f.properties.geometrySource === "circle");
    for (const circle of circles) {
      expect(circle.properties.radiusM).toBeGreaterThan(0);
    }
    // 1150724 公告把中249/中509 的 5 公里緩衝圈改列為「演習/重大事件期間限制」。
    // 這兩筆絕不可被歸為 prohibited——那正是 115-1 的錯誤。
    const eventRestricted = collection.features.filter(
      (f) => f.properties.restriction === "event-restricted",
    );
    for (const feature of eventRestricted) {
      expect(feature.properties.restrictionText).toMatch(/演習期間|重大事件/);
    }
  });
});
