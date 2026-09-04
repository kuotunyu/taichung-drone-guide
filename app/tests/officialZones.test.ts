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
  sample: boolean;
  files: Record<string, { bytes: number; sha256: string }>;
};

describe("官方 515 處交付檔(pipeline 真實產出)", () => {
  const collection = officialZoneCollectionSchema.parse(JSON.parse(geojsonRaw));

  it("通過 zod 合約(bbox/環閉合/seqs 覆蓋 1..515 不重不漏)", () => {
    expect(collection.metadata.zoneCount).toBe(515);
    expect(collection.metadata.featureCount).toBe(512);
    expect(collection.features).toHaveLength(512);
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
    expect(manifest.zoneCount).toBe(515);
    expect(manifest.sample).toBe(false);
  });

  it("管理事項原文全數非空;標準禁止文字:feature 層級 500 筆、項次層級 503 個", () => {
    const standard = collection.features.filter(
      (f) => f.properties.restrictionText === "本區禁止遙控無人機飛航活動。",
    );
    // 503 個標準禁止「項次」中,項次 6-9(共 4 個)合併為 1 個聯合 feature → 500 features
    expect(standard).toHaveLength(500);
    expect(standard.reduce((sum, f) => sum + f.properties.seqs.length, 0)).toBe(503);
    expect(collection.features.every((f) => f.properties.restrictionText.length > 0)).toBe(true);
  });
});
