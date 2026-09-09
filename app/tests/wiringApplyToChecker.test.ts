// 「帶入風險檢查器」:面板上的按鈕依 data-attribute 分流,把選到的東西轉成
// 風險表單的勾選狀態。這一層的價值在於「選了機場旁的場域,表單就自動勾起近機場」——
// 錯了使用者會拿到一個與他實際情境無關的分數。
import { describe, expect, it, vi } from "vitest";
import { wireApplyToChecker } from "../src/map/wiring/applyToChecker.ts";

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

const index = {
  district: vi.fn(() => undefined),
  point: vi.fn((id: string) =>
    id === "p1"
      ? { id, title: "清泉崗機場旁", district: "西屯區", category: "機場", reason: "靠近機場", level: "極高" }
      : undefined,
  ),
  zone: vi.fn((id: string) => (id === "中157" ? GAOMEI : undefined)),
  airspace: vi.fn(() => undefined),
};

const ZONE_SOURCE_URL = "https://traffic.taichung.gov.tw/example";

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
    expect(context).toMatchObject({
      source: "zone",
      // 與側欄清單的 .hit__name 同一份組法
      label: "中157 高美重要濕地",
      restriction: "禁止飛航",
      badgeClass: "badge danger",
      // 選的是場域,不是實際起降座標——文案要靠這個欄位說清楚
      precision: "selected-zone",
      sourceUrl: ZONE_SOURCE_URL,
    });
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
