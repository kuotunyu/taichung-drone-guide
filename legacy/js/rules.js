(function () {
  "use strict";

  var Utils = window.DroneUtils;
  var DATA = window.TAICHUNG_DRONE_DATA || {};

  function getRiskLevel(score) {
    var safeScore = Utils.clamp(score, 0, 100);
    if (safeScore >= 75) {
      return {
        label: "極高",
        className: "danger",
        advice: "不建議飛行；應先查詢官方圖資、公告與申請流程。"
      };
    }
    if (safeScore >= 50) {
      return {
        label: "高",
        className: "high",
        advice: "風險偏高；需進一步查詢官方資料並降低任務條件。"
      };
    }
    if (safeScore >= 25) {
      return {
        label: "中",
        className: "medium",
        advice: "需補強檢查；建議確認場域、距離、人群與天氣條件。"
      };
    }
    return {
      label: "低",
      className: "low",
      advice: "風險較低；仍需查詢官方系統並完成飛行前檢查。"
    };
  }

  function addReason(result, points, reason) {
    result.score += points;
    result.reasons.push({ points: points, reason: reason });
  }

  function calculateRisk(input) {
    var data = input || {};
    var result = {
      score: 0,
      reasons: [],
      flags: {
        officialCheck: false,
        registration: false,
        license: false,
        application: false
      },
      recommendations: []
    };

    var altitude = Number(data.altitude) || 0;
    var weight = Number(data.droneWeight) || Number(data.weight) || 0;
    var purpose = String(data.purpose || "");
    var district = String(data.district || "");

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

    var matchedZones = findRelevantZones(district, {
      nearCrowd: data.nearCrowd,
      nearBuilding: data.nearBuilding,
      nearRoad: data.nearRoad,
      nearAirport: data.nearAirport
    });
    var needOfficialZoneCheck = matchedZones.some(function (zone) {
      return zone.needOfficialCheck || zone.riskLevel === "極高" || zone.riskLevel === "高";
    });

    if (data.nearAirport || needOfficialZoneCheck || result.score >= 50) {
      result.flags.officialCheck = true;
    }

    if (!result.reasons.length) {
      result.reasons.push({ points: 0, reason: "目前輸入條件未觸發主要加分項，但仍需查詢官方圖資與完成 checklist。" });
    }

    result.score = Utils.clamp(result.score, 0, 100);
    result.level = getRiskLevel(result.score);
    result.matchedZones = matchedZones.slice(0, 5);
    result.recommendations = buildRecommendations(result, weight);
    return result;
  }

  function findRelevantZones(district, input) {
    var zones = DATA.taichungRiskZones || [];
    var inDistrict = zones.filter(function (zone) {
      return !district || zone.district === district;
    });
    var targeted = inDistrict.filter(function (zone) {
      if (input.nearAirport && zone.zoneType === "機場周邊") return true;
      if (input.nearCrowd && zone.zoneType === "人群聚集區") return true;
      if (input.nearRoad && (zone.zoneType === "鐵路" || zone.zoneType === "高速公路" || zone.zoneType === "車站")) return true;
      if (input.nearBuilding && (zone.zoneType === "活動場館" || zone.zoneType === "政府機關" || zone.zoneType === "醫院")) return true;
      return false;
    });
    return targeted.length ? targeted : inDistrict.slice(0, 3);
  }

  function buildRecommendations(result, weight) {
    var list = [result.level.advice];
    if (result.flags.officialCheck) list.push("建議先查詢民航局官方圖資與臺中市政府最新公告。");
    if (result.flags.registration || weight >= 250) list.push("機體重量可能涉及註冊提醒，請以官方系統確認。");
    if (result.flags.license || weight >= 2000) list.push("重量或用途可能涉及操作證提醒，請確認操作人資格。");
    if (result.flags.application) list.push("此用途可能需要場地同意、活動申請、保險或飛行紀錄。");
    if (result.score >= 75) list.push("請優先降低高度、避開人群與交通設施，或改以地面拍攝方案。");
    return Array.from(new Set(list));
  }

  function getDroneType(weight, isOrganizationUse) {
    var types = DATA.droneTypes || [];
    var numericWeight = Number(weight) || 0;
    if (isOrganizationUse) {
      return types.find(function (type) {
        return type.id === "type-organization";
      });
    }
    return types.find(function (type) {
      var max = type.maxWeight == null ? Infinity : type.maxWeight;
      return numericWeight >= type.minWeight && numericWeight <= max && type.id !== "type-organization";
    }) || types[0];
  }

  function evaluateScenario(scenario) {
    return calculateRisk({
      district: scenario.district,
      purpose: scenario.purpose,
      altitude: scenario.altitude,
      droneWeight: scenario.droneWeight,
      isNight: scenario.isNight,
      nearCrowd: scenario.nearCrowd,
      nearBuilding: scenario.nearBuilding,
      nearRoad: scenario.nearRoad,
      nearAirport: scenario.nearAirport,
      isOrganizationUse: scenario.purpose === "課堂專題" || scenario.purpose === "建築巡檢" || scenario.purpose === "災害勘查"
    });
  }

  window.DroneRulesEngine = {
    calculateRisk: calculateRisk,
    getRiskLevel: getRiskLevel,
    getDroneType: getDroneType,
    evaluateScenario: evaluateScenario
  };
})();
