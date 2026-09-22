import { describe, expect, it } from "vitest";
import type { Map } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import { createAreaGeometry } from "../src/map/layers/queryGeometry.ts";
import { createCircleGeometry } from "../src/core/areaQuery.ts";
import type { FlightAreaState } from "../src/map/controllers/flightArea.ts";
const state: FlightAreaState = { active: true, center: [120.64, 24.16], radius: "300", snapshot: null, result: null, geometry: createCircleGeometry({ center: [120.64, 24.16], radiusM: 300 }), editing: true, busy: false, error: "" };
function setup() {
  let data: FeatureCollection = { type: "FeatureCollection", features: [] };
  const handler = (initial: boolean) => { let enabled = initial; return { isEnabled: () => enabled, enable() { enabled = true; }, disable() { enabled = false; } }; };
  const map = { isStyleLoaded: () => false, getSource: () => ({ setData(next: FeatureCollection) { data = next; } }), on() {}, dragPan: handler(true), dragRotate: handler(false), touchZoomRotate: handler(true) };
  const elements: HTMLElement[] = [];
  const geometry = createAreaGeometry(map as unknown as Map, (element) => { elements.push(element); document.body.append(element); return { setLngLat() {}, remove() { element.remove(); } }; }, () => {});
  return { geometry, map, elements, data: () => data };
}
describe("area geometry", () => {
  it("updates an existing source while its previous data is loading, including clear", () => {
    const h = setup(); h.geometry.update(state); expect(h.data().features).toHaveLength(1);
    h.geometry.update({ ...state, active: false }); expect(h.data().features).toHaveLength(0);
  });
  it.each(["pointerup", "pointercancel", "Escape", "mode", "handle-removal"])("restores each interaction's exact pre-drag state on %s", end => {
    const h = setup(); h.geometry.update(state); const handle = h.elements[1]!;
    handle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    expect(h.map.dragPan.isEnabled()).toBe(false); expect(h.map.touchZoomRotate.isEnabled()).toBe(false);
    if (end === "Escape") window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    else if (end === "mode") h.geometry.update({ ...state, active: false });
    else if (end === "handle-removal") h.geometry.update({ ...state, geometry: null });
    else window.dispatchEvent(new MouseEvent(end));
    expect(h.map.dragPan.isEnabled()).toBe(true); expect(h.map.dragRotate.isEnabled()).toBe(false); expect(h.map.touchZoomRotate.isEnabled()).toBe(true);
    h.geometry.update({ ...state, active: false });
  });
});
