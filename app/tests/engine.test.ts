// forceChineseOnlyLabels 測試:假 Map 物件(理由同其他 map/* 測試——這個環境的
// preview 分頁背景化,無法實際觀察渲染出來的地圖標籤文字)。圖層樣本直接取自實際 fetch
// https://tiles.openfreemap.org/styles/liberty 觀察到的 3 種 text-field 樣式(2026-07-03
// 記錄,詳見 engine.ts 註解),不是憑空編造,確保測試對得上真實上游資料的形狀。
import { describe, expect, it, vi } from "vitest";
import { forceChineseOnlyLabels } from "../src/map/engine.ts";

const CHINESE_ONLY_EXPR = ["coalesce", ["get", "name:nonlatin"], ["get", "name"]];

function createFakeMap(layers: unknown[]) {
  return {
    getStyle: () => ({ layers }),
    setLayoutProperty: vi.fn(),
  };
}

describe("forceChineseOnlyLabels", () => {
  it("改寫「換行併排雙語」樣式(地名/POI/水域點標籤慣用)", () => {
    const map = createFakeMap([
      {
        id: "label_city",
        type: "symbol",
        layout: {
          "text-field": [
            "case",
            ["has", "name:nonlatin"],
            ["concat", ["get", "name:latin"], "\n", ["get", "name:nonlatin"]],
            ["coalesce", ["get", "name_en"], ["get", "name"]],
          ],
        },
      },
    ]);
    forceChineseOnlyLabels(map as never);
    expect(map.setLayoutProperty).toHaveBeenCalledWith("label_city", "text-field", CHINESE_ONLY_EXPR);
  });

  it("改寫「空格併排雙語」樣式(道路/水路線標籤慣用)", () => {
    const map = createFakeMap([
      {
        id: "highway-name-major",
        type: "symbol",
        layout: {
          "text-field": [
            "case",
            ["has", "name:nonlatin"],
            ["concat", ["get", "name:latin"], " ", ["get", "name:nonlatin"]],
            ["coalesce", ["get", "name_en"], ["get", "name"]],
          ],
        },
      },
    ]);
    forceChineseOnlyLabels(map as never);
    expect(map.setLayoutProperty).toHaveBeenCalledWith("highway-name-major", "text-field", CHINESE_ONLY_EXPR);
  });

  it("不改動與雙語地名無關的 text-field(如公路編號牌)", () => {
    const map = createFakeMap([
      { id: "highway-shield-us-interstate", type: "symbol", layout: { "text-field": ["to-string", ["get", "ref"]] } },
    ]);
    forceChineseOnlyLabels(map as never);
    expect(map.setLayoutProperty).not.toHaveBeenCalled();
  });

  it("略過非 symbol 圖層與沒有 text-field 的 symbol 圖層", () => {
    const map = createFakeMap([
      { id: "water-fill", type: "fill", paint: {} },
      { id: "poi-icon-only", type: "symbol", layout: { "icon-image": "poi" } },
    ]);
    expect(() => forceChineseOnlyLabels(map as never)).not.toThrow();
    expect(map.setLayoutProperty).not.toHaveBeenCalled();
  });

  it("一次處理多個圖層,只改動含雙語 name 的那些", () => {
    const map = createFakeMap([
      {
        id: "label_village",
        type: "symbol",
        layout: {
          "text-field": [
            "case",
            ["has", "name:nonlatin"],
            ["concat", ["get", "name:latin"], "\n", ["get", "name:nonlatin"]],
            ["coalesce", ["get", "name_en"], ["get", "name"]],
          ],
        },
      },
      { id: "road_shield_us", type: "symbol", layout: { "text-field": ["to-string", ["get", "ref"]] } },
      { id: "building-fill", type: "fill", paint: {} },
    ]);
    forceChineseOnlyLabels(map as never);
    expect(map.setLayoutProperty).toHaveBeenCalledTimes(1);
    expect(map.setLayoutProperty).toHaveBeenCalledWith("label_village", "text-field", CHINESE_ONLY_EXPR);
  });

  it("getStyle() 回傳空/無 layers 時不拋錯", () => {
    const map = { getStyle: () => undefined, setLayoutProperty: vi.fn() };
    expect(() => forceChineseOnlyLabels(map as never)).not.toThrow();
  });
});
