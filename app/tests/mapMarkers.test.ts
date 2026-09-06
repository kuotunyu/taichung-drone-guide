// A6 標記互動邏輯測試:假 Map 物件驗證選取/hover/click(理由同 mapInteractions.test.ts——
// 本 session 的 preview 工具因分頁背景化無法完成 WebGL 渲染,見 docs/ACCEPTANCE.md)。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { riskPointCollectionSchema } from "../src/data/schema.ts";
import { bindMarkerClickAndHover, createMarkerSelection } from "../src/map/interactions.ts";
import { applyLevelFilter, MARKERS_LAYER_ID } from "../src/map/layers/markers.ts";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/risk-points.geojson"), "utf-8");
const points = riskPointCollectionSchema.parse(JSON.parse(raw)).features;

function createFakeMap() {
  const featureStates = new Map<string, Record<string, boolean>>();
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  const flyToCalls: unknown[] = [];
  const setFilterCalls: unknown[] = [];
  const canvas = { style: { cursor: "" } };
  return {
    setFeatureState: vi.fn((target: { id: string }, state: Record<string, boolean>) => {
      const existing = featureStates.get(target.id) ?? {};
      featureStates.set(target.id, { ...existing, ...state });
    }),
    flyTo: vi.fn((opts: unknown) => flyToCalls.push(opts)),
    setFilter: vi.fn((_layer: string, filter: unknown) => setFilterCalls.push(filter)),
    getZoom: () => 9,
    on: vi.fn((eventName: string, ...args: unknown[]) => {
      const handler = args[args.length - 1] as (event: unknown) => void;
      const list = listeners.get(eventName) ?? [];
      list.push(handler);
      listeners.set(eventName, list);
    }),
    getCanvas: () => canvas,
    _fire(eventName: string, event: unknown) {
      (listeners.get(eventName) ?? []).forEach((handler) => handler(event));
    },
    _featureStates: featureStates,
    _flyToCalls: flyToCalls,
    _setFilterCalls: setFilterCalls,
  };
}

describe("createMarkerSelection", () => {
  it("select() 設定 selected feature-state 並呼叫 flyTo 至該點座標", () => {
    const map = createFakeMap();
    const selection = createMarkerSelection(map as never, points);
    selection.select("map-001");

    expect(map._featureStates.get("map-001")).toEqual({ selected: true });
    expect(map._flyToCalls).toHaveLength(1);
    const flyOpts = map._flyToCalls[0] as { center: [number, number] };
    expect(flyOpts.center[0]).toBeCloseTo(120.6217, 3);
    expect(flyOpts.center[1]).toBeCloseTo(24.2647, 3);
  });

  it("select(id, {fly:false}) 不呼叫 flyTo", () => {
    const map = createFakeMap();
    const selection = createMarkerSelection(map as never, points);
    selection.select("map-001", { fly: false });
    expect(map._flyToCalls).toHaveLength(0);
  });

  it("切換選取時前一個標記 selected 變 false", () => {
    const map = createFakeMap();
    const selection = createMarkerSelection(map as never, points);
    selection.select("map-001", { fly: false });
    selection.select("map-002", { fly: false });
    expect(map._featureStates.get("map-001")).toEqual({ selected: false });
    expect(map._featureStates.get("map-002")).toEqual({ selected: true });
  });

  it("不存在的 id 不拋錯、不改變狀態", () => {
    const map = createFakeMap();
    const selection = createMarkerSelection(map as never, points);
    expect(() => selection.select("map-999")).not.toThrow();
    expect(map.setFeatureState).not.toHaveBeenCalled();
  });
});

describe("bindMarkerClickAndHover", () => {
  it("click 呼叫 onSelect 且不強制 flyTo(避免打斷使用者視角)", () => {
    const map = createFakeMap();
    const selection = createMarkerSelection(map as never, points);
    const onSelect = vi.fn();
    bindMarkerClickAndHover(map as never, selection, onSelect);

    map._fire("click", { features: [{ properties: { id: "map-005" } }] });

    expect(onSelect).toHaveBeenCalledWith("map-005");
    expect(map._featureStates.get("map-005")).toEqual({ selected: true });
    expect(map._flyToCalls).toHaveLength(0);
  });

  it("hover 設定/清除 hover feature-state", () => {
    const map = createFakeMap();
    const selection = createMarkerSelection(map as never, points);
    bindMarkerClickAndHover(map as never, selection, vi.fn());

    map._fire("mousemove", { features: [{ id: "map-010", properties: {} }] });
    expect(map._featureStates.get("map-010")).toEqual({ hover: true });
    map._fire("mouseleave", {});
    expect(map._featureStates.get("map-010")).toEqual({ hover: false });
  });
});

describe("applyLevelFilter", () => {
  it("all 時清除 filter(setFilter 收到 null)", () => {
    const map = createFakeMap();
    applyLevelFilter(map as never, "all");
    expect(map.setFilter).toHaveBeenCalledWith(MARKERS_LAYER_ID, null);
  });

  it("指定等級時產生對應的 match filter expression", () => {
    const map = createFakeMap();
    applyLevelFilter(map as never, "極高");
    expect(map.setFilter).toHaveBeenCalledWith(MARKERS_LAYER_ID, ["==", ["get", "level"], "極高"]);
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("addMarkersLayer 的圖層契約", { timeout: 20_000 }, () => {
  it("以 id 作為 feature-state 識別鍵註冊 source,並疊一個 circle 圖層", async () => {
    const { addMarkersLayer, MARKERS_LAYER_ID } = await import("../src/map/layers/markers.ts");
    const { MAP_PALETTE } = await import("../src/map/palette.ts");
    const map = { addSource: vi.fn(), addLayer: vi.fn() };
    const collection = riskPointCollectionSchema.parse(JSON.parse(raw));
    addMarkersLayer(map as never, collection, MAP_PALETTE.light);
    expect(map.addSource).toHaveBeenCalledTimes(1);
    expect(map.addSource.mock.calls[0]![1].promoteId).toBe("id");
    expect(map.addLayer).toHaveBeenCalledTimes(1);
    const layer = map.addLayer.mock.calls[0]![0];
    expect(layer.id).toBe(MARKERS_LAYER_ID);
    expect(layer.type).toBe("circle");
  });
});
