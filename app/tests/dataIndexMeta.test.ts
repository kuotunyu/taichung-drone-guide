// 命中排序要用的 meta(嚴重度 / bbox 面積 / 中心)。用真實交付資料,不手捏形狀。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caaAirspaceCollectionSchema, officialZoneCollectionSchema } from "../src/data/schema.ts";
import { airspaceHitMeta, bboxAreaKm2, bboxCenter, createMapDataIndex, zoneHitMeta } from "../src/map/dataIndex.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => JSON.parse(readFileSync(resolve(here, "../public/data", name), "utf-8"));
const zones = officialZoneCollectionSchema.parse(read("no-fly-zones.geojson"));
const caa = caaAirspaceCollectionSchema.parse(read("caa-airspace.geojson"));
const byId = new Map(zones.features.map((f) => [f.properties.id, f]));
const byName = new Map(caa.features.map((f) => [f.properties.name, f]));

describe("bboxAreaKm2 / bboxCenter", () => {
  it("歌劇院(中1)約 0.08 km²、中心在 (120.64, 24.16) 附近", () => {
    const opera = byId.get("中1")!;
    expect(bboxAreaKm2(opera)).toBeGreaterThan(0.05);
    expect(bboxAreaKm2(opera)).toBeLessThan(0.1);
    const [lon, lat] = bboxCenter(opera);
    expect(lon).toBeCloseTo(120.64, 1);
    expect(lat).toBeCloseTo(24.16, 1);
  });

  it("黃區 bbox 約 480 km²,紅區約 88 km²(規格 §1.2 的量測)", () => {
    expect(bboxAreaKm2(byName.get("臺中清泉崗機場200呎以上禁止施放範圍")!)).toBeGreaterThan(400);
    expect(bboxAreaKm2(byName.get("臺中清泉崗機場禁止施放範圍")!)).toBeLessThan(100);
  });
});

describe("zoneHitMeta / airspaceHitMeta", () => {
  it("市府:嚴重度依 restriction,面積依 bbox", () => {
    expect(zoneHitMeta(byId.get("中1")!).severity).toBe(0);
    expect(zoneHitMeta(byId.get("中509-1")!).severity).toBe(1); // event-restricted
  });
  it("民航局:黃區 3、紅區 0", () => {
    expect(airspaceHitMeta(byName.get("臺中清泉崗機場200呎以上禁止施放範圍")!).severity).toBe(3);
    expect(airspaceHitMeta(byName.get("臺中清泉崗機場禁止施放範圍")!).severity).toBe(0);
  });
});

describe("createMapDataIndex 的 meta 查找", () => {
  const index = createMapDataIndex([], [], zones.features, caa.features);
  it("查得到就回 meta,查不到回 null", () => {
    expect(index.zoneMeta("中1")?.severity).toBe(0);
    expect(index.airspaceMeta("臺中清泉崗機場禁止施放範圍")?.severity).toBe(0);
    expect(index.zoneMeta("不存在")).toBeNull();
    expect(index.airspaceMeta("不存在")).toBeNull();
  });
  it("民航局缺席時 airspaceMeta 一律 null", () => {
    expect(createMapDataIndex([], [], zones.features, null).airspaceMeta("臺中清泉崗機場禁止施放範圍")).toBeNull();
  });
});
