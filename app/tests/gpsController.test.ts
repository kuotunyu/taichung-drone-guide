import { describe, expect, it, vi } from "vitest";
import { createGpsController } from "../src/map/controllers/gps.ts";

// 一個涵蓋 (120.5, 24.1)-(120.7, 24.3) 的方形場域
const square = (props: Record<string, unknown>) => ({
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
  properties: props,
});

const zone = square({
  id: "中1",
  name: "測試場域",
  restriction: "prohibited",
  restrictionText: "本區禁止遙控無人機飛航活動。",
  seqs: [1],
  district: "西屯區",
  districts: ["西屯區"],
  coordSource: "inline",
  degenerate: false,
  vertexCount: 5,
});
const airspace = square({
  name: "清泉崗紅區",
  category: "機場四周禁止施放範圍",
  color: "紅區",
  severity: "prohibited",
  authority: "民航局",
  coordAuthority: "",
  contact: "",
  description: "",
  penalty: "罰款30萬-150萬",
  district: "清水區",
  districts: ["清水區"],
  vertexCount: 5,
});

function fakeMap(styleLoaded = true) {
  let clickHandler: ((e: { lngLat: { lng: number; lat: number } }) => void) | null = null;
  return {
    flyTo: vi.fn(),
    isStyleLoaded: () => styleLoaded,
    getZoom: () => 10,
    getCanvas: () => document.createElement("canvas"),
    once: vi.fn((_t: "click", h: (e: { lngLat: { lng: number; lat: number } }) => void) => {
      clickHandler = h;
    }),
    click(lng: number, lat: number) {
      clickHandler?.({ lngLat: { lng, lat } });
    },
  };
}

function mount(caa: boolean, options: { styleLoaded?: boolean } = {}) {
  document.body.innerHTML = '<button id="l"></button><button id="c"></button><div id="r"></div>';
  const map = fakeMap(options.styleLoaded ?? true);
  const setMarker = vi.fn();
  const controller = createGpsController(map as never, {
    locateButton: document.getElementById("l") as HTMLButtonElement,
    clickModeButton: document.getElementById("c") as HTMLButtonElement,
    resultElement: document.getElementById("r")!,
    zoneFeatures: [zone] as never,
    caaFeatures: caa ? ([airspace] as never) : null,
    zoneSourceUrl: "https://example.com",
    officialMapUrl: "https://drone.caa.gov.tw/",
    zoneCountPhrase: () => "臺中市政府公告的 517 處禁限飛區",
    setMarker,
  });
  return { controller, map, setMarker, result: document.getElementById("r")! };
}

describe("createGpsController", () => {
  it("初始顯示提示文字,含比對範圍", () => {
    const { result } = mount(true);
    expect(result.textContent).toContain("尚未查詢");
    expect(result.textContent).toContain("517");
  });

  it("run:放標記、飛過去(zoom 不低於 13)、兩段結果", () => {
    const { controller, map, setMarker, result } = mount(true);
    controller.run([120.6, 24.2]);
    expect(setMarker).toHaveBeenCalledWith([120.6, 24.2]);
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 13 }));
    expect(result.textContent).toContain("測試場域");
    expect(result.textContent).toContain("清泉崗紅區");
    expect(result.textContent).toContain("罰款30萬-150萬");
  });

  it("民航局圖層缺席:結果明說未能比對", () => {
    const { controller, result } = mount(false);
    controller.run([120.6, 24.2]);
    expect(result.textContent).toContain("未能比對");
  });

  it("點擊地圖模式:武裝後下一次 click 觸發 run,按鈕文字來回切換", () => {
    const { map, result } = mount(true);
    const button = document.getElementById("c") as HTMLButtonElement;
    button.click();
    expect(button.textContent).toContain("請點擊地圖");
    map.click(120.6, 24.2);
    expect(button.textContent).toBe("改用點擊地圖查詢");
    expect(result.textContent).toContain("測試場域");
  });
});

describe("底圖未就緒時的 GPS 判定", () => {
  it("仍做判定並顯示結果,只是不 flyTo(判定用原始座標,不需要底圖)", () => {
    const { controller, map, result } = mount(true, { styleLoaded: false });
    controller.run([120.6, 24.2]);
    expect(map.flyTo).not.toHaveBeenCalled();
    expect(result.textContent).toContain("測試場域");
  });

  it("底圖就緒時照常 flyTo", () => {
    const { controller, map } = mount(true, { styleLoaded: true });
    controller.run([120.6, 24.2]);
    expect(map.flyTo).toHaveBeenCalled();
  });
});
