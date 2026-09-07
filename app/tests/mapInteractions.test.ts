// interactions.ts 邏輯測試:用滿足所呼叫方法的假 maplibregl.Map 物件驗證選取邏輯本身
// (哪個 feature 被 setFeatureState 選取/取消、fitBounds 收到的座標範圍是否正確),
// 不依賴真實 WebGL 渲染——這是業界測試 MapLibre/Mapbox 互動邏輯的標準做法。
// 本測試補足瀏覽器實測的缺口:本 session 的 preview 工具因分頁 document.hidden=true,
// 瀏覽器原生節流 requestAnimationFrame,MapLibre 的 'load' 事件無法在此環境完成觸發
// (已用 WebGL2 context 可用性、network 請求全數成功等證據排除是程式碼問題)。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { districtCollectionSchema } from "../src/data/schema.ts";
import { bindDistrictClickAndHover, createDistrictSelection } from "../src/map/interactions.ts";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, "../public/data/districts.geojson"), "utf-8");
const districts = districtCollectionSchema.parse(JSON.parse(raw)).features;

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
      // districts.ts 互動綁定都是 map.on(event, layerId, handler) 三參數形式
      const handler = args[args.length - 1] as (event: unknown) => void;
      const list = listeners.get(eventName) ?? [];
      list.push(handler);
      listeners.set(eventName, list);
    }),
    getCanvas: () => canvas,
    // 測試輔助(非真實 maplibregl.Map API):讓測試可以模擬觸發事件
    _fire(eventName: string, event: unknown) {
      (listeners.get(eventName) ?? []).forEach((handler) => handler(event));
    },
    _featureStates: featureStates,
    _fitBoundsCalls: fitBoundsCalls,
  };
}

describe("createDistrictSelection", () => {
  it("select() 對真實 29 區資料設定 selected feature-state 並呼叫 fitBounds", () => {
    const map = createFakeMap();
    const selection = createDistrictSelection(map as never, districts);
    selection.select("西屯區");

    const xitunCode = districts.find((f) => f.properties.name === "西屯區")!.properties.code;
    expect(map._featureStates.get(xitunCode)).toEqual({ selected: true });
    expect(map._fitBoundsCalls).toHaveLength(1);
    const bounds = map._fitBoundsCalls[0] as [[number, number], [number, number]];
    expect(bounds[0][0]).toBeLessThan(bounds[1][0]); // minLon < maxLon
    expect(bounds[0][1]).toBeLessThan(bounds[1][1]); // minLat < maxLat
  });

  it("再次 select() 不同區時,先前選取的區塊 selected 變 false", () => {
    const map = createFakeMap();
    const selection = createDistrictSelection(map as never, districts);
    selection.select("西屯區");
    selection.select("北屯區");

    const xitunCode = districts.find((f) => f.properties.name === "西屯區")!.properties.code;
    const beitunCode = districts.find((f) => f.properties.name === "北屯區")!.properties.code;
    expect(map._featureStates.get(xitunCode)).toEqual({ selected: false });
    expect(map._featureStates.get(beitunCode)).toEqual({ selected: true });
  });

  it("select(name, {fly:false}) 不呼叫 fitBounds(用於還原 localStorage 狀態,避免打斷使用者相機位置)", () => {
    const map = createFakeMap();
    const selection = createDistrictSelection(map as never, districts);
    selection.select("西屯區", { fly: false });
    expect(map._fitBoundsCalls).toHaveLength(0);
    const xitunCode = districts.find((f) => f.properties.name === "西屯區")!.properties.code;
    expect(map._featureStates.get(xitunCode)).toEqual({ selected: true });
  });

  it("不存在的行政區名稱:不拋錯、不改變任何 feature-state", () => {
    const map = createFakeMap();
    const selection = createDistrictSelection(map as never, districts);
    expect(() => selection.select("不存在區")).not.toThrow();
    expect(map.setFeatureState).not.toHaveBeenCalled();
  });

  it("clear() 取消目前選取", () => {
    const map = createFakeMap();
    const selection = createDistrictSelection(map as never, districts);
    selection.select("南屯區");
    selection.clear();
    const nantunCode = districts.find((f) => f.properties.name === "南屯區")!.properties.code;
    expect(map._featureStates.get(nantunCode)).toEqual({ selected: false });
  });
});

