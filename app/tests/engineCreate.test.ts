// createMapEngine 的初始化契約。整包 mock maplibre-gl:這一層要驗的是「建構參數、
// 無障礙標籤、兩個控制項、樣式就緒後改寫雙語標籤」,不是 WebGL 真的畫得出來。
//
// 分成獨立檔案是因為 vi.mock 會影響整個模組圖,與 engine.test.ts 裡用真 maplibre 型別的
// forceChineseOnlyLabels 測試混在一起會互相干擾。
import { beforeEach, describe, expect, it, vi } from "vitest";

const { MapCtor, NavigationControl, AttributionControl, state } = vi.hoisted(() => {
  const state: { canvas: HTMLCanvasElement | null; once: ReturnType<typeof vi.fn> | null; addControl: ReturnType<typeof vi.fn> | null; styleLoaded: boolean } = {
    canvas: null,
    once: null,
    addControl: null,
    styleLoaded: false,
  };
  // 一般函式而非箭頭函式:engine.ts 用 new maplibregl.Map(...),箭頭函式不能當建構子。
  // rest 參數:既讓 mock.calls[0][0] 有型別,又不會留下 ESLint 會抱怨的未使用具名參數。
  const MapCtor = vi.fn(function (...args: [Record<string, unknown>]) {
    void args;
    return {
      getCanvas: () => state.canvas,
      isStyleLoaded: () => state.styleLoaded,
      once: state.once,
      addControl: state.addControl,
      getStyle: () => ({ layers: [] }),
      setLayoutProperty: vi.fn(),
    };
  });
  return { MapCtor, NavigationControl: vi.fn(), AttributionControl: vi.fn(), state };
});

vi.mock("maplibre-gl", () => ({
  default: { Map: MapCtor, NavigationControl, AttributionControl },
}));
vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));

beforeEach(() => {
  state.canvas = document.createElement("canvas");
  state.once = vi.fn();
  state.addControl = vi.fn();
  state.styleLoaded = false;
  MapCtor.mockClear();
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("createMapEngine", { timeout: 20_000 }, () => {
  it("以台中中心、zoom 9 建 Map,並關掉預設的 attribution 控制項", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    createMapEngine("map");
    expect(MapCtor).toHaveBeenCalledTimes(1);
    expect(MapCtor.mock.calls[0]![0]).toMatchObject({ container: "map", zoom: 9, attributionControl: false });
  });

  it("把 canvas 的 aria-label 換成繁中描述(MapLibre 預設是英文的 Map)", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    createMapEngine("map");
    const label = state.canvas!.getAttribute("aria-label") ?? "";
    expect(label).toContain("臺中市無人機地圖");
    expect(label).toContain("方向鍵");
  });

  it("樣式還沒好時掛 once('style.load');已經好了就直接改寫標籤", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    createMapEngine("map");
    expect(state.once).toHaveBeenCalledWith("style.load", expect.any(Function));

    state.styleLoaded = true;
    state.once = vi.fn();
    createMapEngine("map");
    expect(state.once).not.toHaveBeenCalled();
  });

  it("掛兩個控制項:縮放(不含指北針)與自訂 attribution", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    createMapEngine("map");
    expect(state.addControl).toHaveBeenCalledTimes(2);
    expect(NavigationControl).toHaveBeenCalledWith({ showCompass: false });
    const attribution = AttributionControl.mock.calls.at(-1)![0] as { customAttribution: string };
    // 計畫 21:customAttribution 只放 style 不會自己提供的那一份。MapLibre 會自動附上
    // style 裡各 source 的 attribution(OpenFreeMap 的 style 已帶 OpenFreeMap /
    // OpenMapTiles / OpenStreetMap),我們再寫一次就變成手機上好幾行的重複署名。
    // 這裡改成「不得重複底圖署名」——比原本的「要含 OpenFreeMap」更貼近真正的意圖。
    expect(attribution.customAttribution).toContain("內政部國土測繪中心");
    expect(attribution.customAttribution).not.toContain("OpenFreeMap");
    expect(attribution.customAttribution).not.toContain("OpenStreetMap");
  });
});
