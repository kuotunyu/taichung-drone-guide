import { describe, expect, it } from "vitest";
import { createFlightArea, type FlightAreaState } from "../src/map/controllers/flightArea.ts";
import { createCircleGeometry, type AreaQueryResult, type CircleSelection } from "../src/core/areaQuery.ts";

const circle: CircleSelection = { center: [120.64, 24.16], radiusM: 300 };
const result = (c = circle): AreaQueryResult => ({ circle: c, geometry: createCircleGeometry(c), zones: [], airspace: [], coverage: "inside", caaAvailable: true, complete: true, errors: [] });
function setup(analyze: (circle: CircleSelection) => Promise<AreaQueryResult> = async c => result(c)) {
  let state: FlightAreaState;
  const controller = createFlightArea({ analyze, render: s => { state = s; }, now: () => "2026-09-22T00:00:00Z" });
  return { controller, get state() { return state!; } };
}
function draft(controller: ReturnType<typeof createFlightArea>) { controller.enter(); controller.setCenter(circle.center); controller.setRadius("300"); }
describe("flight area state", () => {
  it("enters empty and requires an explicit radius and analysis", async () => {
    const h = setup(); h.controller.enter();
    expect(h.state.active).toBe(true); expect(h.state.center).toBeNull(); expect(h.state.snapshot).toBeNull();
    h.controller.setCenter(circle.center); await h.controller.analyze();
    expect(h.state.error).toContain("1–10000"); expect(h.state.snapshot).toBeNull();
  });
  it("stores the exact analysed geometry and time; edit hides old result and cancel restores it", async () => {
    const h = setup(); draft(h.controller); await h.controller.analyze();
    expect(h.state.snapshot?.circle).toEqual(circle); expect(h.state.snapshot?.queriedAt).toBe("2026-09-22T00:00:00Z");
    h.controller.edit(); h.controller.setRadius("450"); expect(h.state.result).toBeNull();
    h.controller.cancel(); expect(h.state.radius).toBe("300"); expect(h.state.result?.circle).toEqual(circle);
  });
  it.each(["0", "-1", "10001", "NaN", "Infinity", ""])("rejects invalid radius %s without analysing", async radius => {
    let calls = 0; const h = setup(async c => { calls++; return result(c); }); draft(h.controller);
    h.controller.setRadius(radius); await h.controller.analyze(); expect(calls).toBe(0); expect(h.state.error).toContain("1–10000");
  });
  it.each(["clear", "redraw", "leave", "cancel"] as const)("%s invalidates a late result", async action => {
    let resolve!: (r: AreaQueryResult) => void; const h = setup(() => new Promise(r => { resolve = r; })); draft(h.controller);
    const pending = h.controller.analyze(); h.controller[action](); resolve(result()); await pending;
    expect(h.state.result).toBeNull(); expect(h.state.busy).toBe(false);
  });
  it("a changed radius invalidates an in-flight result", async () => {
    let resolve!: (r: AreaQueryResult) => void; const h = setup(() => new Promise(r => { resolve = r; })); draft(h.controller);
    const pending = h.controller.analyze(); h.controller.setRadius("500"); resolve(result()); await pending;
    expect(h.state.result).toBeNull(); expect(h.state.radius).toBe("500");
  });
  it("reports thrown geometry/query failures without a false no-hit result", async () => {
    const h = setup(async () => { throw Error("topology"); }); draft(h.controller); await h.controller.analyze();
    expect(h.state.error).toContain("無法完成"); expect(h.state.result).toBeNull();
    h.controller.setCenter([180, 0]); h.controller.setRadius("1000"); expect(h.state.error).toContain("無法繪製");
  });
  it("consumes only circle clicks, sets center then edge, and leaves analysed circles unchanged", async () => {
    const h = setup(); expect(h.controller.consumeClick(circle.center)).toBe(false); h.controller.enter();
    expect(h.controller.consumeClick(circle.center)).toBe(true); expect(h.state.radius).toBe("");
    h.controller.consumeClick([120.641, 24.16]); expect(Number(h.state.radius)).toBeGreaterThan(100);
    await h.controller.analyze(); const prior = h.state.radius; h.controller.consumeClick([120.65, 24.16]); expect(h.state.radius).toBe(prior);
  });
});