describe("bindDistrictClickAndHover", () => {
  it("click 事件觸發 selection.select 與 onSelect callback,傳遞正確行政區名稱", () => {
    const map = createFakeMap();
    const selection = createDistrictSelection(map as never, districts);
    const onSelect = vi.fn();
    bindDistrictClickAndHover(map as never, selection, onSelect);

    map._fire("click", { features: [{ properties: { name: "太平區" } }] });

    expect(onSelect).toHaveBeenCalledWith("太平區");
    const taipingCode = districts.find((f) => f.properties.name === "太平區")!.properties.code;
    expect(map._featureStates.get(taipingCode)).toEqual({ selected: true });
  });

  it("click 事件無 features 時不呼叫 onSelect(防禦性:避免空白 name 污染狀態)", () => {
    const map = createFakeMap();
    const selection = createDistrictSelection(map as never, districts);
    const onSelect = vi.fn();
    bindDistrictClickAndHover(map as never, selection, onSelect);

    map._fire("click", { features: [] });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("mousemove 設定 hover feature-state,mouseleave 清除", () => {
    const map = createFakeMap();
    const selection = createDistrictSelection(map as never, districts);
    bindDistrictClickAndHover(map as never, selection, vi.fn());

    const code = districts[0]!.properties.code;
    map._fire("mousemove", { features: [{ id: code, properties: {} }] });
    expect(map._featureStates.get(code)).toEqual({ hover: true });
    expect(map.getCanvas().style.cursor).toBe("pointer");

    map._fire("mouseleave", {});
    expect(map._featureStates.get(code)).toEqual({ hover: false });
    expect(map.getCanvas().style.cursor).toBe("");
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("bindCaaAirspaceClick 與 hover(計畫 12 之後 click 由 main.ts 的 resolver 接手,這裡鎖既有契約)", { timeout: 20_000 }, () => {
  it("註冊 click / mouseenter / mouseleave 三個 handler,click 帶 name 才回呼", async () => {
    const { bindCaaAirspaceClick } = await import("../src/map/interactions.ts");
    const handlers: Record<string, (e: unknown) => void> = {};
    const canvas = document.createElement("canvas");
    const map = {
      on: vi.fn((type: string, _layer: string, handler: (e: unknown) => void) => {
        handlers[type] = handler;
      }),
      getCanvas: () => canvas,
    };
    const onSelect = vi.fn();
    bindCaaAirspaceClick(map as never, "caa-airspace-fill", onSelect);
    expect(Object.keys(handlers).sort()).toEqual(["click", "mouseenter", "mouseleave"]);

    handlers["click"]!({ features: [{ properties: { name: "紅區A" } }] });
    expect(onSelect).toHaveBeenCalledWith("紅區A");

    onSelect.mockClear();
    handlers["click"]!({ features: [] });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("hover 改游標,離開還原", async () => {
    const { bindCaaAirspaceClick } = await import("../src/map/interactions.ts");
    const handlers: Record<string, (e: unknown) => void> = {};
    const canvas = document.createElement("canvas");
    const map = {
      on: vi.fn((type: string, _layer: string, handler: (e: unknown) => void) => {
        handlers[type] = handler;
      }),
      getCanvas: () => canvas,
    };
    bindCaaAirspaceClick(map as never, "caa-airspace-fill", vi.fn());
    handlers["mouseenter"]!({});
    expect(canvas.style.cursor).toBe("pointer");
    handlers["mouseleave"]!({});
    expect(canvas.style.cursor).toBe("");
  });
});

describe("createAirspaceSelection(計畫 18:民航局空域也要能高亮)", { timeout: 20_000 }, () => {
  const square = {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [120.5, 24.1],
          [120.7, 24.1],
          [120.7, 24.3],
          [120.5, 24.3],
          [120.5, 24.1],
        ],
      ],
    },
    properties: { name: "紅區A" },
  };
  function fake() {
    return { setFeatureState: vi.fn(), fitBounds: vi.fn() };
  }
  it("select:對 caa-airspace source 以 name 設 selected,預設 fitBounds 到 bbox", async () => {
    const { createAirspaceSelection } = await import("../src/map/interactions.ts");
    const map = fake();
    const sel = createAirspaceSelection(map as never, [square] as never);
    sel.select("紅區A");
    expect(map.setFeatureState).toHaveBeenCalledWith({ source: "caa-airspace", id: "紅區A" }, { selected: true });
    expect(map.fitBounds).toHaveBeenCalledWith(
      [
        [120.5, 24.1],
        [120.7, 24.3],
      ],
      { padding: 32, duration: 600 },
    );
  });
  it("select(name, {fly:false}) 不動相機;clear 取消;不存在的名字不拋錯", async () => {
    const { createAirspaceSelection } = await import("../src/map/interactions.ts");
    const map = fake();
    const sel = createAirspaceSelection(map as never, [square] as never);
    sel.select("紅區A", { fly: false });
    expect(map.fitBounds).not.toHaveBeenCalled();
    sel.clear();
    expect(map.setFeatureState).toHaveBeenLastCalledWith({ source: "caa-airspace", id: "紅區A" }, { selected: false });
    sel.select("不存在");
    expect(map.setFeatureState).toHaveBeenCalledTimes(2);
  });
});
