import booleanIntersects from "@turf/boolean-intersects";
import circle from "@turf/circle";
import difference from "@turf/difference";
import type { Feature, MultiPolygon, Polygon, Position } from "geojson";
import type { LonLat } from "./geo.ts";
import type { PointQueryData } from "./pointQuery.ts";

export interface CircleSelection {
  center: LonLat;
  radiusM: number;
}

export type AreaCoverage = "inside" | "partial" | "outside";

export interface AreaQueryResult {
  circle: CircleSelection;
  geometry: Feature<Polygon>;
  zones: PointQueryData["zones"];
  airspace: NonNullable<PointQueryData["airspace"]>;
  coverage: AreaCoverage;
  caaAvailable: boolean;
  complete: boolean;
  errors: string[];
}

type PolygonalFeature = Feature<Polygon | MultiPolygon>;
type Bounds = [number, number, number, number];

function assertCircle(circleSelection: CircleSelection): void {
  const [lon, lat] = circleSelection.center;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) throw new RangeError("Circle center must be finite");
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) throw new RangeError("Circle center is outside valid longitude/latitude bounds");
  if (!Number.isFinite(circleSelection.radiusM) || circleSelection.radiusM < 1 || circleSelection.radiusM > 10_000) {
    throw new RangeError("Circle radius must be between 1 and 10000 meters");
  }
  const angularRadiusDegrees = circleSelection.radiusM / 6_371_008.8 * 180 / Math.PI;
  if (90 - Math.abs(lat) <= angularRadiusDegrees) throw new RangeError("Circle cannot cross a geographic pole");
}

function assertNoAntimeridianWrap(geometry: Feature<Polygon>): void {
  const ring = geometry.geometry.coordinates[0]!;
  if (ring.some((position) => position[0]! < -180 || position[0]! > 180)) {
    throw new RangeError("Circle cannot cross the GeoJSON antimeridian");
  }
  for (let index = 1; index < ring.length; index += 1) {
    if (Math.abs(ring[index]![0]! - ring[index - 1]![0]!) > 180) {
      throw new RangeError("Circle cannot cross the GeoJSON antimeridian");
    }
  }
}

function ringsOf(feature: PolygonalFeature): Position[][] {
  const geometry = feature.geometry;
  if (!geometry || (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon")) {
    throw new TypeError("Expected Polygon or MultiPolygon geometry");
  }
  return geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
}

function validateFeature(feature: PolygonalFeature): void {
  const rings = ringsOf(feature);
  if (rings.length === 0) throw new TypeError("Polygon geometry has no rings");
  for (const ring of rings) {
    if (ring.length < 4) throw new TypeError("Polygon ring must contain at least four positions");
    for (const position of ring) {
      if (position.length < 2 || !Number.isFinite(position[0]) || !Number.isFinite(position[1])) {
        throw new TypeError("Polygon positions must contain finite longitude and latitude");
      }
    }
    const first = ring[0]!;
    const last = ring.at(-1)!;
    if (first[0] !== last[0] || first[1] !== last[1]) throw new TypeError("Polygon ring must be closed");
  }
}

function boundsOf(feature: PolygonalFeature): Bounds {
  const positions = ringsOf(feature).flat();
  return positions.reduce<Bounds>(
    (bounds, position) => [
      Math.min(bounds[0], position[0]!),
      Math.min(bounds[1], position[1]!),
      Math.max(bounds[2], position[0]!),
      Math.max(bounds[3], position[1]!),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
}

function boundsIntersect(left: Bounds, right: Bounds): boolean {
  return left[0] <= right[2] && left[2] >= right[0] && left[1] <= right[3] && left[3] >= right[1];
}

function intersecting<T extends PolygonalFeature>(
  label: string,
  circleGeometry: Feature<Polygon>,
  candidates: T[],
  errors: string[],
): T[] {
  const circleBounds = boundsOf(circleGeometry);
  const hits: T[] = [];
  candidates.forEach((candidate, index) => {
    try {
      validateFeature(candidate);
      if (boundsIntersect(circleBounds, boundsOf(candidate)) && booleanIntersects(circleGeometry, candidate)) {
        hits.push(candidate);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      errors.push(`${label}[${index}]: ${detail}`);
    }
  });
  return hits;
}

/**
 * Circles that cross a pole or the antimeridian are rejected because ordinary
 * Polygon coordinates are ambiguous there. Turf constructs the polygon on a
 * spherical Earth model. The 720-step chord
 * approximation deviates radially by at most r*(1-cos(pi/720)), under 0.10 m
 * at the accepted 10 km maximum. Source geometry accuracy is separate from
 * that approximation; near-boundary decisions must be checked on official maps.
 *
 * @see https://turfjs.org/docs/api/circle
 */
export function createCircleGeometry(circleSelection: CircleSelection): Feature<Polygon> {
  assertCircle(circleSelection);
  const geometry = circle(circleSelection.center, circleSelection.radiusM, { units: "meters", steps: 720 });
  assertNoAntimeridianWrap(geometry);
  return geometry;
}

/**
 * Finds every official polygon that intersects or touches the exact circle
 * returned for display, then measures municipal coverage by subtracting all
 * intersecting districts from that circle.
 *
 * @see https://turfjs.org/docs/api/booleanIntersects
 * @see https://turfjs.org/docs/api/difference
 */
export function queryArea(circleSelection: CircleSelection, data: PointQueryData): AreaQueryResult {
  const geometry = createCircleGeometry(circleSelection);
  const errors: string[] = [];
  const zones = intersecting("zones", geometry, data.zones, errors);
  const caaAvailable = data.airspace !== null;
  const airspace = intersecting("airspace", geometry, data.airspace ?? [], errors);
  const districtHits = intersecting("districts", geometry, data.districts, errors);

  if (!caaAvailable) errors.push("airspace: CAA data unavailable");
  if (data.districts.length === 0) errors.push("districts: no coverage data");

  let coverage: AreaCoverage = districtHits.length > 0 ? "partial" : "outside";
  if (districtHits.length > 0) {
    try {
      const remainder = difference({ type: "FeatureCollection", features: [geometry, ...districtHits] });
      if (remainder === null) coverage = "inside";
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      errors.push(`districts: ${detail}`);
    }
  }

  return {
    circle: circleSelection,
    geometry,
    zones,
    airspace,
    coverage,
    caaAvailable,
    complete: errors.length === 0,
    errors,
  };
}
