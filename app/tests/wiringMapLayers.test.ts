// 五個圖層的加入順序與主題重繪。順序有意義:行政區在最底、官方場域疊上去、
// 民航局與教學標記再上面、GPS 標記最上(要看得到自己站在哪)。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  caaAirspaceCollectionSchema,
  districtCollectionSchema,
  officialZoneCollectionSchema,
  riskPointCollectionSchema,
} from "../src/data/schema.ts";
import { MAP_PALETTE } from "../src/map/palette.ts";
import { addAllMapLayers } from "../src/map/wiring/mapLayers.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => JSON.parse(readFileSync(resolve(here, "../public/data", name), "utf-8"));
const deps = {
  districts: districtCollectionSchema.parse(read("districts.geojson")),
  zones: officialZoneCollectionSchema.parse(read("no-fly-zones.geojson")),
  points: riskPointCollectionSchema.parse(read("risk-points.geojson")),
  caa: caaAirspaceCollectionSchema.parse(read("caa-airspace.geojson")),
};

function fakeMap() {
  return {
    addSource: vi.fn(),
    addLayer: vi.fn(),
    getLayer: vi.fn(() => ({})),
    setPaintProperty: vi.fn(),
  };
}

describe("addAllMapLayers", () => {
  it("民航局圖層存在時,六個 source 都註冊(市府場域含 centroid 點層)", () => {
    const map = fakeMap();
    addAllMapLayers(map as never, MAP_PALETTE.light, deps);
    const sourceIds = map.addSource.mock.calls.map((c) => c[0]);
    expect(sourceIds).toEqual([
      "districts",
      "official-zones",
      "official-zones-centroids",
      "caa-airspace",
      "risk-points",
      "gps-query-point",
    ]);
  });

  it("民航局圖層缺席時跳過它,其餘五個照常(加值資訊取不到不能拖垮地圖)", () => {
    const map = fakeMap();
    addAllMapLayers(map as never, MAP_PALETTE.light, { ...deps, caa: null });
    const sourceIds = map.addSource.mock.calls.map((c) => c[0]);
    expect(sourceIds).toEqual([
      "districts",
      "official-zones",
      "official-zones-centroids",
      "risk-points",
      "gps-query-point",
    ]);
  });

  it("回傳的函式用來換主題:會對圖層重設 paint 屬性", () => {
    const map = fakeMap();
    const repaint = addAllMapLayers(map as never, MAP_PALETTE.light, deps);
    map.setPaintProperty.mockClear();
    repaint("dark");
    expect(map.setPaintProperty).toHaveBeenCalled();
  });
});
