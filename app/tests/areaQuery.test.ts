import { afterEach, describe, expect, it, vi } from "vitest";

const turfMocks = vi.hoisted(() => ({
  intersects: vi.fn(),
  difference: vi.fn(),
  actualIntersects: undefined as ((...args: unknown[]) => unknown) | undefined,
  actualDifference: undefined as ((...args: unknown[]) => unknown) | undefined,
}));

vi.mock("@turf/boolean-intersects", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@turf/boolean-intersects")>();
  turfMocks.actualIntersects = actual.default as (...args: unknown[]) => unknown;
  turfMocks.intersects.mockImplementation(turfMocks.actualIntersects);
  return { ...actual, default: turfMocks.intersects };
});

vi.mock("@turf/difference", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@turf/difference")>();
  turfMocks.actualDifference = actual.default as (...args: unknown[]) => unknown;
  turfMocks.difference.mockImplementation(turfMocks.actualDifference);
  return { ...actual, default: turfMocks.difference };
});

import { createCircleGeometry, queryArea, type CircleSelection } from "../src/core/areaQuery.ts";
import { queryPoint } from "../src/core/pointQuery.ts";
import type { PointQueryData } from "../src/core/pointQuery.ts";
import type { DistrictFeature, OfficialZoneFeature } from "../src/data/schema.ts";

const CENTER: [number, number] = [120.7, 24.2];
const selection: CircleSelection = { center: CENTER, radiusM: 500 };

type FixtureGeometry = OfficialZoneFeature["geometry"];
type FixturePolygon = Extract<FixtureGeometry, { type: "Polygon" }>;

function polygon(rings: [number, number][][]): FixturePolygon {
  return { type: "Polygon", coordinates: rings };
}

function rectangle(west: number, south: number, east: number, north: number): FixturePolygon {
  return polygon([[[west, south], [east, south], [east, north], [west, north], [west, south]]]);
}

function zone(geometry: FixtureGeometry, id = "zone"): OfficialZoneFeature {
  return { type: "Feature", geometry, properties: {
    seqs: [1], id, name: id, district: "fixture", districts: ["fixture"], restriction: "prohibited",
    restrictionText: "fixture", coordSource: "inline", degenerate: false, vertexCount: 5,
  } };
}

function district(geometry: FixtureGeometry, name = "district"): DistrictFeature {
  return { type: "Feature", geometry, properties: { name, code: "66000010", group: "urban" } };
}

function data(overrides: Partial<PointQueryData> = {}): PointQueryData {
  return { zones: [], airspace: [], districts: [cover], ...overrides };
}

const cover = district(rectangle(120.69, 24.19, 120.71, 24.21), "cover");

afterEach(() => {
  turfMocks.intersects.mockReset().mockImplementation(turfMocks.actualIntersects!);
  turfMocks.difference.mockReset().mockImplementation(turfMocks.actualDifference!);
});

describe("createCircleGeometry", () => {
  it("creates the displayed 720-step polygon and keeps max-radius vertices on Turf's spherical radius", () => {
    const radiusM = 10_000;
    const geometry = createCircleGeometry({ center: CENTER, radiusM });
    const ring = geometry.geometry.coordinates[0]!;
    expect(ring).toHaveLength(721);
    expect(ring[0]).toEqual(ring.at(-1));

    const earthRadiusM = 6_371_008.8;
    const haversineM = (position: number[]) => {
      const lon = position[0]!;
      const lat = position[1]!;
      const toRad = Math.PI / 180;
      const dLat = (lat - CENTER[1]) * toRad;
      const dLon = (lon - CENTER[0]) * toRad;
      const a = Math.sin(dLat / 2) ** 2
        + Math.cos(CENTER[1] * toRad) * Math.cos(lat * toRad) * Math.sin(dLon / 2) ** 2;
      return 2 * earthRadiusM * Math.asin(Math.sqrt(a));
    };
    expect(Math.max(...ring.slice(0, -1).map((position) => Math.abs(haversineM(position) - radiusM)))).toBeLessThan(0.01);
    const chordMidpoint = [(ring[0]![0]! + ring[1]![0]!) / 2, (ring[0]![1]! + ring[1]![1]!) / 2];
    expect(radiusM - haversineM(chordMidpoint)).toBeLessThan(0.1);
    expect(radiusM * (1 - Math.cos(Math.PI / 720))).toBeLessThan(0.1);
  });

  it.each([0, -1, 10_001, Number.NaN, Number.POSITIVE_INFINITY])("rejects invalid radius %s", (radiusM) => {
    expect(() => createCircleGeometry({ center: CENTER, radiusM })).toThrow();
  });

  it("accepts an ordinary finite center outside Taichung", () => {
    expect(() => createCircleGeometry({ center: [121.5654, 25.033], radiusM: 500 })).not.toThrow();
    expect(() => createCircleGeometry({ center: [140, 35], radiusM: 10_000 })).not.toThrow();
  });

  it.each([[[181, 0]], [[0, 91]], [[Number.NaN, 24.2]]])("rejects invalid longitude/latitude: %s", (center) => {
    expect(() => createCircleGeometry({ center: center as [number, number], radiusM: 500 })).toThrow();
  });

  it.each([[[179.999, 0]], [[0, 89.999]]])("rejects circles that cross an ambiguous global GeoJSON boundary: %s", (center) => {
    expect(() => createCircleGeometry({ center: center as [number, number], radiusM: 500 })).toThrow(/antimeridian|pole/i);
  });

  it("rejects a high-latitude circle whose generated ring wraps across the antimeridian", () => {
    expect(() => createCircleGeometry({ center: [179.8, 80], radiusM: 10_000 })).toThrow(/antimeridian/i);
  });
});

