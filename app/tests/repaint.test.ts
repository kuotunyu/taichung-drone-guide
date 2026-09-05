// 主題重繪必須用各層匯出的常數,不能用字串字面值——層 id 改名時字面值會靜默失效。
import { describe, expect, it, vi } from "vitest";
import { paletteFor } from "../src/map/palette.ts";
import { repaintAllLayers } from "../src/map/layers/repaint.ts";
import { DISTRICTS_FILL_LAYER_ID, DISTRICTS_LABEL_LAYER_ID } from "../src/map/layers/districts.ts";
import { OFFICIAL_ZONES_FILL_LAYER_ID, OFFICIAL_ZONES_LINE_LAYER_ID } from "../src/map/layers/officialZones.ts";
import { MARKERS_LAYER_ID } from "../src/map/layers/markers.ts";
import { GPS_MARKER_LAYER_ID } from "../src/map/layers/gpsMarker.ts";
import { CAA_AIRSPACE_FILL_LAYER_ID, CAA_AIRSPACE_LINE_LAYER_ID } from "../src/map/layers/caaAirspace.ts";

function fakeMap(existing: string[]) {
  return {
    getLayer: vi.fn((id: string) => (existing.includes(id) ? { id } : undefined)),
    setPaintProperty: vi.fn(),
  };
}

const ALL = [
  DISTRICTS_FILL_LAYER_ID,
  DISTRICTS_LABEL_LAYER_ID,
  OFFICIAL_ZONES_FILL_LAYER_ID,
  OFFICIAL_ZONES_LINE_LAYER_ID,
  MARKERS_LAYER_ID,
  GPS_MARKER_LAYER_ID,
  CAA_AIRSPACE_FILL_LAYER_ID,
  CAA_AIRSPACE_LINE_LAYER_ID,
];

describe("repaintAllLayers", () => {
  it("深色主題:每一層都以深色色票重設 paint 屬性", () => {
    const map = fakeMap(ALL);
    const palette = paletteFor("dark");
    repaintAllLayers(map as never, palette);
    const calls = map.setPaintProperty.mock.calls as [string, string, unknown][];
    const touched = new Set(calls.map((c) => c[0]));
    for (const id of [
      DISTRICTS_FILL_LAYER_ID,
      DISTRICTS_LABEL_LAYER_ID,
      OFFICIAL_ZONES_FILL_LAYER_ID,
      MARKERS_LAYER_ID,
      GPS_MARKER_LAYER_ID,
      CAA_AIRSPACE_FILL_LAYER_ID,
    ]) {
      expect(touched.has(id), id).toBe(true);
    }
    const label = calls.find((c) => c[0] === DISTRICTS_LABEL_LAYER_ID && c[1] === "text-color");
    expect(label?.[2]).toBe(palette.district.label);
    const gps = calls.find((c) => c[0] === GPS_MARKER_LAYER_ID && c[1] === "circle-color");
    expect(gps?.[2]).toBe(palette.gps.fill);
  });

  it("民航局圖層不存在時跳過它,其餘照常", () => {
    const map = fakeMap(ALL.filter((id) => !id.startsWith("caa-")));
    repaintAllLayers(map as never, paletteFor("light"));
    const touched = new Set((map.setPaintProperty.mock.calls as [string][]).map((c) => c[0]));
    expect(touched.has(CAA_AIRSPACE_FILL_LAYER_ID)).toBe(false);
    expect(touched.has(OFFICIAL_ZONES_FILL_LAYER_ID)).toBe(true);
  });
});
