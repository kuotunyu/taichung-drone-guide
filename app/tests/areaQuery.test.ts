import { describe, expect, it } from "vitest";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import { createCircleGeometry, queryArea, type CircleSelection } from "../src/core/areaQuery.ts";
import { queryPoint } from "../src/core/pointQuery.ts";

const CENTER: [number, number] = [120.7, 24.2];
const selection: CircleSelection = { center: CENTER, radiusM: 500 };

function polygon(rings: number[][][], id = "fixture"): Feature<Polygon> {
  return { type: "Feature", properties: { id, name: id }, geometry: { type: "Polygon", coordinates: rings } };
}

function rectangle(west: number, south: number, east: number, north: number, id = "fixture"): Feature<Polygon> {
  return polygon([[[west, south], [east, south], [east, north], [west, north], [west, south]]], id);
}

const cover = rectangle(120.69, 24.19, 120.71, 24.21, "cover");
const emptyData = { zones: [], airspace: [], districts: [cover] };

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

  it.each([[[179.999, 0]], [[0, 89.999]], [[121.6, 25]]])("rejects centers outside the supported Taichung service extent: %s", (center) => {
    expect(() => createCircleGeometry({ center: center as [number, number], radiusM: 500 })).toThrow(/Taichung/);
  });
});

describe("queryArea geometry hits", () => {
  it("finds a small polygon 200 m east although the center point misses it", () => {
    const island = rectangle(120.7018, 24.19985, 120.7021, 24.20015, "island");
    expect(queryPoint(CENTER, { zones: [island], airspace: [], districts: [cover] } as never).zones).toEqual([]);
    expect(queryArea(selection, { zones: [island], airspace: [], districts: [cover] } as never).zones).toEqual([island]);
  });

  it("does not hit a polygon when its hole contains the entire circle", () => {
    const donut = polygon([
      [[120.68, 24.18], [120.72, 24.18], [120.72, 24.22], [120.68, 24.22], [120.68, 24.18]],
      [[120.694, 24.194], [120.694, 24.206], [120.706, 24.206], [120.706, 24.194], [120.694, 24.194]],
    ], "donut");
    expect(queryArea(selection, { zones: [donut], airspace: [], districts: [cover] } as never).zones).toEqual([]);
  });

  it("includes partial crossings, exact boundary touches, contained circles, and MultiPolygons", () => {
    const circle = createCircleGeometry(selection);
    const boundary = circle.geometry.coordinates[0]![0]!;
    const touching = rectangle(boundary[0]!, boundary[1]!, boundary[0]! + 0.001, boundary[1]! + 0.001, "touching");
    const crossing = rectangle(120.704, 24.198, 120.706, 24.202, "crossing");
    const containing = rectangle(120.69, 24.19, 120.71, 24.21, "containing");
    const multi: Feature<MultiPolygon> = {
      type: "Feature",
      properties: { id: "multi", name: "multi" },
      geometry: { type: "MultiPolygon", coordinates: [
        [[[120.8, 24.3], [120.81, 24.3], [120.81, 24.31], [120.8, 24.31], [120.8, 24.3]]],
        [[[120.699, 24.199], [120.701, 24.199], [120.701, 24.201], [120.699, 24.201], [120.699, 24.199]]],
      ] },
    };
    const zones = [touching, crossing, containing, multi] as never;
    expect(queryArea(selection, { ...emptyData, zones } as never).zones).toEqual(zones);
  });
});

describe("queryArea coverage and incomplete results", () => {
  it("uses the geometric union of adjacent districts to cover the whole circle", () => {
    const west = rectangle(120.69, 24.19, 120.7, 24.21, "west");
    const east = rectangle(120.7, 24.19, 120.71, 24.21, "east");
    expect(queryArea(selection, { zones: [], airspace: [], districts: [west, east] } as never).coverage).toBe("inside");
  });

  it("classifies partly covered and entirely outside circles", () => {
    const partial = rectangle(120.7, 24.19, 120.71, 24.21, "partial");
    const far = rectangle(120.8, 24.3, 120.81, 24.31, "far");
    expect(queryArea(selection, { zones: [], airspace: [], districts: [partial] } as never).coverage).toBe("partial");
    expect(queryArea(selection, { zones: [], airspace: [], districts: [far] } as never).coverage).toBe("outside");
  });

  it("marks missing CAA and empty districts incomplete instead of reporting empty success", () => {
    const noCaa = queryArea(selection, { zones: [], airspace: null, districts: [cover] } as never);
    expect(noCaa.caaAvailable).toBe(false);
    expect(noCaa.complete).toBe(false);
    expect(noCaa.errors).not.toEqual([]);

    const noDistricts = queryArea(selection, { zones: [], airspace: [], districts: [] } as never);
    expect(noDistricts.coverage).toBe("outside");
    expect(noDistricts.complete).toBe(false);
    expect(noDistricts.errors).not.toEqual([]);
  });

  it("keeps known hits while invalid candidate geometry makes the result incomplete", () => {
    const hit = rectangle(120.699, 24.199, 120.701, 24.201, "known-hit");
    const unclosed = polygon([[[120.699, 24.199], [120.701, 24.199], [120.701, 24.201], [120.699, 24.201]]], "invalid");
    const result = queryArea(selection, { zones: [hit, unclosed], airspace: [], districts: [cover] } as never);
    expect(result.zones).toEqual([hit]);
    expect(result.complete).toBe(false);
    expect(result.errors.some((error) => error.includes("zones"))).toBe(true);
  });
});
