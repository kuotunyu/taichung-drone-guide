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
