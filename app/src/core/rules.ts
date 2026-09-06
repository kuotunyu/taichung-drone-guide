// 自 legacy js/rules.js 原樣移植的風險計分引擎。
// 唯一的結構性改動(依 PROJECT_RECOVERY_PLAN TASK-02,已歸檔為
// docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md):
//   zones 與 droneTypes 由參數注入,取代讀取 window.TAICHUNG_DRONE_DATA 全域。
// 計分邏輯、文案、旗標、排序與截斷行為逐位保留,由 tests/rules.test.ts 的
// legacy fixture 鎖定(fixture 產生自實際執行舊版 js)。

import { clamp } from "./utils.ts";
import type {
  DemoZone,
  DroneType,
  FlightScenario,
  RiskInput,
  RiskLevelInfo,
  RiskResult,
} from "../types.ts";

export function getRiskLevel(score: unknown): RiskLevelInfo {
  const safeScore = clamp(score, 0, 100);
  if (safeScore >= 75) {
    return {
      label: "極高",
      className: "danger",
      advice: "不建議飛行；應先查詢官方圖資、公告與申請流程。",
    };
  }
  if (safeScore >= 50) {
    return {
      label: "高",
      className: "high",
      advice: "風險偏高；需進一步查詢官方資料並降低任務條件。",
    };
  }
  if (safeScore >= 25) {
    return {
      label: "中",
      className: "medium",
      advice: "需補強檢查；建議確認場域、距離、人群與天氣條件。",
    };
  }
  return {
    label: "低",
    className: "low",
    advice: "風險較低；仍需查詢官方系統並完成飛行前檢查。",
  };
}

interface MutableResult {
  score: number;
  reasons: { points: number; reason: string }[];
  flags: RiskResult["flags"];
  recommendations: string[];
}

function addReason(result: MutableResult, points: number, reason: string): void {
  result.score += points;
  result.reasons.push({ points, reason });
}

export function calculateRisk(input: RiskInput | null | undefined, zones: DemoZone[]): RiskResult {
  const data = input || {};
  const result: MutableResult = {
    score: 0,
    reasons: [],
    flags: {
      officialCheck: false,
      registration: false,
      license: false,
      application: false,
    },
    recommendations: [],
  };

  const altitude = Number(data.altitude) || 0;
  const weight = Number(data.droneWeight) || Number(data.weight) || 0;
  const purpose = String(data.purpose || "");
  const district = String(data.district || "");

  if (altitude > 120) {
    addReason(result, 30, "預計高度超過 120 公尺，需特別確認高度限制與空域安全。");
  } else if (altitude > 60) {
    addReason(result, 15, "預計高度超過 60 公尺，建議提高返航與目視安全檢查。");
  }

  if (data.isNight) addReason(result, 20, "夜間飛行會降低目視辨識與避障能力。");
  if (data.nearCrowd) addReason(result, 25, "靠近人群會放大墜落或碰撞的第三人風險。");
  if (data.nearBuilding) addReason(result, 15, "靠近建築物或障礙物，可能增加碰撞與訊號遮蔽風險。");
  if (data.nearRoad) addReason(result, 20, "靠近道路、鐵路、捷運或高架道路，需保持更保守距離。");
  if (data.nearAirport) addReason(result, 40, "可能靠近機場或飛行場，必須先查詢官方圖資。");

  if (weight >= 2000) {
    addReason(result, 20, "無人機重量達 2kg 以上，可能需要操作證或更完整資格確認。");
    result.flags.license = true;
    result.flags.registration = true;
  } else if (weight >= 250) {
    addReason(result, 10, "無人機重量達 250g 以上，可能需要註冊或官方資料確認。");
    result.flags.registration = true;
  }

  if (data.isOrganizationUse) {
    addReason(result, 20, "法人、學校、公司或政府機關用途應建立更完整申請與紀錄流程。");
    result.flags.application = true;
  }

  if (purpose === "商業攝影" || purpose === "活動拍攝") {
    addReason(result, 15, "商業攝影或活動拍攝可能涉及場地管理、保險與申請需求。");
    result.flags.application = true;
  }

  const matchedZones = findRelevantZones(district, zones, {
    nearCrowd: data.nearCrowd,
    nearBuilding: data.nearBuilding,
    nearRoad: data.nearRoad,
    nearAirport: data.nearAirport,
  });
  const needOfficialZoneCheck = matchedZones.some(
    (zone) => zone.needOfficialCheck || zone.riskLevel === "極高" || zone.riskLevel === "高",
  );

  if (data.nearAirport || needOfficialZoneCheck || result.score >= 50) {
    result.flags.officialCheck = true;
  }

  if (!result.reasons.length) {
    result.reasons.push({
      points: 0,
      reason: "目前輸入條件未觸發主要加分項，但仍需查詢官方圖資與完成 checklist。",
    });
  }

  result.score = clamp(result.score, 0, 100);
  const level = getRiskLevel(result.score);
  return {
    score: result.score,
    reasons: result.reasons,
    flags: result.flags,
    level,
    matchedZones: matchedZones.slice(0, 5),
    recommendations: buildRecommendations(result, level, weight),
  };
}

