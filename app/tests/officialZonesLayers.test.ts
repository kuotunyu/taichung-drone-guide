// map/layers/officialZones.ts:市府 514 個場域的圖層契約(計畫 18 §6 減噪版)。
// 實測交付資料(2026-09-06):514 個圖徵,bbox 面積中位數 0.020 km²,70% 小於 0.1 km²,
// 只有 20 個 >= 5 km²(全是國道 / 台鐵 / 高鐵 / 快速道路那類走廊)。全市縮放層級把 494 個
// 小場域全部畫成 polygon + 1px 邊只是紅色噪點,所以 zoom < 12 改畫 centroid 的點。
import { describe, expect, it, vi } from "vitest";
import { paletteFor } from "../src/map/palette.ts";
import {
  addOfficialZonesLayers,
  LARGE_ZONE_KM2,
  OFFICIAL_ZONE_LAYER_IDS,
  OFFICIAL_ZONES_DOTS_LAYER_ID,
  OFFICIAL_ZONES_DOTS_SOURCE_ID,
  OFFICIAL_ZONES_FILL_LAYER_ID,
  OFFICIAL_ZONES_LARGE_FILL_LAYER_ID,
  OFFICIAL_ZONES_LARGE_LINE_LAYER_ID,
  OFFICIAL_ZONES_LINE_LAYER_ID,
  OFFICIAL_ZONES_SOURCE_ID,
  withZoneAreas,
  ZONE_DETAIL_MINZOOM,
} from "../src/map/layers/officialZones.ts";

const palette = paletteFor("light");

interface LayerSpec {
  id: string;
  type: string;
  source: string;
  minzoom?: number;
  maxzoom?: number;
  filter?: unknown;
  paint: Record<string, unknown>;
}

const RESTRICTION_COLOR_MATCH = [
  "match",
  ["get", "restriction"],
  "prohibited",
  palette.official.prohibited,
  "altitude",
  palette.official.altitude,
  "conditional",
  palette.official.conditional,
  "event-restricted",
  palette.official.eventRestricted,
  palette.official.other,
];

const square = (id: string, size: number) => ({
  type: "Feature",
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [120.5, 24.1],
        [120.5 + size, 24.1],
        [120.5 + size, 24.1 + size],
        [120.5, 24.1 + size],
        [120.5, 24.1],
      ],
    ],
  },
  properties: { id, restriction: "prohibited" },
});
// 0.001° ≈ 0.011 km²(小);0.05° ≈ 28 km²(大)
const data = { type: "FeatureCollection", features: [square("小", 0.001), square("大", 0.05)] } as never;

function createFakeMap() {
  return { addSource: vi.fn(), addLayer: vi.fn() };
}
function build(): LayerSpec[] {
  const map = createFakeMap();
  addOfficialZonesLayers(map as never, data, palette);
  return map.addLayer.mock.calls.map((call) => call[0] as LayerSpec);
}

describe("withZoneAreas", () => {
  it("每筆 properties 補 areaKm2;centroid 集合是 Point,帶 id / restriction / areaKm2", () => {
    const { zones, centroids } = withZoneAreas(data);
    const small = zones.features[0]!.properties as { areaKm2: number };
    const large = zones.features[1]!.properties as { areaKm2: number };
    expect(small.areaKm2).toBeLessThan(LARGE_ZONE_KM2);
    expect(large.areaKm2).toBeGreaterThan(LARGE_ZONE_KM2);
    expect(centroids.features).toHaveLength(2);
    expect(centroids.features[0]!.geometry.type).toBe("Point");
    expect(centroids.features[0]!.properties).toMatchObject({ id: "小", restriction: "prohibited" });
  });
});

describe("addOfficialZonesLayers", () => {
  it("註冊兩個 source:polygon(promoteId id)與 centroid 點(promoteId id)", () => {
    const map = createFakeMap();
    addOfficialZonesLayers(map as never, data, palette);
    expect(map.addSource.mock.calls.map((c) => c[0])).toEqual([
      OFFICIAL_ZONES_SOURCE_ID,
      OFFICIAL_ZONES_DOTS_SOURCE_ID,
    ]);
    expect(map.addSource.mock.calls[0]![1]).toMatchObject({ type: "geojson", promoteId: "id" });
    expect(map.addSource.mock.calls[1]![1]).toMatchObject({ type: "geojson", promoteId: "id" });
  });

  it("五個圖層依序:fill、line(minzoom 12)、large-fill、large-line(maxzoom 12,只畫 >=5 km²)、dots(maxzoom 12,只畫 <5 km²)", () => {
    const layers = build();
    expect(layers.map((l) => l.id)).toEqual([...OFFICIAL_ZONE_LAYER_IDS]);
    expect(layers.map((l) => l.type)).toEqual(["fill", "line", "fill", "line", "circle"]);
    expect(layers[0]!.minzoom).toBe(ZONE_DETAIL_MINZOOM);
    expect(layers[1]!.minzoom).toBe(ZONE_DETAIL_MINZOOM);
    expect(layers[2]!.maxzoom).toBe(ZONE_DETAIL_MINZOOM);
    expect(layers[2]!.filter).toEqual([">=", ["get", "areaKm2"], LARGE_ZONE_KM2]);
    expect(layers[3]!.maxzoom).toBe(ZONE_DETAIL_MINZOOM);
    expect(layers[4]!.maxzoom).toBe(ZONE_DETAIL_MINZOOM);
    expect(layers[4]!.filter).toEqual(["<", ["get", "areaKm2"], LARGE_ZONE_KM2]);
    expect(layers[4]!.source).toBe(OFFICIAL_ZONES_DOTS_SOURCE_ID);
    expect([
      OFFICIAL_ZONES_FILL_LAYER_ID,
      OFFICIAL_ZONES_LINE_LAYER_ID,
      OFFICIAL_ZONES_LARGE_FILL_LAYER_ID,
      OFFICIAL_ZONES_LARGE_LINE_LAYER_ID,
    ]).toEqual(layers.slice(0, 4).map((l) => l.id));
    expect(OFFICIAL_ZONES_DOTS_LAYER_ID).toBe(layers[4]!.id);
  });

  it("色票:五類法律分類各自上色,fill / line / dots 用同一組", () => {
    const layers = build();
    expect(layers[0]!.paint["fill-color"]).toEqual(RESTRICTION_COLOR_MATCH);
    expect(layers[1]!.paint["line-color"]).toEqual(RESTRICTION_COLOR_MATCH);
    expect(layers[4]!.paint["circle-color"]).toEqual(RESTRICTION_COLOR_MATCH);
  });

  it("透明度三態(減噪):selected 0.32 / hover 0.2 / 平常 0.12;線寬 selected 2 / 平常 1;點半徑 5 / 4 / 3", () => {
    const layers = build();
    const selected = ["boolean", ["feature-state", "selected"], false];
    const hover = ["boolean", ["feature-state", "hover"], false];
    expect(layers[0]!.paint["fill-opacity"]).toEqual(["case", selected, 0.32, hover, 0.2, 0.12]);
    expect(layers[2]!.paint["fill-opacity"]).toEqual(["case", selected, 0.32, hover, 0.2, 0.12]);
    expect(layers[1]!.paint["line-width"]).toEqual(["case", selected, 2, 1]);
    expect(layers[4]!.paint["circle-radius"]).toEqual(["case", selected, 5, hover, 4, 3]);
  });
});
