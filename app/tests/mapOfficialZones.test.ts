// A7 官方場域互動邏輯測試:假 Map 物件(理由同 mapInteractions.test.ts/mapMarkers.test.ts——
// 本 session 的 preview 工具因分頁背景化無法完成 WebGL 渲染)。用真實 no-fly-zones.geojson
// (512 features)驗證選取/hover/click/fitBounds,而非手造假資料,避免遺漏真實資料的邊界情況
// (如高速公路聯合場域的 MultiPolygon 幾何)。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { officialZoneCollectionSchema } from "../src/data/schema.ts";
import { bindOfficialZoneClickAndHover, createOfficialZoneSelection } from "../src/map/interactions.ts";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/no-fly-zones.geojson"), "utf-8");
const zones = officialZoneCollectionSchema.parse(JSON.parse(raw)).features;

function createFakeMap() {
  const featureStates = new Map<string, Record<string, boolean>>();
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  const fitBoundsCalls: unknown[] = [];
  const canvas = { style: { cursor: "" } };
  return {
    setFeatureState: vi.fn((target: { id: string }, state: Record<string, boolean>) => {
      const existing = featureStates.get(target.id) ?? {};
      featureStates.set(target.id, { ...existing, ...state });
    }),
    fitBounds: vi.fn((bounds: unknown) => {
      fitBoundsCalls.push(bounds);
    }),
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
    _fitBoundsCalls: fitBoundsCalls,
  };
}

describe("createOfficialZoneSelection", () => {
  it("select() 對真實場域(Polygon)設定 selected feature-state 並呼叫 fitBounds", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    selection.select("中1");

    expect(map._featureStates.get("中1")).toEqual({ selected: true });
    expect(map._fitBoundsCalls).toHaveLength(1);
    const bounds = map._fitBoundsCalls[0] as [[number, number], [number, number]];
    expect(bounds[0][0]).toBeLessThan(bounds[1][0]);
    expect(bounds[0][1]).toBeLessThan(bounds[1][1]);
  });

  it("select() 對聯合場域(MultiPolygon,高速公路兩側範圍 6-9)也能算出有效 bounds", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    const grouped = zones.find((f) => f.properties.seqs.length > 1);
    expect(grouped).toBeDefined();
    selection.select(grouped!.properties.id);

    expect(map._fitBoundsCalls).toHaveLength(1);
    const bounds = map._fitBoundsCalls[0] as [[number, number], [number, number]];
    expect(Number.isFinite(bounds[0][0])).toBe(true);
    expect(bounds[0][0]).toBeLessThan(bounds[1][0]);
  });

  it("select(id, {fly:false}) 不呼叫 fitBounds", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    selection.select("中1", { fly: false });
    expect(map._fitBoundsCalls).toHaveLength(0);
    expect(map._featureStates.get("中1")).toEqual({ selected: true });
  });

  it("切換選取時前一個場域 selected 變 false", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    selection.select("中1", { fly: false });
    selection.select("中3", { fly: false });
    expect(map._featureStates.get("中1")).toEqual({ selected: false });
    expect(map._featureStates.get("中3")).toEqual({ selected: true });
  });

  it("不存在的 id 不拋錯、不改變狀態", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    expect(() => selection.select("不存在場域")).not.toThrow();
    expect(map.setFeatureState).not.toHaveBeenCalled();
  });

  it("clear() 取消目前選取", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    selection.select("中1", { fly: false });
    selection.clear();
    expect(map._featureStates.get("中1")).toEqual({ selected: false });
  });
});

describe("bindOfficialZoneClickAndHover", () => {
  it("click 觸發 onSelect 且不強制 fitBounds(理由同標記:避免打斷使用者視角)", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    const onSelect = vi.fn();
    bindOfficialZoneClickAndHover(map as never, selection, onSelect);

    map._fire("click", { features: [{ properties: { id: "中3" } }] });

    expect(onSelect).toHaveBeenCalledWith("中3");
    expect(map._featureStates.get("中3")).toEqual({ selected: true });
    expect(map._fitBoundsCalls).toHaveLength(0);
  });

  it("click 事件無 features 時不呼叫 onSelect", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    const onSelect = vi.fn();
    bindOfficialZoneClickAndHover(map as never, selection, onSelect);

    map._fire("click", { features: [] });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("hover 設定/清除 hover feature-state", () => {
    const map = createFakeMap();
    const selection = createOfficialZoneSelection(map as never, zones);
    bindOfficialZoneClickAndHover(map as never, selection, vi.fn());

    map._fire("mousemove", { features: [{ id: "中1", properties: {} }] });
    expect(map._featureStates.get("中1")).toEqual({ hover: true });
    map._fire("mouseleave", {});
    expect(map._featureStates.get("中1")).toEqual({ hover: false });
  });
});
