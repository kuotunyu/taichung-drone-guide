// 「帶入風險檢查器」:面板上的按鈕依 data-attribute 分流,把選到的東西轉成
// 風險表單的勾選狀態。這一層的價值在於「選了機場旁的場域,表單就自動勾起近機場」——
// 錯了使用者會拿到一個與他實際情境無關的分數。
import { describe, expect, it, vi } from "vitest";
import { buildZoneContext, wireApplyToChecker, type PanelSource } from "../src/map/wiring/applyToChecker.ts";

function setupDom(): HTMLElement {
  document.body.innerHTML = `
    <div id="panel"></div>
    <input type="checkbox" id="nightInput">
    <input type="checkbox" id="airportInput">
    <input type="checkbox" id="crowdInput">
    <input type="checkbox" id="roadInput">
    <input type="checkbox" id="buildingInput">
  `;
  return document.getElementById("panel") as HTMLElement;
}

const GAOMEI = {
  id: "中157",
  name: "高美重要濕地",
  district: "清水區",
  restriction: "prohibited",
  restrictionText: "本區禁止遙控無人機飛航活動。",
};

const DAJIA = {
  id: "中303",
  name: "大甲淨水廠",
  district: "大甲區",
  restriction: "prohibited",
  restrictionText: "本區禁止遙控無人機飛航活動。",
};
const EVENT_ZONE = {
  id: "中509-1",
  name: "中科超高壓變電所",
  district: "西屯區",
  restriction: "event-restricted",
  restrictionText: "演習期間或重大事件發生後,本區禁止遙控無人機飛航活動。",
};
const YELLOW = {
  name: "臺中清泉崗機場200呎以上禁止施放範圍",
  color: "黃區",
  severity: "altitude",
};

const ZONES: Record<string, unknown> = { 中157: GAOMEI, 中303: DAJIA, "中509-1": EVENT_ZONE };
const index = {
  district: vi.fn(() => undefined),
  point: vi.fn((id: string) =>
    id === "p1"
      ? { id, title: "清泉崗機場旁", district: "西屯區", category: "機場", reason: "靠近機場", level: "極高" }
      : undefined,
  ),
  zone: vi.fn((id: string) => ZONES[id]),
  airspace: vi.fn((name: string) => (name === YELLOW.name ? YELLOW : undefined)),
};

const ZONE_SOURCE_URL = "https://traffic.taichung.gov.tw/example";
const OFFICIAL_MAP_URL = "https://drone.caa.gov.tw/";
const SELECTED: PanelSource = { kind: "selected" };

function mount(overrides: Record<string, unknown> = {}) {
  const panel = setupDom();
  const onChanged = vi.fn();
  const setDistrictSelectValue = vi.fn();
  const setOfficialContext = vi.fn();
  wireApplyToChecker({
    panel,
    index: index as never,
    onChanged,
    setDistrictSelectValue,
    setOfficialContext,
    zoneSourceUrl: ZONE_SOURCE_URL,
    officialMapUrl: OFFICIAL_MAP_URL,
    getPanelSource: () => SELECTED,
    ...overrides,
  });
  return { panel, onChanged, setDistrictSelectValue, setOfficialContext };
}

describe("wireApplyToChecker", () => {
  it("選到「機場」相關的標記時,自動勾起近機場,並通知呼叫端重算", () => {
    const { panel, onChanged, setDistrictSelectValue } = mount();

    panel.innerHTML = '<button data-apply-map-point="p1">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-point]")!.click();

    expect(setDistrictSelectValue).toHaveBeenCalledWith("西屯區");
    expect((document.getElementById("airportInput") as HTMLInputElement).checked).toBe(true);
    expect(onChanged).toHaveBeenCalled();
  });

  it("點面板上其他地方不會誤觸", () => {
    const { panel, onChanged } = mount();
    panel.innerHTML = "<p>沒有按鈕</p>";
    panel.querySelector("p")!.click();
    expect(onChanged).not.toHaveBeenCalled();
  });
});

