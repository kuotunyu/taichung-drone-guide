import { createCircleGeometry, type AreaQueryResult, type CircleSelection } from "../../core/areaQuery.ts";
import type { Feature, Polygon } from "geojson";
import type { LonLat } from "../../core/geo.ts";

export interface FlightAreaSnapshot { circle: CircleSelection; result: AreaQueryResult; queriedAt: string }
export interface FlightAreaState {
  active: boolean; center: LonLat | null; radius: string; snapshot: FlightAreaSnapshot | null;
  result: AreaQueryResult | null; geometry: Feature<Polygon> | null; busy: boolean; editing: boolean; error: string;
}
/** Spherical distance in meters, matching the circle engine's Earth radius. */
export function radiusBetween(a: LonLat, b: LonLat): number {
  const radians = Math.PI / 180;
  const h = Math.sin((b[1] - a[1]) * radians / 2) ** 2 + Math.cos(a[1] * radians) * Math.cos(b[1] * radians) * Math.sin((b[0] - a[0]) * radians / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function createFlightArea(deps: { analyze(c: CircleSelection): Promise<AreaQueryResult>; render(s: FlightAreaState): void; now(): string }) {
  const empty = (): FlightAreaState => ({ active: false, center: null, radius: "", snapshot: null, result: null, geometry: null, busy: false, editing: true, error: "" });
  let state = empty();
  let revision = 0;
  const render = (): void => deps.render({ ...state });
  const invalidate = (): void => { revision++; state.busy = false; };
  function validate(): CircleSelection | null {
    state.geometry = null;
    if (!state.center) { state.error = "請先在地圖點選圓心，或使用地圖中心。"; return null; }
    const radiusM = Number(state.radius);
    if (!state.radius.trim() || !Number.isFinite(radiusM) || radiusM < 1 || radiusM > 10000) {
      state.error = "半徑請輸入 1–10000 公尺的有限數值。"; return null;
    }
    const circle: CircleSelection = { center: [...state.center], radiusM };
    try { state.geometry = createCircleGeometry(circle); state.error = ""; return circle; }
    catch { state.error = "無法繪製此範圍，請調整圓心或縮小半徑。"; return null; }
  }
  function change(): void { invalidate(); state.editing = true; state.result = null; validate(); render(); }
  const controller = {
    isActive: () => state.active,
    enter() { invalidate(); state = { ...empty(), active: true }; render(); },
    leave() { invalidate(); state = empty(); render(); },
    clear() { invalidate(); state = { ...empty(), active: state.active }; render(); },
    redraw() { invalidate(); state = { ...empty(), active: state.active, snapshot: state.snapshot }; render(); },
    edit() { invalidate(); state.editing = true; state.result = null; render(); },
    cancel() {
      invalidate();
      const snapshot = state.snapshot;
      state = snapshot
        ? { ...state, center: [...snapshot.circle.center], radius: String(snapshot.circle.radiusM), result: snapshot.result, geometry: snapshot.result.geometry, editing: false, error: "" }
        : { ...empty(), active: state.active };
      render();
    },
    setCenter(point: LonLat) { if (!state.active) return; state.center = [...point]; change(); if (!state.radius) { state.error = ""; render(); } },
    setRadius(radius: string) { if (!state.active) return; state.radius = radius; change(); },
    consumeClick(point: LonLat) {
      if (!state.active) return false;
      if (state.editing) {
        if (!state.center) controller.setCenter(point);
        else if (!state.radius) controller.setRadius(String(Math.round(radiusBetween(state.center, point) * 10) / 10));
      }
      return true;
    },
    async analyze() {
      if (!state.active) return;
      invalidate(); const token = revision; const circle = validate();
      if (!circle) { render(); return; }
      state.busy = true; state.result = null; render();
      try {
        const result = await deps.analyze(circle);
        if (token !== revision || !state.active) return;
        state.snapshot = { circle, result, queriedAt: deps.now() };
        state.result = result; state.geometry = result.geometry; state.editing = false;
      } catch {
        if (token !== revision || !state.active) return;
        state.error = "無法完成範圍分析，請縮小範圍後重試，並至官方地圖確認。";
      }
      if (token === revision) { state.busy = false; render(); }
    },
  };
  render();
  return controller;
}
