import type { LonLat } from "../../core/geo.ts";

interface QueryMarker {
  setLngLat(point: LonLat): unknown;
  remove(): unknown;
}

/** Marker construction is injected by the lazy map engine; importing this module never loads MapLibre. */
export function createQueryGeometry(createMarker: (element: HTMLElement, point: LonLat) => QueryMarker): {
  setPoint(point: LonLat): void;
  clear(): void;
} {
  let marker: QueryMarker | null = null;
  return {
    setPoint(point) {
      if (marker) { marker.setLngLat(point); return; }
      const element = document.createElement("div");
      element.className = "query-point-marker";
      element.textContent = "查詢位置";
      element.setAttribute("role", "img");
      element.setAttribute("aria-label", "查詢位置");
      marker = createMarker(element, point);
    },
    clear() { marker?.remove(); marker = null; },
  };
}

import type { Map as MapLibreMap, GeoJSONSource } from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import type { FlightAreaState } from "../controllers/flightArea.ts";
import { radiusBetween } from "../controllers/flightArea.ts";

/** A dedicated overlay remains visible even when official base layers are hidden. */
export function createAreaGeometry(map: MapLibreMap, createMarker: (element: HTMLElement, point: LonLat) => QueryMarker, onRadius: (radius: string) => void) {
  let center: QueryMarker | null = null;
  let edge: QueryMarker | null = null;
  let state: FlightAreaState | null = null;
  let cleanupDrag: (() => void) | null = null;
  const sourceId = "query-flight-area";
  function endDrag(): void { cleanupDrag?.(); cleanupDrag = null; }
  function ensureSource(): boolean {
    if (map.getSource(sourceId)) return true;
    if (!map.isStyleLoaded()) return false;
    if (!map.getSource(sourceId)) {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "query-area-fill", type: "fill", source: sourceId, filter: ["==", ["get", "kind"], "circle"], paint: { "fill-color": "#445baf", "fill-opacity": 0.06 } });
      map.addLayer({ id: "query-area-boundaries", type: "line", source: sourceId, paint: { "line-color": ["case", ["==", ["get", "kind"], "circle"], "#445baf", "#a24621"], "line-width": 3, "line-opacity": 0.95 } });
    }
    return true;
  }
  const handle = document.createElement("button");
  handle.type = "button"; handle.className = "query-area-edge"; handle.setAttribute("aria-label", "調整圓邊"); handle.title = "拖曳調整圓邊；也可使用半徑欄位";
  handle.textContent = "圓邊";
  handle.addEventListener("click", event => event.stopPropagation());
  handle.addEventListener("pointerdown", event => {
    if (!state?.active || !state.editing || !state.center) return;
    event.preventDefault(); event.stopPropagation(); endDrag();
    const origin: LonLat = [...state.center];
    const handlers = [map.dragPan, map.dragRotate, map.touchZoomRotate];
    const enabled = handlers.map(h => h.isEnabled()); handlers.forEach(h => h.disable());
    handle.setPointerCapture?.(event.pointerId);
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== event.pointerId) return;
      e.preventDefault();
      const box = map.getCanvas().getBoundingClientRect();
      const point = map.unproject([e.clientX - box.left, e.clientY - box.top]);
      onRadius(String(Math.round(radiusBetween(origin, [point.lng, point.lat]) * 10) / 10));
    };
    const up = (e: PointerEvent): void => { if (e.pointerId === event.pointerId) endDrag(); };
    const key = (e: KeyboardEvent): void => { if (e.key === "Escape") endDrag(); };
    window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up); window.addEventListener("keydown", key);
    cleanupDrag = () => {
      if (handle.hasPointerCapture?.(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      handlers.forEach((h, i) => { if (enabled[i]) h.enable(); else h.disable(); });
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); window.removeEventListener("keydown", key);
    };
  });
  function update(next: FlightAreaState): void {
    state = next;
    if (!next.active || !next.editing || !next.center) endDrag();
    const features: Feature[] = next.active ? [
      ...(next.geometry ? [{ ...next.geometry, properties: { kind: "circle" } }] : []),
      ...(next.result ? [...next.result.zones, ...next.result.airspace].map(f => ({ ...f, properties: { kind: "official" } })) : []),
    ] : [];
    if (ensureSource()) (map.getSource(sourceId) as GeoJSONSource).setData({ type: "FeatureCollection", features } as FeatureCollection);
    if (next.active && next.center) {
      if (!center) { const label = document.createElement("div"); label.className = "query-area-center"; label.textContent = "圓心"; center = createMarker(label, next.center); }
      else center.setLngLat(next.center);
    } else { center?.remove(); center = null; }
    const edgePoint = next.geometry?.geometry.coordinates[0]?.[540];
    if (next.active && next.editing && edgePoint) {
      const point: LonLat = [edgePoint[0]!, edgePoint[1]!];
      if (!edge) edge = createMarker(handle, point); else edge.setLngLat(point);
    } else { endDrag(); edge?.remove(); edge = null; }
  }
  const reload = (): void => { if (state) update(state); };
  map.on("style.load", reload);
  map.on("remove", () => { endDrag(); center?.remove(); edge?.remove(); });
  return { update, endDrag };
}
