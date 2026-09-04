// rules.ts 移植保真測試。
// 第一層:legacy fixture 逐位對照(fixture 由 generate-legacy-fixtures.mjs 實際執行舊版 js 產生)。
// 第二層:README 計分表逐條獨立驗證(不依賴 fixture,防 fixture 產生器與實作同錯)。
import { describe, expect, it } from "vitest";
import { calculateRisk, evaluateScenario, getDroneType, getRiskLevel } from "../src/core/rules.ts";
import type { DemoZone, DroneType, FlightScenario, RiskInput, RiskResult } from "../src/types.ts";
import fixtureJson from "./fixtures/legacy-rules.fixture.json";

interface LegacyFixture {
  data: {
    taichungRiskZones: DemoZone[];
    droneTypes: DroneType[];
    flightScenarios: FlightScenario[];
  };
  calculateRiskCases: { label: string; input: RiskInput; output: RiskResult }[];
  scenarioCases: { id: string; scenario: FlightScenario; output: RiskResult }[];
  droneTypeCases: { weight: number; isOrg: boolean; outputId: string | null }[];
  riskLevelCases: { score: number; output: ReturnType<typeof getRiskLevel> }[];
}

const fixture = fixtureJson as unknown as LegacyFixture;
const ZONES = fixture.data.taichungRiskZones;
const TYPES = fixture.data.droneTypes;

describe("legacy 保真對照(fixture 由舊版 js 實際執行產生)", () => {
  it("fixture 應載有真實資料(zones 42 / droneTypes 5 / scenarios 25)", () => {
    expect(ZONES).toHaveLength(42);
    expect(TYPES).toHaveLength(5);
    expect(fixture.data.flightScenarios).toHaveLength(25);
  });

  for (const { label, input, output } of fixture.calculateRiskCases) {
    it(`calculateRisk 與舊版一致:${label}`, () => {
      expect(calculateRisk(input, ZONES)).toEqual(output);
    });
  }

  for (const { id, scenario, output } of fixture.scenarioCases) {
    it(`evaluateScenario 與舊版一致:${id}`, () => {
      expect(evaluateScenario(scenario, ZONES)).toEqual(output);
    });
  }

  it("getDroneType 全重量矩陣與舊版一致(18 組)", () => {
    for (const { weight, isOrg, outputId } of fixture.droneTypeCases) {
      expect(getDroneType(weight, isOrg, TYPES)?.id ?? null).toBe(outputId);
    }
  });

  it("getRiskLevel 邊界與舊版一致(10 組)", () => {
    for (const { score, output } of fixture.riskLevelCases) {
      expect(getRiskLevel(score)).toEqual(output);
    }
  });

  it("已知 legacy 資料不一致:10 筆情境的預存 riskScore 與引擎實算不同(舊站 UI 未使用該欄位)", () => {
    // legacy app.js:1910 getScenarioRows() 一律即時呼叫 evaluateScenario 重算(computedScore),
    // data.js 預存的 riskScore 是未被畫面使用的過時欄位(多筆恰差 20 分,推測是
    // 「建築巡檢/災害勘查視為法人用途 +20」規則後補、預存值未重算所致)。
    // 本測試明文鎖定這份不一致清單:若未來 A3 重生內容資料或上游修正,此測試會提醒同步更新。
    const staleIds = fixture.data.flightScenarios
      .filter((scenario) => evaluateScenario(scenario, ZONES).score !== scenario.riskScore)
      .map((scenario) => scenario.id);
    expect(staleIds).toEqual([
      "scenario-002",
      "scenario-004",
      "scenario-007",
      "scenario-009",
      "scenario-014",
      "scenario-018",
      "scenario-019",
      "scenario-020",
      "scenario-023",
      "scenario-025",
    ]);
  });
});

