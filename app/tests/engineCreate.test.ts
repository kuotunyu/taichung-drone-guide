// createMapEngine 的初始化契約。整包 mock maplibre-gl:這一層要驗的是「建構參數、
// 無障礙標籤、兩個控制項、樣式就緒後改寫雙語標籤、窄版的署名收合」,不是 WebGL 真的畫得出來。
//
// 分成獨立檔案是因為 vi.mock 會影響整個模組圖,與 engine.test.ts 裡用真 maplibre 型別的
// forceChineseOnlyLabels 測試混在一起會互相干擾。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { MapCtor, NavigationControl, AttributionControl, setWorkerUrl, state } = vi.hoisted(() => {
  const state: {
    canvas: HTMLCanvasElement | null;
    container: HTMLElement | null;
    /** 函式型別而非 Mock 型別:mock 的 once 會轉呼叫它,Mock<Procedure> 在 TS 裡不可直接呼叫 */
    once: ((type: string, handler: (event?: unknown) => void) => void) | null;
    addControl: ReturnType<typeof vi.fn> | null;
    styleLoaded: boolean;
    /** on / once 掛上的監聽,測試用 fire() 觸發(計畫 23:load / click / zoomstart) */
    handlers: Record<string, ((event?: unknown) => void)[]>;
  } = { canvas: null, container: null, once: null, addControl: null, styleLoaded: false, handlers: {} };
  const listen = (type: string, handler: (event?: unknown) => void): void => {
    (state.handlers[type] ??= []).push(handler);
  };
  // 一般函式而非箭頭函式:engine.ts 用 new maplibregl.Map(...),箭頭函式不能當建構子。
  // rest 參數:既讓 mock.calls[0][0] 有型別,又不會留下 ESLint 會抱怨的未使用具名參數。
  const MapCtor = vi.fn(function (...args: [Record<string, unknown>]) {
    void args;
    return {
      getCanvas: () => state.canvas,
      getContainer: () => state.container,
      isStyleLoaded: () => state.styleLoaded,
      once: (type: string, handler: (event?: unknown) => void) => {
        state.once?.(type, handler);
        listen(type, handler);
      },
      on: listen,
      off: (type: string, handler: (event?: unknown) => void) => {
        state.handlers[type] = (state.handlers[type] ?? []).filter((h) => h !== handler);
      },
      addControl: state.addControl,
      getStyle: () => ({ layers: [] }),
      setLayoutProperty: vi.fn(),
    };
  });
  return { MapCtor, NavigationControl: vi.fn(), AttributionControl: vi.fn(), setWorkerUrl: vi.fn(), state };
});

vi.mock("maplibre-gl", () => ({
  Map: MapCtor,
  NavigationControl,
  AttributionControl,
  setWorkerUrl,
}));
vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));

function fire(type: string, event?: unknown): void {
  for (const handler of [...(state.handlers[type] ?? [])]) handler(event);
}

/**
 * MapLibre 在 onAdd 時的 DOM。署名出現後是 compact + compact-show(展開);
 * style 還在載的時候只有 attrib-empty,compact-show 是之後才補上的(計畫 25 Task 3 的 race)。
 */
function mountAttribution(options: { shown?: boolean } = {}): HTMLElement {
  const container = document.createElement("div");
  const attribution = document.createElement("details");
  attribution.className =
    options.shown === false
      ? "maplibregl-ctrl maplibregl-ctrl-attrib maplibregl-attrib-empty"
      : "maplibregl-ctrl maplibregl-ctrl-attrib maplibregl-compact maplibregl-compact-show";
  container.appendChild(attribution);
  state.container = container;
  return attribution;
}

/** MapLibre 等到署名文字到手才加上 compact 狀態:這就是「署名出現」那一刻 */
function revealAttribution(attribution: HTMLElement): void {
  attribution.className = "maplibregl-ctrl maplibregl-ctrl-attrib maplibregl-compact maplibregl-compact-show";
}