describe("queryArea geometry hits", () => {
  it("finds a small polygon 200 m east although the center point misses it", () => {
    const island = zone(rectangle(120.7018, 24.19985, 120.7021, 24.20015), "island");
    expect(queryPoint(CENTER, data({ zones: [island] })).zones).toEqual([]);
    expect(queryArea(selection, data({ zones: [island] })).zones).toEqual([island]);
  });

  it("does not hit a polygon when its hole contains the entire circle", () => {
    const donut = zone(polygon([
      [[120.68, 24.18], [120.72, 24.18], [120.72, 24.22], [120.68, 24.22], [120.68, 24.18]],
      [[120.694, 24.194], [120.694, 24.206], [120.706, 24.206], [120.706, 24.194], [120.694, 24.194]],
    ]), "donut");
    expect(queryArea(selection, data({ zones: [donut] })).zones).toEqual([]);
  });

  it("includes partial crossings, exact boundary touches, contained circles, and MultiPolygons", () => {
    const circle = createCircleGeometry(selection);
    const boundary = circle.geometry.coordinates[0]![0]!;
    const touching = zone(rectangle(boundary[0]!, boundary[1]!, boundary[0]! + 0.001, boundary[1]! + 0.001), "touching");
    const crossing = zone(rectangle(120.704, 24.198, 120.706, 24.202), "crossing");
    const containing = zone(rectangle(120.69, 24.19, 120.71, 24.21), "containing");
    const multi = zone({ type: "MultiPolygon", coordinates: [
        [[[120.8, 24.3], [120.81, 24.3], [120.81, 24.31], [120.8, 24.31], [120.8, 24.3]]],
        [[[120.699, 24.199], [120.701, 24.199], [120.701, 24.201], [120.699, 24.201], [120.699, 24.199]]],
      ] }, "multi");
    const zones = [touching, crossing, containing, multi];
    expect(queryArea(selection, data({ zones })).zones).toEqual(zones);
  });
});

describe("queryArea coverage and incomplete results", () => {
  it("uses the geometric union of adjacent districts to cover the whole circle", () => {
    const west = district(rectangle(120.69, 24.19, 120.7, 24.21), "west");
    const east = district(rectangle(120.7, 24.19, 120.71, 24.21), "east");
    expect(queryArea(selection, data({ districts: [west, east] })).coverage).toBe("inside");
  });

  it("classifies partly covered and entirely outside circles", () => {
    const partial = district(rectangle(120.7, 24.19, 120.71, 24.21), "partial");
    const far = district(rectangle(120.8, 24.3, 120.81, 24.31), "far");
    expect(queryArea(selection, data({ districts: [partial] })).coverage).toBe("partial");
    expect(queryArea(selection, data({ districts: [far] })).coverage).toBe("outside");
    expect(queryArea({ center: [121.5654, 25.033], radiusM: 500 }, data()).coverage).toBe("outside");
  });

  it("marks missing CAA and empty districts incomplete instead of reporting empty success", () => {
    const noCaa = queryArea(selection, data({ airspace: null }));
    expect(noCaa.caaAvailable).toBe(false);
    expect(noCaa.complete).toBe(false);
    expect(noCaa.errors).not.toEqual([]);

    const noDistricts = queryArea(selection, data({ districts: [] }));
    expect(noDistricts.coverage).toBe("outside");
    expect(noDistricts.complete).toBe(false);
    expect(noDistricts.errors).not.toEqual([]);
  });

  it("keeps known hits while invalid candidate geometry makes the result incomplete", () => {
    const hit = zone(rectangle(120.699, 24.199, 120.701, 24.201), "known-hit");
    const unclosed = zone(polygon([[[120.699, 24.199], [120.701, 24.199], [120.701, 24.201], [120.699, 24.201]]]), "invalid");
    const result = queryArea(selection, data({ zones: [hit, unclosed] }));
    expect(result.zones).toEqual([hit]);
    expect(result.complete).toBe(false);
    expect(result.errors.some((error) => error.includes("zones"))).toBe(true);
  });

  it("keeps earlier hits and marks incomplete when booleanIntersects throws", () => {
    const first = zone(rectangle(120.699, 24.199, 120.701, 24.201), "first");
    const second = zone(rectangle(120.699, 24.199, 120.701, 24.201), "second");
    turfMocks.intersects
      .mockImplementationOnce(turfMocks.actualIntersects!)
      .mockImplementationOnce(() => { throw new Error("forced intersects failure"); });

    const result = queryArea(selection, data({ zones: [first, second] }));
    expect(result.zones).toEqual([first]);
    expect(result.complete).toBe(false);
    expect(result.errors).toContain("zones[1]: forced intersects failure");
  });

  it("marks incomplete when district difference throws", () => {
    turfMocks.difference.mockImplementationOnce(() => { throw new Error("forced difference failure"); });
    const result = queryArea(selection, data());
    expect(result.coverage).toBe("partial");
    expect(result.complete).toBe(false);
    expect(result.errors).toContain("districts: forced difference failure");
  });
});