describe("README 計分表逐條驗證(zones 注入空陣列,隔離單一規則)", () => {
  const score = (input: RiskInput) => calculateRisk(input, []).score;

  it("高度 >120m 加 30;>60m 加 15;60m 以下不加", () => {
    expect(score({ altitude: 121 })).toBe(30);
    expect(score({ altitude: 120 })).toBe(15); // 120 不超過 120,落入 >60 分支
    expect(score({ altitude: 61 })).toBe(15);
    expect(score({ altitude: 60 })).toBe(0);
  });

  it("夜間 +20 / 人群 +25 / 建物 +15 / 道路 +20 / 機場 +40", () => {
    expect(score({ isNight: true })).toBe(20);
    expect(score({ nearCrowd: true })).toBe(25);
    expect(score({ nearBuilding: true })).toBe(15);
    expect(score({ nearRoad: true })).toBe(20);
    expect(score({ nearAirport: true })).toBe(40);
  });

  it("重量 ≥250g +10(registration);≥2kg +20(license+registration);249g 不加", () => {
    const at249 = calculateRisk({ droneWeight: 249 }, []);
    expect(at249.score).toBe(0);
    expect(at249.flags.registration).toBe(false);

    const at250 = calculateRisk({ droneWeight: 250 }, []);
    expect(at250.score).toBe(10);
    expect(at250.flags).toMatchObject({ registration: true, license: false });

    const at2000 = calculateRisk({ droneWeight: 2000 }, []);
    expect(at2000.score).toBe(20);
    expect(at2000.flags).toMatchObject({ registration: true, license: true });
  });

  it("droneWeight 為 falsy 時退回 weight 欄位(legacy 相容)", () => {
    expect(calculateRisk({ weight: 2500 }, []).flags.license).toBe(true);
  });

  it("法人用途 +20(application);商業攝影/活動拍攝 +15(application);其他用途不加", () => {
    const org = calculateRisk({ isOrganizationUse: true }, []);
    expect(org.score).toBe(20);
    expect(org.flags.application).toBe(true);

    expect(score({ purpose: "商業攝影" })).toBe(15);
    expect(score({ purpose: "活動拍攝" })).toBe(15);
    expect(score({ purpose: "休閒娛樂" })).toBe(0);
  });

  it("等級門檻:0-24 低 / 25-49 中 / 50-74 高 / 75-100 極高", () => {
    expect(getRiskLevel(24).label).toBe("低");
    expect(getRiskLevel(25).label).toBe("中");
    expect(getRiskLevel(49).label).toBe("中");
    expect(getRiskLevel(50).label).toBe("高");
    expect(getRiskLevel(74).label).toBe("高");
    expect(getRiskLevel(75).label).toBe("極高");
  });

  it("總分 clamp 於 100;全開條件時仍為 100", () => {
    const maxed = calculateRisk(
      {
        altitude: 200,
        droneWeight: 3000,
        purpose: "商業攝影",
        isNight: true,
        nearCrowd: true,
        nearBuilding: true,
        nearRoad: true,
        nearAirport: true,
        isOrganizationUse: true,
      },
      [],
    );
    expect(maxed.score).toBe(100);
    expect(maxed.level.label).toBe("極高");
  });

  it("無任何加分項時仍回傳一筆 0 分說明理由", () => {
    const empty = calculateRisk({}, []);
    expect(empty.reasons).toHaveLength(1);
    expect(empty.reasons[0]?.points).toBe(0);
  });

  it("officialCheck 三種觸發:機場 / 高風險場域命中 / 分數 ≥50", () => {
    expect(calculateRisk({ nearAirport: true }, []).flags.officialCheck).toBe(true);
    expect(calculateRisk({ isNight: true, nearCrowd: true, nearRoad: true }, []).flags.officialCheck).toBe(true); // 65 分
    const zoneHit: DemoZone[] = [
      { id: "z1", name: "測試", district: "西屯區", zoneType: "人群聚集區", riskLevel: "高", reason: "-", suggestedAction: "-", needOfficialCheck: false },
    ];
    const viaZone = calculateRisk({ district: "西屯區", nearCrowd: true }, zoneHit);
    expect(viaZone.score).toBe(25); // 分數未達 50、無機場,officialCheck 由場域風險觸發
    expect(viaZone.flags.officialCheck).toBe(true);
  });
});

