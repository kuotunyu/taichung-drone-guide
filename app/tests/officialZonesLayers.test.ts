// map/layers/officialZones.ts 測試:假 Map 物件驗證官方 515 處禁限飛區圖層的註冊契約。
// fill/line 的 match 色票是「法規語意 → 顏色」的視覺契約(禁止=紅、限高/條件=琥珀、
// 其他=灰),圖例與教學說明都建立在這組對應上,漂移了會誤導使用者,故逐值釘死。
import { describe, expect, it, vi } from "vitest";
import { paletteFor } from "../src/map/palette.ts";

// 顏色現在集中在 map/palette.ts(含深色變體),圖層函式改為吃 palette 參數。
// 測試固定用 light,避免斷言值隨主題浮動。
const palette = paletteFor("light");
import {
  addOfficialZonesLayers,
  OFFICIAL_ZONES_FILL_LAYER_ID,
  OFFICIAL_ZONES_LINE_LAYER_ID,
  OFFICIAL_ZONES_SOURCE_ID,
} from "../src/map/layers/officialZones.ts";

interface LayerSpec {
  id: string;
  type: string;
  source: string;
  paint: Record<string, unknown>;
}

// 五類分別上色。接手前 altitude 與 conditional 是同一個 hex(卻在註解裡宣稱有區隔),
// 而 prohibited 的紅與教學風險標記完全相同——現在四類法律分類彼此可辨,
// 教學標記則整組移到石板藍色系。
const RESTRICTION_COLOR_MATCH = [
  "match",
  ["get", "restriction"],
  "prohibited",
  palette.official.prohibited,
  "altitude",
  palette.official.altitude,
  "conditional",
  palette.official.conditional,
  "event-restricted",
  palette.official.eventRestricted,
  palette.official.other,
];

function createFakeMap() {
  return { addSource: vi.fn(), addLayer: vi.fn() };
}

const fakeData = { type: "FeatureCollection", features: [] } as never;

function addAndGetLayers(map: ReturnType<typeof createFakeMap>): LayerSpec[] {
  addOfficialZonesLayers(map as never, fakeData, palette);
  return map.addLayer.mock.calls.map((call) => call[0] as LayerSpec);
}

describe("addOfficialZonesLayers", () => {
  it("以 id 作為 feature-state 識別鍵註冊 geojson source", () => {
    const map = createFakeMap();
    addOfficialZonesLayers(map as never, fakeData, palette);
    expect(map.addSource).toHaveBeenCalledTimes(1);
    expect(map.addSource).toHaveBeenCalledWith(OFFICIAL_ZONES_SOURCE_ID, {
      type: "geojson",
      data: fakeData,
      promoteId: "id",
    });
  });

  it("依 fill → line 順序疊兩層,都掛在 official-zones source 上", () => {
    const layers = addAndGetLayers(createFakeMap());
    expect(layers.map((layer) => layer.id)).toEqual([
      OFFICIAL_ZONES_FILL_LAYER_ID,
      OFFICIAL_ZONES_LINE_LAYER_ID,
    ]);
    expect(layers.map((layer) => layer.type)).toEqual(["fill", "line"]);
    expect(layers.every((layer) => layer.source === OFFICIAL_ZONES_SOURCE_ID)).toBe(true);
  });

  it("fill 色票:五類法律分類各自上色,且彼此不重複", () => {
    const [fill] = addAndGetLayers(createFakeMap());
    expect(fill!.paint["fill-color"]).toEqual(RESTRICTION_COLOR_MATCH);
  });

  it("line 用同一組法規色票(邊界與面一致,不產生雙色歧義)", () => {
    const layers = addAndGetLayers(createFakeMap());
    expect(layers[1]!.paint["line-color"]).toEqual(RESTRICTION_COLOR_MATCH);
  });

  it("fill 透明度三態:selected 0.55 / hover 0.4 / 平常 0.22", () => {
    const [fill] = addAndGetLayers(createFakeMap());
    expect(fill!.paint["fill-opacity"]).toEqual([
      "case",
      ["boolean", ["feature-state", "selected"], false],
      0.55,
      ["boolean", ["feature-state", "hover"], false],
      0.4,
      0.22,
    ]);
  });

  it("邊界線寬:選取 2.5、平常 1", () => {
    const layers = addAndGetLayers(createFakeMap());
    expect(layers[1]!.paint["line-width"]).toEqual([
      "case",
      ["boolean", ["feature-state", "selected"], false],
      2.5,
      1,
    ]);
  });
});
