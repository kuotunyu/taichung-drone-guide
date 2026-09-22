// 計畫 22(A08):舊結果失效。
//
// 2026-09-10 基線實測:帶入後把重量改成 2500 不送出,畫面照樣「25 中風險」、沒有任何提示;
// 手動改行政區,帶入的官方限制直接消失。這支檔案鎖三件事:
// 1. 「過期」是比較出來的(改回原值就不再過期),不是事件開關
// 2. applyStaleMarks 只在狀態真的改變時才動 DOM(結果區是 aria-live,重插會被一直重唸)
// 3. 分數出現的另外兩處——KPI 與洞察——同步說「待重新計算」,不再把舊分數叫做「目前」
import { beforeEach, describe, expect, it } from "vitest";
import { calculateRisk } from "../src/core/rules.ts";
import {
  applyStaleMarks,
  buildInvalidRiskResult,
  buildOfficialContextHtml,
  buildRiskResult,
  isLocationStale,
  isRiskInputStale,
  locationStaleText,
  readRiskInput,
  RISK_STALE_TEXT,
} from "../src/sections/riskChecker.ts";
import { computeKpiCards, heroOfficialState, NOT_EVALUATED, RISK_STALE } from "../src/sections/kpis.ts";
import { computeInsights } from "../src/sections/insights.ts";
import type { OfficialContext, RiskInput } from "../src/types.ts";

const INPUT: RiskInput = {
  district: "大甲區",
  purpose: "休閒空拍",
  droneWeight: 249,
  altitude: 40,
  isNight: false,
  nearCrowd: false,
  nearBuilding: false,
  nearRoad: false,
  nearAirport: false,
  isOrganizationUse: false,
};

const DAJIA: OfficialContext = {
  precision: "selected-zone",
  entries: [
    {
      source: "zone",
      label: "中303 大甲淨水廠",
      restriction: "禁止飛航",
      badgeClass: "badge danger",
      sourceUrl: "https://traffic.taichung.gov.tw/example",
      sourceLabel: "臺中市政府公告",
      timing: "always",
    },
  ],
  capturedAt: "2026-09-10T06:00:00.000Z",
  district: "大甲區",
};

const risk = calculateRisk(INPUT, []);

describe("isRiskInputStale:比較出來的,不是事件開關", () => {
  it("沒有結果(snapshot 是 null):不會過期——沒有舊結果可以過期", () => {
    expect(isRiskInputStale(null, { ...INPUT, droneWeight: 2500 })).toBe(false);
  });

  it("與算分時的表單相同:不過期", () => {
    expect(isRiskInputStale(INPUT, { ...INPUT })).toBe(false);
  });

  it("任何一格不同就過期:重量、高度、用途、行政區、每一個勾選框", () => {
    const changes: Partial<RiskInput>[] = [
      { droneWeight: 2500 },
      { altitude: 121 },
      { purpose: "商業拍攝" },
      { district: "西屯區" },
      { isNight: true },
      { nearCrowd: true },
      { nearBuilding: true },
      { nearRoad: true },
      { nearAirport: true },
      { isOrganizationUse: true },
    ];
    for (const change of changes) {
      expect(isRiskInputStale(INPUT, { ...INPUT, ...change }), JSON.stringify(change)).toBe(true);
    }
  });

  it("改掉又改回原值:不再過期(事件開關會留下一個消不掉的警告)", () => {
    const edited = { ...INPUT, droneWeight: 2500 };
    expect(isRiskInputStale(INPUT, edited)).toBe(true);
    expect(isRiskInputStale(INPUT, { ...edited, droneWeight: 249 })).toBe(false);
  });

  // 規則 19:比較用的欄位清單是 readRiskInput 回傳欄位的另一份抄本。哪天 readRiskInput 多一格,
  // 清單沒跟上,那一格改了就永遠不會被標成過期——平常的使用路徑看不出來。
  it("readRiskInput 回傳的每一個欄位都會被比到", () => {
    document.body.innerHTML =
      '<select id="districtInput"><option>大甲區</option></select>' +
      '<select id="purposeInput"><option>休閒空拍</option></select>' +
      '<input id="weightInput" value="249" /><input id="altitudeInput" value="40" />' +
      ["nightInput", "crowdInput", "buildingInput", "roadInput", "airportInput", "organizationInput"]
        .map((id) => `<input type="checkbox" id="${id}" />`)
        .join("");
    const input = readRiskInput();
    expect(Object.keys(input).length).toBeGreaterThanOrEqual(10);
    for (const [key, value] of Object.entries(input)) {
      const changed = { ...input, [key]: typeof value === "boolean" ? !value : `${String(value)}-changed` };
      expect(isRiskInputStale(input, changed), key).toBe(true);
    }
  });
});

