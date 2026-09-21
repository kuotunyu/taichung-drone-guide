// 「帶入風險檢查器」:面板上的按鈕依 data-attribute 分流,把選到的地點帶進風險表單。
//
// 計畫 22(A03)之前這一層的價值寫成「選了機場旁的場域,表單就自動勾起近機場」。
// 2026-09-10 批次 0 實測,這個「自動」讓 514 個場域 100% 被勾「靠近人群」——公告原文
// 「本區禁止遙控無人機飛航活動」的「活動」命中 legacy 正規表示式。現在推測只當「建議確認」,
// 不改變任何勾選框;這支測試守的就是「不勾」這件事。
import { describe, expect, it, vi } from "vitest";
import {
  buildPointContext,
  buildZoneContext,
  suggestFrom,
  wireApplyToChecker,
  type PanelSource,
} from "../src/map/wiring/applyToChecker.ts";

function setupDom(): HTMLElement {
  document.body.innerHTML = `
    <div id="panel"></div>
    <input type="checkbox" id="nightInput">
    <input type="checkbox" id="airportInput">
    <input type="checkbox" id="crowdInput">
    <input type="checkbox" id="roadInput">
    <input type="checkbox" id="buildingInput">
    <input type="checkbox" id="organizationInput">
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
const RED = {
  name: "臺中清泉崗機場禁止施放範圍",
  color: "紅區",
  severity: "prohibited",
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
  airspace: vi.fn((name: string) => (name === YELLOW.name ? YELLOW : name === RED.name ? RED : undefined)),
};

const ZONE_SOURCE_URL = "https://traffic.taichung.gov.tw/example";
const OFFICIAL_MAP_URL = "https://drone.caa.gov.tw/";
const SELECTED: PanelSource = { kind: "selected" };

function mount(overrides: Record<string, unknown> = {}) {
  const panel = setupDom();
  const onChanged = vi.fn();
  const setDistrictSelectValue = vi.fn();
  const setOfficialContext = vi.fn();
  const setSuggestions = vi.fn();
  wireApplyToChecker({
    panel,
    index: index as never,
    onChanged,
    setDistrictSelectValue,
    setOfficialContext,
    zoneSourceUrl: ZONE_SOURCE_URL,
    officialMapUrl: OFFICIAL_MAP_URL,
    getPanelSource: () => SELECTED,
    setSuggestions,
    ...overrides,
  });
  return { panel, onChanged, setDistrictSelectValue, setOfficialContext, setSuggestions };
}

const checked = (id: string) => (document.getElementById(id) as HTMLInputElement).checked;
const check = (id: string) => {
  (document.getElementById(id) as HTMLInputElement).checked = true;
};

describe("wireApplyToChecker", () => {
  // 計畫 22 改寫。原本斷言「自動勾起近機場」(airportInput.checked === true)——那是 02 文件 A03
  // 明確要求移除的行為,不是預期值錯了。意圖(選了機場旁的標記,系統要提醒機場)保留,
  // 改成「建議確認機場,但不勾」。
  it("選到「機場」相關的標記:建議確認近機場,**但不勾**;並通知呼叫端重算", () => {
    const { panel, onChanged, setDistrictSelectValue, setSuggestions } = mount();

    panel.innerHTML = '<button data-apply-map-point="p1">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-point]")!.click();

    expect(setDistrictSelectValue).toHaveBeenCalledWith("西屯區");
    expect(checked("airportInput")).toBe(false);
    expect(setSuggestions.mock.calls[0]?.[0]).toEqual({
      fields: ["airportInput"],
      basis: "依教學標記「清泉崗機場旁」的描述推測",
    });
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
    // context 記的行政區必須與填進表單的是同一個值,否則帶入當下就被判成「地點已變更」
    expect(context.district).toBe(setDistrictSelectValue.mock.calls[0]?.[0]);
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
    district: "大甲區",
  };

  it("單張場域卡的帶入維持 selected-zone，不把查詢座標當成該卡的座標", () => {
    const context = buildZoneContext(DAJIA as never, DAJIA_CLICK, index as never, urls, NOW);
    expect(context.precision).toBe("selected-zone");
    expect(context.point).toBeUndefined();
    expect(context.entries.map((entry) => entry.label)).toEqual(["中303 大甲淨水廠"]);
    expect(context.capturedAt).toBe(NOW.toISOString());
    expect(context.district).toBe("大甲區");
  });

  it("側欄是選單來的:selected-zone,只有那一項,沒有座標", () => {
    const context = buildZoneContext(DAJIA as never, SELECTED, index as never, urls, NOW);
    expect(context.precision).toBe("selected-zone");
    expect(context.point).toBeUndefined();
    expect(context.entries).toHaveLength(1);
    expect(context.capturedAt).toBe(NOW.toISOString());
    expect(context.district).toBe("大甲區");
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

describe("buildPointContext", () => {
  const urls = { zoneSourceUrl: ZONE_SOURCE_URL, officialMapUrl: OFFICIAL_MAP_URL };
  const source = (hits: { kind: "zone" | "airspace"; id: string }[], district: string | null): PanelSource => ({
    kind: "point",
    point: [120.6217, 24.2647],
    hits,
    queriedAt: "2026-09-21T03:00:00.000Z",
    district,
  });

  it("CAA-only: 使用同次查詢的座標、行政區、時間與紅區命中", () => {
    const context = buildPointContext(source([{ kind: "airspace", id: RED.name }], "清水區"), index as never, urls);
    expect(context).toMatchObject({
      precision: "point",
      point: [120.6217, 24.2647],
      capturedAt: "2026-09-21T03:00:00.000Z",
      district: "清水區",
    });
    expect(context?.entries.map((entry) => `${entry.source}:${entry.label}`)).toEqual([`airspace:${RED.name}`]);
  });

  it("mixed: 帶入全部來源，只依來源種類與 id 去重", () => {
    const context = buildPointContext(
      source(
        [
          { kind: "zone", id: "中303" },
          { kind: "airspace", id: YELLOW.name },
          { kind: "zone", id: "中303" },
        ],
        "大甲區",
      ),
      index as never,
      urls,
    );
    expect(context?.entries.map((entry) => entry.source)).toEqual(["zone", "airspace"]);
  });

  it("市府only: 建立 point context", () => {
    expect(buildPointContext(source([{ kind: "zone", id: "中303" }], "大甲區"), index as never, urls)?.entries).toHaveLength(1);
  });

  it.each([
    ["selected-only", SELECTED],
    ["界外", source([{ kind: "airspace", id: RED.name }], null)],
    ["無資料", source([], "清水區")],
  ])("%s: 不建立 point context", (_name, panelSource) => {
    expect(buildPointContext(panelSource, index as never, urls)).toBeNull();
  });
});

describe("wireApplyToChecker:依側欄來源決定精確度", () => {
  it("點座標查詢之後按 query-level 帶入:setOfficialContext 收到 point 與兩項", () => {
    const source: PanelSource = {
      kind: "point",
      point: [120.626902, 24.339611],
      hits: [
        { kind: "zone", id: "中303" },
        { kind: "airspace", id: YELLOW.name },
      ],
      queriedAt: "2026-09-10T06:23:00.000Z",
      district: "大甲區",
    };
    const { panel, setOfficialContext } = mount({ getPanelSource: () => source });
    panel.innerHTML = '<button data-apply-map-query>帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-query]")!.click();
    const context = setOfficialContext.mock.calls[0]?.[0];
    expect(context.precision).toBe("point");
    expect(context.entries).toHaveLength(2);
  });
});

// ---- 計畫 22(A03):帶入不再替使用者勾環境條件 ----
describe("wireApplyToChecker:不勾選,只建議", () => {
  it("帶入 中303:一個框都不勾;不建議人群(公告原文的「飛航活動」不再餵給推測)", () => {
    const { panel, setSuggestions } = mount();
    panel.innerHTML = '<button data-apply-map-zone="中303">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-zone]")!.click();

    for (const id of ["nightInput", "crowdInput", "buildingInput", "roadInput", "airportInput"]) {
      expect(checked(id), id).toBe(false);
    }
    const suggestion = setSuggestions.mock.calls[0]?.[0];
    expect(suggestion.fields).not.toContain("crowdInput");
    expect(suggestion.basis).toBe("依場域「中303 大甲淨水廠」的名稱推測");
  });

  it("換到新地點:清掉上一個地點的四個環境條件;夜間與法人用途跟地點無關,保留", () => {
    const { panel } = mount();
    ["crowdInput", "buildingInput", "roadInput", "airportInput", "nightInput", "organizationInput"].forEach(check);

    panel.innerHTML = '<button data-apply-map-zone="中303">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-zone]")!.click();

    expect(["crowdInput", "buildingInput", "roadInput", "airportInput"].map(checked)).toEqual([false, false, false, false]);
    expect(checked("nightInput")).toBe(true);
    expect(checked("organizationInput")).toBe(true);
  });

  it("帶入行政區:不碰任何勾選框(舊版也不碰),只清掉上一次的建議", () => {
    const { panel, setSuggestions } = mount();
    ["crowdInput", "roadInput"].forEach(check);
    panel.innerHTML = '<button data-apply-map-district="西屯區">帶入</button>';
    panel.querySelector<HTMLElement>("[data-apply-map-district]")!.click();

    expect(checked("crowdInput")).toBe(true);
    expect(checked("roadInput")).toBe(true);
    expect(setSuggestions).toHaveBeenCalledWith(null);
  });
});

describe("suggestFrom", () => {
  it("公告原文本身會被 legacy 正規表示式推測成人群——這就是不餵它的理由", () => {
    // 批次 0:514 個場域的公告原文幾乎都是這一句,「活動」命中 /人群|活動|…/
    expect(suggestFrom("本區禁止遙控無人機飛航活動。", "x").fields).toEqual(["crowdInput"]);
  });

  // 例子全部取自交付檔的真實場域名稱(2026-09-10 對 no-fly-zones.geojson 查過)
  it("只用名稱:大甲淨水廠沒有任何建議;高鐵建議道路;飛行場建議機場", () => {
    expect(suggestFrom("大甲淨水廠 大甲區", "x").fields).toEqual([]);
    expect(suggestFrom("高鐵-臺中 烏日區", "x").fields).toEqual(["roadInput"]);
    expect(suggestFrom("亞拓飛行場 后里區", "x").fields).toEqual(["airportInput"]);
  });

  it("名稱推測仍有誤判——所以只能當建議,不能自動勾", () => {
    // 「機場禁止**活動**區」:活動命中人群;「臺中**港**風力發電站」:港命中道路(legacy 的「港」本意是港區)。
    // 這兩種都只會出現「建議確認」,使用者看了現場自己決定——這正是 02 文件 A03 要的。
    expect(suggestFrom("陸軍新社機場禁止活動區 新社區", "x").fields).toEqual(["crowdInput", "airportInput"]);
    expect(suggestFrom("臺中港風力發電站5號機 梧棲區", "x").fields).toEqual(["roadInput"]);
  });

  it("夜間:只看文字本身,不沿用原本的夜間勾選(legacy 的 previousNight 傳 false)", () => {
    expect(suggestFrom("燈會", "x").fields).toEqual(["nightInput"]);
    expect(suggestFrom("一般場域", "x").fields).toEqual([]);
  });
});
