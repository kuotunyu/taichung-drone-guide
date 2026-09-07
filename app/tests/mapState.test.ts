// mapState.ts 持久化與 legacy 格式升級測試(需真 localStorage,見 vite.config.ts test.environment)。
import { beforeEach, describe, expect, it } from "vitest";
import { loadMapState, saveMapState } from "../src/map/mapState.ts";

const DEFAULTS = {
  v: 2 as const,
  view: "all" as const,
  selectedDistrict: "",
  center: null,
  zoom: null,
  selectedPointId: null,
  queryLevel: "all",
  selectedZoneId: null,
  visibleLayers: {},
};

describe("mapState 持久化", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("無任何儲存值時回傳預設(view=all,無選取,無自訂相機,無風險標記選取,等級篩選=all)", () => {
    expect(loadMapState()).toEqual(DEFAULTS);
  });

  it("儲存後可完整還原(round-trip,含 A6 新增的 selectedPointId/queryLevel 與 A7 新增的 selectedZoneId)", () => {
    saveMapState({
      v: 2,
      view: "custom",
      selectedDistrict: "西屯區",
      center: [120.65, 24.16],
      zoom: 11.5,
      selectedPointId: "map-001",
      queryLevel: "極高",
      selectedZoneId: "中1",
      visibleLayers: { caa: false },
    });
    const state = loadMapState();
    expect(state).toEqual({
      v: 2,
      view: "custom",
      selectedDistrict: "西屯區",
      center: [120.65, 24.16],
      zoom: 11.5,
      selectedPointId: "map-001",
      queryLevel: "極高",
      selectedZoneId: "中1",
      visibleLayers: { caa: false },
    });
  });

  it("legacy 舊格式(無 v 欄位,viewport 為 SVG viewBox 字串)一律丟棄、回退預設", () => {
    localStorage.setItem(
      "taichung-drone-map",
      JSON.stringify({
        selectedDistrict: "北屯區",
        viewport: { x: 0, y: 80, width: 760, height: 335 },
        view: "custom",
      }),
    );
    expect(loadMapState()).toEqual(DEFAULTS);
  });

  it("A5 時期存的 v2 格式(無 selectedPointId/queryLevel 欄位)讀回時補上預設值,不報錯", () => {
    localStorage.setItem(
      "taichung-drone-map",
      JSON.stringify({ v: 2, view: "custom", selectedDistrict: "南屯區", center: [120.6, 24.1], zoom: 12 }),
    );
    expect(loadMapState()).toEqual({
      v: 2,
      view: "custom",
      selectedDistrict: "南屯區",
      center: [120.6, 24.1],
      zoom: 12,
      selectedPointId: null,
      queryLevel: "all",
      selectedZoneId: null,
      visibleLayers: {},
    });
  });

  it("A6 時期存的 v2 格式(無 selectedZoneId 欄位)讀回時補上預設值,不報錯", () => {
    localStorage.setItem(
      "taichung-drone-map",
      JSON.stringify({
        v: 2,
        view: "custom",
        selectedDistrict: "",
        center: null,
        zoom: null,
        selectedPointId: "map-001",
        queryLevel: "高",
      }),
    );
    expect(loadMapState()).toEqual({
      v: 2,
      view: "custom",
      selectedDistrict: "",
      center: null,
      zoom: null,
      selectedPointId: "map-001",
      queryLevel: "高",
      selectedZoneId: null,
      visibleLayers: {},
    });
  });

  it("損毀 JSON 時 getStorage 內建 try-catch 已保護,回退預設", () => {
    localStorage.setItem("taichung-drone-map", "{not valid json");
    expect(loadMapState()).toEqual(DEFAULTS);
  });
});

describe("layersOpen(計畫 18:圖層浮窗開合)", () => {
  beforeEach(() => localStorage.clear());
  it("是 optional 欄位:舊資料沒有它時 loadMapState 不補預設值(收合)", () => {
    saveMapState({ ...DEFAULTS });
    expect("layersOpen" in loadMapState()).toBe(false);
  });
  it("round-trip", () => {
    saveMapState({ ...DEFAULTS, layersOpen: true });
    expect(loadMapState().layersOpen).toBe(true);
  });
});