describe("isLocationStale", () => {
  it("沒有帶入官方限制:不會過期", () => {
    expect(isLocationStale(null, "西屯區")).toBe(false);
  });

  it("表單還是帶入時那一區:不過期;改到別區:過期;改回來:不過期", () => {
    expect(isLocationStale(DAJIA, "大甲區")).toBe(false);
    expect(isLocationStale(DAJIA, "西屯區")).toBe(true);
    expect(isLocationStale(DAJIA, "大甲區")).toBe(false);
  });
});

describe("buildOfficialContextHtml:區塊記下它對應的行政區", () => {
  it("data-district(applyStaleMarks 據此說出是哪一區),並逸出", () => {
    expect(buildOfficialContextHtml(DAJIA)).toMatch(/^<section class="official-context" [^>]*data-district="大甲區"/);
    expect(buildOfficialContextHtml({ ...DAJIA, district: '"><img src=x>' })).not.toContain("<img");
  });
});

describe("applyStaleMarks(DOM)", () => {
  let container: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = '<aside id="riskResult" aria-live="polite"></aside>';
    container = document.getElementById("riskResult")!;
    container.innerHTML = buildRiskResult(risk, DAJIA);
  });
  const riskNotice = () => container.querySelector(".result-stale");
  const locationNotice = () => container.querySelector(".official-context__stale");

  it("結果過期:分數環正上方一行提示,分數環與等級標成 is-stale", () => {
    applyStaleMarks(container, { risk: true, location: false });
    expect(riskNotice()?.textContent).toBe(RISK_STALE_TEXT);
    expect(riskNotice()?.nextElementSibling?.classList.contains("score-ring")).toBe(true);
    // 官方限制仍在提示之前:使用者第一眼看到的還是公告
    const order = container.querySelector(".official-context")!.compareDocumentPosition(riskNotice()!);
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector(".score-ring")!.classList.contains("is-stale")).toBe(true);
    expect(container.querySelector(".score-ring + p")!.classList.contains("is-stale")).toBe(true);
    expect(container.querySelector(".score-ring + p .badge")).not.toBeNull();
    // 地點沒變:官方限制不加地點提示
    expect(locationNotice()).toBeNull();
  });

  it("重複呼叫不重插:同一個節點留著(aria-live 才不會每打一個字就重唸一次)", () => {
    applyStaleMarks(container, { risk: true, location: true });
    const [first, firstLocation] = [riskNotice(), locationNotice()];
    applyStaleMarks(container, { risk: true, location: true });
    applyStaleMarks(container, { risk: true, location: true });
    expect(container.querySelectorAll(".result-stale")).toHaveLength(1);
    expect(container.querySelectorAll(".official-context__stale")).toHaveLength(1);
    expect(riskNotice()).toBe(first);
    expect(locationNotice()).toBe(firstLocation);
  });

  it("不再過期:提示與 is-stale 都拿掉", () => {
    applyStaleMarks(container, { risk: true, location: true });
    applyStaleMarks(container, { risk: false, location: false });
    expect(riskNotice()).toBeNull();
    expect(locationNotice()).toBeNull();
    expect(container.querySelectorAll(".is-stale")).toHaveLength(0);
  });

  it("地點過期:官方限制區塊**保留**,標題下方一行說明,並說出是哪一區", () => {
    applyStaleMarks(container, { risk: true, location: true });
    const official = container.querySelector(".official-context")!;
    expect(official.textContent).toContain("中303 大甲淨水廠");
    expect(official.classList.contains("is-stale")).toBe(true);
    expect(official.querySelector("h3")!.nextElementSibling).toBe(locationNotice());
    expect(locationNotice()?.textContent).toBe(locationStaleText("大甲區"));
    expect(locationNotice()?.textContent).toContain("地點已變更,請重新選點查詢");
    expect(locationNotice()?.textContent).toContain("(大甲區)");
  });

  it("沒有分數環(輸入無效 / 尚未產生):不加結果過期提示;官方限制照樣可以標地點過期", () => {
    container.innerHTML = buildInvalidRiskResult(DAJIA);
    applyStaleMarks(container, { risk: true, location: true });
    expect(riskNotice()).toBeNull();
    expect(locationNotice()).not.toBeNull();

    container.innerHTML = buildRiskResult(null);
    applyStaleMarks(container, { risk: true, location: true });
    expect(riskNotice()).toBeNull();
    expect(locationNotice()).toBeNull();
  });

  it("沒有 data-district 時也說得通(不會印出空括號)", () => {
    expect(locationStaleText("")).toBe("地點已變更,請重新選點查詢。下列公告是先前帶入的地點的資訊。");
  });

  it("提示文字不含准駁用語(MAINTENANCE 規則 2)", () => {
    applyStaleMarks(container, { risk: true, location: true });
    expect(container.textContent).not.toMatch(/可以飛|合法|安全通過/);
    expect(RISK_STALE_TEXT + locationStaleText("大甲區")).not.toMatch(/可以飛|合法|安全通過/);
  });
});