// ---- 計畫 21(U02):官方限制與教學分數分開保存 ----
describe("wireApplyToChecker:officialContext", () => {
  it("帶入官方場域:記下名稱、徽章、來源與精確度", () => {
    const { panel, setOfficialContext, setDistrictSelectValue } = mount();
    panel.innerHTML = '<button data-apply-map-zone="中157">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-zone]")!.click();

    expect(setDistrictSelectValue).toHaveBeenCalledWith("清水區");
    const context = setOfficialContext.mock.calls[0]?.[0];
    // 選的是場域,不是實際起降座標——文案要靠這個欄位說清楚
    expect(context.precision).toBe("selected-zone");
    expect(context.point).toBeUndefined();
    expect(context.entries).toEqual([
      {
        source: "zone",
        // 與側欄清單的 .hit__name 同一份組法
        label: "中157 高美重要濕地",
        restriction: "禁止飛航",
        badgeClass: "badge danger",
        sourceUrl: ZONE_SOURCE_URL,
        sourceLabel: "臺中市政府公告",
        timing: "always",
      },
    ]);
    expect(Number.isNaN(Date.parse(context.capturedAt))).toBe(false);
  });

  it("帶入教學標記:context 設成 null——demo 資料不能冒充官方限制", () => {
    const { panel, setOfficialContext } = mount();
    panel.innerHTML = '<button data-apply-map-point="p1">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-point]")!.click();
    expect(setOfficialContext).toHaveBeenCalledWith(null);
  });

  it("帶入行政區:context 設成 null——行政區不是公告的限制範圍", () => {
    const { panel, setOfficialContext } = mount();
    panel.innerHTML = '<button data-apply-map-district="西屯區">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-district]")!.click();
    expect(setOfficialContext).toHaveBeenCalledWith(null);
  });

  it("查不到的場域:不設 context,也不通知重算", () => {
    const { panel, setOfficialContext, onChanged } = mount();
    panel.innerHTML = '<button data-apply-map-zone="不存在">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-zone]")!.click();
    expect(setOfficialContext).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });
});

// ---- 計畫 22(A01):點座標帶入 vs 已選場域帶入 ----
describe("buildZoneContext", () => {
  const urls = { zoneSourceUrl: ZONE_SOURCE_URL, officialMapUrl: OFFICIAL_MAP_URL };
  const NOW = new Date("2026-09-10T06:30:00.000Z");
  /** 在中303 範圍內點地圖:2026-09-10 實測命中市府中303 + 民航局 200 呎黃區 */
  const DAJIA_CLICK: PanelSource = {
    kind: "point",
    point: [120.626902, 24.339611],
    hits: [
      { kind: "zone", id: "中303" },
      { kind: "airspace", id: YELLOW.name },
    ],
    queriedAt: "2026-09-10T06:23:00.000Z",
  };

  it("側欄是點座標查詢、而且帶入的就是其中一項:point,帶座標與**全部**命中", () => {
    const context = buildZoneContext(DAJIA as never, DAJIA_CLICK, index as never, urls, NOW);
    expect(context.precision).toBe("point");
    expect(context.point).toEqual([120.626902, 24.339611]);
    expect(context.entries.map((entry) => entry.label)).toEqual([
      "中303 大甲淨水廠",
      "臺中清泉崗機場200呎以上禁止施放範圍",
    ]);
    // 民航局那一項:徽章與連結跟側欄清單同一份
    expect(context.entries[1]).toMatchObject({
      source: "airspace",
      restriction: "黃區",
      badgeClass: "badge high",
      sourceUrl: OFFICIAL_MAP_URL,
      sourceLabel: "民航局即時狀態",
    });
    // 查詢時間是那次點擊的時間,不是帶入的時間
    expect(context.capturedAt).toBe(DAJIA_CLICK.kind === "point" ? DAJIA_CLICK.queriedAt : "");
  });

  it("側欄是選單來的:selected-zone,只有那一項,沒有座標", () => {
    const context = buildZoneContext(DAJIA as never, SELECTED, index as never, urls, NOW);
    expect(context.precision).toBe("selected-zone");
    expect(context.point).toBeUndefined();
    expect(context.entries).toHaveLength(1);
    expect(context.capturedAt).toBe(NOW.toISOString());
  });

  it("點座標查詢、但帶入的場域不在那次的幾何命中裡(例如低 zoom 點到圖示):退回 selected-zone", () => {
    const context = buildZoneContext(GAOMEI as never, DAJIA_CLICK, index as never, urls, NOW);
    expect(context.precision).toBe("selected-zone");
    expect(context.entries.map((entry) => entry.label)).toEqual(["中157 高美重要濕地"]);
  });

  it("演習期間的場域:timing 是 event(結果區據此說「時段狀態待確認」)", () => {
    const context = buildZoneContext(EVENT_ZONE as never, SELECTED, index as never, urls, NOW);
    expect(context.entries[0]).toMatchObject({ restriction: "演習期間限制", timing: "event" });
  });
});

describe("wireApplyToChecker:依側欄來源決定精確度", () => {
  it("點座標查詢之後按帶入:setOfficialContext 收到 point 與兩項", () => {
    const source: PanelSource = {
      kind: "point",
      point: [120.626902, 24.339611],
      hits: [
        { kind: "zone", id: "中303" },
        { kind: "airspace", id: YELLOW.name },
      ],
      queriedAt: "2026-09-10T06:23:00.000Z",
    };
    const { panel, setOfficialContext } = mount({ getPanelSource: () => source });
    panel.innerHTML = '<button data-apply-map-zone="中303">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-zone]")!.click();
    const context = setOfficialContext.mock.calls[0]?.[0];
    expect(context.precision).toBe("point");
    expect(context.entries).toHaveLength(2);
  });
});