beforeEach(() => {
  state.canvas = document.createElement("canvas");
  state.container = document.createElement("div");
  state.once = vi.fn();
  state.addControl = vi.fn();
  state.styleLoaded = false;
  state.handlers = {};
  MapCtor.mockClear();
  AttributionControl.mockClear();
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("createMapEngine", { timeout: 20_000 }, () => {
  it("以台中中心、zoom 9 建 Map,並關掉預設的 attribution 控制項", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    createMapEngine("map");
    expect(MapCtor).toHaveBeenCalledTimes(1);
    expect(MapCtor.mock.calls[0]![0]).toMatchObject({ container: "map", zoom: 9, attributionControl: false });
  });

  it("MapLibre 內建鈕的名稱換成中文(locale;預設是英文 Zoom in / Toggle attribution)", async () => {
    const { createMapEngine, MAP_LOCALE } = await import("../src/map/engine.ts");
    createMapEngine("map");
    expect(MapCtor.mock.calls[0]![0]!.locale).toBe(MAP_LOCALE);
    expect(MAP_LOCALE).toEqual({
      "NavigationControl.ZoomIn": "放大地圖",
      "NavigationControl.ZoomOut": "縮小地圖",
      "AttributionControl.ToggleAttribution": "顯示地圖資料來源",
    });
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

  it("桌機(不傳 narrow):不掛 load / click / zoomstart,署名不會自己收", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    createMapEngine("map");
    expect(state.handlers.load ?? []).toHaveLength(0);
    expect(state.handlers.click ?? []).toHaveLength(0);
    expect(state.handlers.zoomstart ?? []).toHaveLength(0);
  });
});

// 計畫 23 Task 4(規格 S3):窄版的署名。OSMF 指引:不用互動就看得到;允許互動後或約 5 秒後收合。
describe("createMapEngine({ narrow: true })", { timeout: 20_000 }, () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("不傳 customAttribution(署名只留 style 自帶的底圖一行;行政區界的授權字樣在頁尾來源清單)", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    createMapEngine("map", { narrow: true });
    const options = AttributionControl.mock.calls.at(-1)![0] as Record<string, unknown>;
    expect(options).not.toHaveProperty("customAttribution");
    expect(options.compact).toBe(true);
  });

  it("load 後 5 秒拿掉 maplibregl-compact-show(收成 ⓘ);4.999 秒還在", async () => {
    const { createMapEngine, ATTRIBUTION_COLLAPSE_DELAY_MS } = await import("../src/map/engine.ts");
    const attribution = mountAttribution();
    createMapEngine("map", { narrow: true });
    fire("load");
    vi.advanceTimersByTime(ATTRIBUTION_COLLAPSE_DELAY_MS - 1);
    expect(attribution.classList.contains("maplibregl-compact-show")).toBe(true);
    vi.advanceTimersByTime(1);
    expect(attribution.classList.contains("maplibregl-compact-show")).toBe(false);
    expect(attribution.classList.contains("maplibregl-compact"), "只拿 compact-show,compact 留著").toBe(true);
  });

  // 計畫 25 Task 3(規格變更):計時改從「署名出現」起算,不是從 load。load 比 MapLibre 補上
  // compact-show 早一步,從 load 起算在慢網路下會在署名出現前到期,之後就永遠不收。
  it("署名還沒出現時不起算;出現之後才從那一刻算 5 秒", async () => {
    const { createMapEngine, ATTRIBUTION_COLLAPSE_DELAY_MS } = await import("../src/map/engine.ts");
    const attribution = mountAttribution({ shown: false });
    createMapEngine("map", { narrow: true });
    fire("load");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(attribution.classList.contains("maplibregl-compact-show"), "還沒出現就不該有人去收").toBe(false);

    revealAttribution(attribution);
    await vi.advanceTimersByTimeAsync(ATTRIBUTION_COLLAPSE_DELAY_MS - 1);
    expect(attribution.classList.contains("maplibregl-compact-show"), "出現後 4.999 秒還在").toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(attribution.classList.contains("maplibregl-compact-show")).toBe(false);
  });

  // 2026-09-12 正式站實測:先早點擊一次,之後點地圖就不收合了,要等 +8.0 秒的計時器
  it("樣式載入完成前的點擊不會用掉「互動後收合」:署名出現後再點地圖,立刻收合", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    const attribution = mountAttribution({ shown: false });
    createMapEngine("map", { narrow: true });
    fire("click"); // 署名還沒出現就點了一下
    expect(state.handlers.click, "監聽不該被這一下拆掉").toHaveLength(1);
    expect(state.handlers.zoomstart).toHaveLength(1);

    revealAttribution(attribution);
    fire("click");
    expect(attribution.classList.contains("maplibregl-compact-show")).toBe(false);
    expect(state.handlers.click, "真的收合之後才拆監聽").toHaveLength(0);
  });

  it("早點擊之後的使用者縮放也還收得掉", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    const attribution = mountAttribution({ shown: false });
    createMapEngine("map", { narrow: true });
    fire("click");
    revealAttribution(attribution);
    fire("zoomstart", { type: "zoomstart", originalEvent: new Event("wheel") });
    expect(attribution.classList.contains("maplibregl-compact-show")).toBe(false);
  });

  it("點地圖立刻收合,並拆掉自己的監聽(之後的 5 秒計時不再做事)", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    const attribution = mountAttribution();
    createMapEngine("map", { narrow: true });
    fire("load");
    fire("click");
    expect(attribution.classList.contains("maplibregl-compact-show")).toBe(false);
    expect(state.handlers.click).toHaveLength(0);
    expect(state.handlers.zoomstart).toHaveLength(0);
  });

  it("使用者縮放(zoomstart 帶 originalEvent)收合;程式化的 fitBounds / flyTo 不算互動", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    const attribution = mountAttribution();
    createMapEngine("map", { narrow: true });
    fire("zoomstart", { type: "zoomstart" });
    expect(attribution.classList.contains("maplibregl-compact-show"), "選場域的 fitBounds 不該把署名收掉").toBe(true);
    fire("zoomstart", { type: "zoomstart", originalEvent: new Event("wheel") });
    expect(attribution.classList.contains("maplibregl-compact-show")).toBe(false);
  });

  it("MapLibre 還沒把控制項放進容器時(找不到 .maplibregl-ctrl-attrib)不炸", async () => {
    const { createMapEngine } = await import("../src/map/engine.ts");
    state.container = document.createElement("div");
    createMapEngine("map", { narrow: true });
    expect(() => fire("click")).not.toThrow();
  });
});