describe("輸入條件提示分數出現的另外兩處:KPI 與洞察", () => {
  const kpiInputs = {
    rulesCount: 1,
    officialZoneCount: 514,
    officialZoneLabel: "2026.07 官方禁限區",
    checklistCount: 1,
    scenarios: [],
  };
  const riskCard = (cards: ReturnType<typeof computeKpiCards>) => cards[5]!.value;

  it("KPI「使用者目前輸入條件提示分數」:過期時「待重新計算」,不傳時與改前相同", () => {
    expect(riskCard(computeKpiCards({ ...kpiInputs, lastRisk: risk, riskStale: true }))).toBe(RISK_STALE);
    expect(riskCard(computeKpiCards({ ...kpiInputs, lastRisk: risk }))).toBe(risk.score);
    expect(riskCard(computeKpiCards({ ...kpiInputs, lastRisk: risk, riskStale: false }))).toBe(risk.score);
    // 沒有結果時是「尚未評估」,不是「待重新計算」——沒有舊分數可以過期
    expect(riskCard(computeKpiCards({ ...kpiInputs, lastRisk: null, riskStale: true }))).toBe(NOT_EVALUATED);
  });

  it("KPI「官方查詢」:地點過期時「待重新查詢」;沒有 context 時第三個參數無作用", () => {
    expect(heroOfficialState(risk, DAJIA, true)).toBe("待重新查詢");
    expect(heroOfficialState(risk, DAJIA, false)).toBe("已選場域:禁止飛航");
    expect(heroOfficialState(risk, DAJIA)).toBe("已選場域:禁止飛航");
    expect(heroOfficialState(null, null, true)).toBe("待查詢");
  });

  it("洞察最後一則:過期時不再說「目前輸入條件分數為…」", () => {
    const base = {
      zones: [],
      scenarios: [],
      checklistItems: [],
      checkedIds: new Set<string>(),
      droneRules: [],
      officialData: { monthLabel: "2026 年 7 月", zoneCount: 514 },
      lastRisk: risk,
    };
    expect(computeInsights({ ...base, riskStale: true }).at(-1)).toBe("任務條件已變更，分數待重新計算。");
    expect(computeInsights(base).at(-1)).toContain(`目前輸入條件分數為 ${risk.score}`);
    expect(computeInsights({ ...base, lastRisk: null, riskStale: true }).at(-1)).toContain("尚未輸入自訂任務");
  });
});