describe("findRelevantZones 行為(經由 calculateRisk.matchedZones 觀察)", () => {
  const mkZone = (id: string, district: string, zoneType: string, riskLevel = "中"): DemoZone => ({
    id,
    name: id,
    district,
    zoneType,
    riskLevel,
    reason: "-",
    suggestedAction: "-",
    needOfficialCheck: false,
  });

  it("依 district 過濾;district 空字串時不過濾", () => {
    const zones = [mkZone("a", "西屯區", "車站"), mkZone("b", "北區", "車站")];
    const hit = calculateRisk({ district: "西屯區", nearRoad: true }, zones);
    expect(hit.matchedZones.map((z) => z.id)).toEqual(["a"]);
    const all = calculateRisk({ nearRoad: true }, zones);
    expect(all.matchedZones.map((z) => z.id)).toEqual(["a", "b"]);
  });

  it("zoneType 對應:機場→機場周邊;人群→人群聚集區;道路→鐵路/高速公路/車站;建物→活動場館/政府機關/醫院", () => {
    const zones = [
      mkZone("airport", "沙鹿區", "機場周邊"),
      mkZone("crowd", "沙鹿區", "人群聚集區"),
      mkZone("rail", "沙鹿區", "鐵路"),
      mkZone("hwy", "沙鹿區", "高速公路"),
      mkZone("station", "沙鹿區", "車站"),
      mkZone("venue", "沙鹿區", "活動場館"),
      mkZone("gov", "沙鹿區", "政府機關"),
      mkZone("hosp", "沙鹿區", "醫院"),
      mkZone("other", "沙鹿區", "河濱綠地"),
    ];
    expect(
      calculateRisk({ district: "沙鹿區", nearAirport: true }, zones).matchedZones.map((z) => z.id),
    ).toEqual(["airport"]);
    expect(
      calculateRisk({ district: "沙鹿區", nearCrowd: true }, zones).matchedZones.map((z) => z.id),
    ).toEqual(["crowd"]);
    expect(
      calculateRisk({ district: "沙鹿區", nearRoad: true }, zones).matchedZones.map((z) => z.id),
    ).toEqual(["rail", "hwy", "station"]);
    expect(
      calculateRisk({ district: "沙鹿區", nearBuilding: true }, zones).matchedZones.map((z) => z.id),
    ).toEqual(["venue", "gov", "hosp"]);
  });

  it("無條件命中時 fallback 至該區前 3 筆;matchedZones 上限 5 筆", () => {
    const zones = Array.from({ length: 8 }, (_, i) => mkZone(`z${i}`, "北屯區", "河濱綠地"));
    const fallback = calculateRisk({ district: "北屯區" }, zones);
    expect(fallback.matchedZones.map((z) => z.id)).toEqual(["z0", "z1", "z2"]);

    const crowded = zones.map((z) => ({ ...z, zoneType: "人群聚集區" }));
    const capped = calculateRisk({ district: "北屯區", nearCrowd: true }, crowded);
    expect(capped.matchedZones).toHaveLength(5);
  });
});

describe("evaluateScenario 法人用途推斷", () => {
  const base: FlightScenario = {
    id: "s",
    title: "-",
    district: "西屯區",
    purpose: "休閒娛樂",
    altitude: 30,
    droneWeight: 100,
    isNight: false,
    nearCrowd: false,
    nearBuilding: false,
    nearRoad: false,
    nearAirport: false,
    riskScore: 0,
    suggestion: "-",
  };

  it("課堂專題/建築巡檢/災害勘查 視為法人用途(+20);休閒娛樂不是", () => {
    for (const purpose of ["課堂專題", "建築巡檢", "災害勘查"]) {
      expect(evaluateScenario({ ...base, purpose }, []).score).toBe(20);
    }
    expect(evaluateScenario(base, []).score).toBe(0);
  });
});
