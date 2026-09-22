// GPS 控制器的接線:提示 → 判定 → 結果。判定本身(point-in-polygon)在 core/geo 測;
// 清單 HTML 在 hitList 測;這裡驗的是「按下去之後這個控制器做了哪些事、順序對不對」。
import { describe, expect, it, vi } from "vitest";
import { createGpsController } from "../src/map/controllers/gps.ts";
import { getCurrentPosition } from "../src/map/geolocate.ts";
vi.mock("../src/map/geolocate.ts", async (original) => ({
  ...await original<typeof import("../src/map/geolocate.ts")>(),
  getCurrentPosition: vi.fn(() => new Promise(() => {})),
}));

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
  return { flyTo: vi.fn(), isStyleLoaded: () => styleLoaded, getZoom: () => 10 };
}

function mount(caa: boolean, options: { styleLoaded?: boolean } = {}) {
  document.body.innerHTML = '<button id="l"></button><div id="r"></div>';
  const map = fakeMap(options.styleLoaded ?? true);
  const setMarker = vi.fn();
  const onLocateStart = vi.fn();
  const beforeRender = vi.fn();
  const afterRender = vi.fn();
  const controller = createGpsController(map as never, {
    locateButton: document.getElementById("l") as HTMLButtonElement,
    resultElement: document.getElementById("r")!,
    zoneFeatures: [zone] as never,
    caaFeatures: caa ? ([airspace] as never) : null,
    districtFeatures: [],
    zoneSourceUrl: "https://example.com",
    officialMapUrl: "https://drone.caa.gov.tw/",
    zoneCountPhrase: () => "臺中市政府公告的 517 處禁限飛區",
    setMarker,
    onLocateStart,
    beforeRender,
    afterRender,
  });
  return { controller, map, setMarker, onLocateStart, beforeRender, afterRender, result: document.getElementById("r")! };
}

describe("createGpsController", () => {
  it.each(["success", "error"])("cancel rejects late GPS %s before marker, camera and DOM writes", async (outcome) => {
    let resolve!: (value: { lon: number; lat: number; accuracy: number }) => void;
    let reject!: (reason: unknown) => void;
    vi.mocked(getCurrentPosition).mockReturnValueOnce(new Promise((yes, no) => { resolve = yes; reject = no; }));
    const { controller, map, setMarker, beforeRender, result } = mount(true);
    document.getElementById("l")!.click();
    controller.cancel();
    result.textContent = "later selected point";
    if (outcome === "success") resolve({ lon: 120.6, lat: 24.2, accuracy: 10 });
    else reject({ code: 1 });
    await Promise.resolve();
    await Promise.resolve();
    expect(result.textContent).toBe("later selected point");
    expect(setMarker).not.toHaveBeenCalled();
    expect(map.flyTo).not.toHaveBeenCalled();
    expect(beforeRender).not.toHaveBeenCalled();
  });
  it("按定位鈕的當下同步呼叫 onLocateStart(定位還沒回來;beforeRender 要等結果或錯誤)", () => {
    const { onLocateStart, beforeRender } = mount(true);
    (document.getElementById("l") as HTMLButtonElement).click();
    expect(onLocateStart).toHaveBeenCalledTimes(1);
    expect(beforeRender).not.toHaveBeenCalled();
  });

  it("初始顯示提示文字,含比對範圍", () => {
    const { result } = mount(true);
    expect(result.textContent).toContain("尚未查詢");
    expect(result.textContent).toContain("517");
    expect(result.textContent).toContain("機場周邊與限航空域");
  });

  it("run:先 beforeRender、放標記、飛過去(zoom 不低於 13)、兩來源各一行、清單兩項", () => {
    const { controller, map, setMarker, beforeRender, result } = mount(true);
    controller.run([120.6, 24.2]);
    expect(beforeRender).toHaveBeenCalledTimes(1);
    expect(setMarker).toHaveBeenCalledWith([120.6, 24.2]);
    expect(map.flyTo).toHaveBeenCalledWith({ center: [120.6, 24.2], zoom: 13, duration: 600 });
    expect(result.textContent).toContain("落在 1 處公告範圍內");
    expect(result.textContent).toContain("落在 1 處民航局公告空域內");
    expect(result.querySelectorAll("details.hit")).toHaveLength(2);
    expect(result.textContent).not.toMatch(/可以飛|合法/);
  });

  it("afterRender 在結果寫進 DOM 之後才呼叫(側欄要用實際高度重算捲動提示)", () => {
    const { controller, afterRender, result } = mount(true);
    let htmlWhenCalled = "";
    afterRender.mockImplementation(() => {
      htmlWhenCalled = result.innerHTML;
    });
    controller.run([120.6, 24.2]);
    expect(afterRender).toHaveBeenCalledTimes(1);
    expect(htmlWhenCalled).toContain("details");
  });

  it("民航局圖層缺席:結果明說未能比對", () => {
    const { controller, result } = mount(false);
    controller.run([120.6, 24.2]);
    expect(result.textContent).toContain("未能比對");
  });

  it("底圖沒就緒:仍做判定並顯示結果,只是不 flyTo(判定用原始座標,不需要底圖)", () => {
    const { controller, map, result } = mount(true, { styleLoaded: false });
    controller.run([120.6, 24.2]);
    expect(map.flyTo).not.toHaveBeenCalled();
    expect(result.textContent).toContain("落在 1 處公告範圍內");
  });

  it("點外面:兩邊都「未落在」,沒有清單", () => {
    const { controller, result } = mount(true);
    controller.run([121.0, 24.9]);
    expect(result.textContent).toContain("未落在臺中市政府公告的 517 處禁限飛區範圍內");
    expect(result.querySelectorAll("details.hit")).toHaveLength(0);
  });
});
