// map/layers/districts.ts 測試:假 Map 物件驗證 addDistrictsLayers 註冊的 source/layer
// 契約(理由同其他 map/* 測試:不依賴真實 WebGL 渲染)。promoteId 與圖層疊放順序是
// feature-state 選取/hover 和「標籤蓋在色塊上」的命脈,值得整組釘死。
import { describe, expect, it, vi } from "vitest";
import { paletteFor } from "../src/map/palette.ts";

// 顏色現在集中在 map/palette.ts(含深色變體),圖層函式改為吃 palette 參數。
// 測試固定用 light,避免斷言值隨主題浮動。
const palette = paletteFor("light");
import {
  addDistrictsLayers,
  DISTRICTS_FILL_LAYER_ID,
  DISTRICTS_LABEL_LAYER_ID,
  DISTRICTS_LINE_LAYER_ID,
  DISTRICTS_SOURCE_ID,
} from "../src/map/layers/districts.ts";

interface LayerSpec {
  id: string;
  type: string;
  source: string;
  paint: Record<string, unknown>;
  layout?: Record<string, unknown>;
}

function createFakeMap() {
  return { addSource: vi.fn(), addLayer: vi.fn() };
}

const fakeData = { type: "FeatureCollection", features: [] } as never;

function addAndGetLayers(map: ReturnType<typeof createFakeMap>): LayerSpec[] {
  addDistrictsLayers(map as never, fakeData, palette);
  return map.addLayer.mock.calls.map((call) => call[0] as LayerSpec);
}

describe("addDistrictsLayers", () => {
  it("以 code 作為 feature-state 識別鍵註冊 geojson source", () => {
    const map = createFakeMap();
    addDistrictsLayers(map as never, fakeData, palette);
    expect(map.addSource).toHaveBeenCalledTimes(1);
    expect(map.addSource).toHaveBeenCalledWith(DISTRICTS_SOURCE_ID, {
      type: "geojson",
      data: fakeData,
      promoteId: "code",
    });
  });

  it("依 fill → line → label 順序疊三層(標籤最後加、蓋在最上)", () => {
    const layers = addAndGetLayers(createFakeMap());
    expect(layers.map((layer) => layer.id)).toEqual([
      DISTRICTS_FILL_LAYER_ID,
      DISTRICTS_LINE_LAYER_ID,
      DISTRICTS_LABEL_LAYER_ID,
    ]);
  });

  it("三層型別 fill/line/symbol,且都掛在 districts source 上", () => {
    const layers = addAndGetLayers(createFakeMap());
    expect(layers.map((layer) => layer.type)).toEqual(["fill", "line", "symbol"]);
    expect(layers.every((layer) => layer.source === DISTRICTS_SOURCE_ID)).toBe(true);
  });

  it("fill 顏色:selected 用品牌深綠 #008b7a、hover/平常用淺綠", () => {
    const [fill] = addAndGetLayers(createFakeMap());
    expect(fill!.paint["fill-color"]).toEqual([
      "case",
      ["boolean", ["feature-state", "selected"], false],
      "#008b7a",
      ["boolean", ["feature-state", "hover"], false],
      "#42d9bd",
      "#42d9bd",
    ]);
  });

  // 計畫 18 §6 減噪:行政區蓋滿全市,平常有底色就會壓過真正要看的禁限飛範圍,所以平常 0。
  it("fill 透明度三態:selected 0.2 / hover 0.06 / 平常 0(不畫)", () => {
    const [fill] = addAndGetLayers(createFakeMap());
    expect(fill!.paint["fill-opacity"]).toEqual([
      "case",
      ["boolean", ["feature-state", "selected"], false],
      0.2,
      ["boolean", ["feature-state", "hover"], false],
      0.06,
      0,
    ]);
  });

  it("界線線寬:選取 2、平常 0.8", () => {
    const layers = addAndGetLayers(createFakeMap());
    const line = layers[1]!;
    expect(line.paint["line-width"]).toEqual([
      "case",
      ["boolean", ["feature-state", "selected"], false],
      2,
      0.8,
    ]);
  });

  it("標籤讀 name 欄位、用 Noto Sans Regular(glyph 端點必須提供的字型名)", () => {
    const layers = addAndGetLayers(createFakeMap());
    const label = layers[2]!;
    expect(label.layout?.["text-field"]).toEqual(["get", "name"]);
    expect(label.layout?.["text-font"]).toEqual(["Noto Sans Regular"]);
    expect(label.layout?.["text-size"]).toBe(12);
  });
});