interface ZoneMatchInput {
  nearCrowd?: boolean;
  nearBuilding?: boolean;
  nearRoad?: boolean;
  nearAirport?: boolean;
}

function findRelevantZones(
  district: string,
  zones: DemoZone[],
  input: ZoneMatchInput,
): DemoZone[] {
  const source = zones || [];
  const inDistrict = source.filter((zone) => !district || zone.district === district);
  const targeted = inDistrict.filter((zone) => {
    if (input.nearAirport && zone.zoneType === "機場周邊") return true;
    if (input.nearCrowd && zone.zoneType === "人群聚集區") return true;
    if (
      input.nearRoad &&
      (zone.zoneType === "鐵路" || zone.zoneType === "高速公路" || zone.zoneType === "車站")
    ) {
      return true;
    }
    if (
      input.nearBuilding &&
      (zone.zoneType === "活動場館" || zone.zoneType === "政府機關" || zone.zoneType === "醫院")
    ) {
      return true;
    }
    return false;
  });
  return targeted.length ? targeted : inDistrict.slice(0, 3);
}

function buildRecommendations(
  result: MutableResult,
  level: RiskLevelInfo,
  weight: number,
): string[] {
  const list = [level.advice];
  if (result.flags.officialCheck) list.push("建議先查詢民航局官方圖資與臺中市政府最新公告。");
  if (result.flags.registration || weight >= 250)
    list.push("機體重量可能涉及註冊提醒，請以官方系統確認。");
  if (result.flags.license || weight >= 2000)
    list.push("重量或用途可能涉及操作證提醒，請確認操作人資格。");
  if (result.flags.application)
    list.push("此用途可能需要場地同意、活動申請、保險或飛行紀錄。");
  if (result.score >= 75)
    list.push("請優先降低高度、避開人群與交通設施，或改以地面拍攝方案。");
  return Array.from(new Set(list));
}

export function getDroneType(
  weight: unknown,
  isOrganizationUse: boolean | undefined,
  droneTypes: DroneType[],
): DroneType | undefined {
  const types = droneTypes || [];
  const numericWeight = Number(weight) || 0;
  if (isOrganizationUse) {
    return types.find((type) => type.id === "type-organization");
  }
  return (
    types.find((type) => {
      const max = type.maxWeight == null ? Infinity : type.maxWeight;
      return (
        numericWeight >= type.minWeight && numericWeight <= max && type.id !== "type-organization"
      );
    }) || types[0]
  );
}

export function evaluateScenario(scenario: FlightScenario, zones: DemoZone[]): RiskResult {
  return calculateRisk(
    {
      district: scenario.district,
      purpose: scenario.purpose,
      altitude: scenario.altitude,
      droneWeight: scenario.droneWeight,
      isNight: scenario.isNight,
      nearCrowd: scenario.nearCrowd,
      nearBuilding: scenario.nearBuilding,
      nearRoad: scenario.nearRoad,
      nearAirport: scenario.nearAirport,
      isOrganizationUse:
        scenario.purpose === "課堂專題" ||
        scenario.purpose === "建築巡檢" ||
        scenario.purpose === "災害勘查",
    },
    zones,
  );
}
