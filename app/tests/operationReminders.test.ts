import { describe, expect, it } from "vitest";
import { getOperationReminders } from "../src/core/operationReminders.ts";
import { calculateRisk } from "../src/core/rules.ts";
import { buildRiskResult } from "../src/sections/riskChecker.ts";
import type { OfficialContext, RiskInput } from "../src/types.ts";

const BASE_INPUT: RiskInput = {
  district: "西屯區",
  purpose: "休閒娛樂",
  droneWeight: 249,
  altitude: 40,
  isNight: false,
  nearCrowd: false,
  nearBuilding: false,
  nearRoad: false,
  nearAirport: false,
  isOrganizationUse: false,
};

const GAOMEI: OfficialContext = {
  precision: "selected-zone",
  entries: [
    {
      source: "zone",
      label: "中157 高美重要濕地",
      restriction: "禁止飛航",
      badgeClass: "badge danger",
      sourceUrl: "https://traffic.taichung.gov.tw/example",
      sourceLabel: "臺中市政府公告",
      timing: "always",
    },
  ],
  capturedAt: "2026-09-22T00:00:00.000Z",
  district: "清水區",
};

describe("getOperationReminders", () => {
  it("夜間 20 分仍獨立呈現操作限制提醒", () => {
    const input = { ...BASE_INPUT, isNight: true };
    const risk = calculateRisk(input, []);
    const html = buildRiskResult(risk, null, getOperationReminders(input));

    expect(risk.score).toBe(20);
    expect(html).toContain("夜間操作原則受限制");
    expect(html.indexOf("操作限制提醒")).toBeLessThan(html.indexOf("輸入條件提示分數"));
  });

  it("靠近人群只要求確認航線，不宣判已飛越或違法", () => {
    const reminder = getOperationReminders({ ...BASE_INPUT, nearCrowd: true }).find(
      (item) => item.id === "crowd-overflight",
    );

    expect(reminder?.detail).toContain("靠近人群不等於飛越群眾上空");
    expect(reminder?.detail).toContain("確認航線是否飛越聚集人群");
    expect(reminder?.detail).not.toMatch(/已飛越|違法/);
  });

  it("高度提醒說明距地／水面與教學門檻，不建立許可結論", () => {
    const reminder = getOperationReminders({ ...BASE_INPUT, altitude: 121 }).find(
      (item) => item.id === "altitude-reference",
    );

    expect(reminder?.detail).toContain("距飛行處地面或水面");
    expect(reminder?.detail).toContain("400 呎為 121.92 公尺");
    expect(reminder?.detail).toContain("120 公尺是本站教學門檻");
    expect(reminder?.detail).not.toMatch(/200 呎|60\.96 公尺/);
    expect(reminder?.detail).not.toMatch(/120 公尺以下.*(?:許可|可以飛)/);
  });

  it("有提醒時只替換第一條通用建議，保留具體資格與緩解建議", () => {
    const input: RiskInput = {
      ...BASE_INPUT,
      droneWeight: 2000,
      altitude: 121,
      isNight: true,
      nearCrowd: true,
      nearRoad: true,
      isOrganizationUse: true,
    };
    const risk = calculateRisk(input, []);
    const html = buildRiskResult(risk, null, getOperationReminders(input));

    expect(html).toContain("請先核對上方操作限制與適用例外；此分數僅整理輸入條件。");
    expect(html).toContain("機體重量可能涉及註冊提醒，請以官方系統確認。");
    expect(html).toContain("重量或用途可能涉及操作證提醒，請確認操作人資格。");
    expect(html).toContain("此用途可能需要場地同意、活動申請、保險或飛行紀錄。");
    expect(html).toContain("請優先降低高度、避開人群與交通設施，或改以地面拍攝方案。");
    expect(html).not.toContain("此條件屬於極高風險");
  });

  it("高美禁止場域搭配 0 分時，官方限制在分數前且不顯示通用低風險建議", () => {
    const input = { ...BASE_INPUT, district: "清水區" };
    const risk = calculateRisk(input, []);
    const html = buildRiskResult(risk, GAOMEI, getOperationReminders(input));

    expect(risk.score).toBe(0);
    expect(html.indexOf("禁止飛航")).toBeLessThan(html.indexOf("輸入條件提示分數"));
    expect(html).not.toContain("風險較低");
  });

  it("表單修改但未重算時，提醒仍由上一次計算快照產生", () => {
    const computedFrom = { ...BASE_INPUT, isNight: true };
    const editedForm = { ...computedFrom, isNight: false };
    const html = buildRiskResult(
      calculateRisk(computedFrom, []),
      null,
      getOperationReminders(computedFrom),
    );

    expect(editedForm.isNight).toBe(false);
    expect(html).toContain("夜間操作原則受限制");
  });

  it("session 草稿還原的 computedFrom 同時決定分數與提醒", () => {
    const computedFrom = { ...BASE_INPUT, isNight: true, altitude: 121 };
    const restoredRisk = calculateRisk(computedFrom, []);
    const html = buildRiskResult(restoredRisk, null, getOperationReminders(computedFrom));

    expect(restoredRisk.score).toBe(50);
    expect(html).toContain("夜間操作原則受限制");
    expect(html).toContain("核對實際飛行高度基準");
  });
});
