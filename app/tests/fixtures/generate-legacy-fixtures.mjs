// 保真 fixture 產生器:直接執行 legacy js(js/utils.js → js/data.js → js/rules.js),
// 把舊站引擎的真實輸出記錄成 JSON,作為 TS 移植的行為基準。
// 重跑方式:node tests/fixtures/generate-legacy-fixtures.mjs(於 app/ 目錄)
// 注意:本腳本只讀取 legacy 檔案,絕不修改。
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const legacyRoot = resolve(here, "../../../legacy"); // 舊版站(2026-09-07 從根目錄搬進 legacy/)

globalThis.window = globalThis;

for (const rel of ["js/utils.js", "js/data.js", "js/rules.js"]) {
  const code = readFileSync(resolve(legacyRoot, rel), "utf8");
  (0, eval)(code);
}

const DATA = globalThis.TAICHUNG_DRONE_DATA;
const Engine = globalThis.DroneRulesEngine;
if (!DATA || !Engine) throw new Error("legacy 檔案載入失敗:window 上找不到 DATA 或 Engine");

// --- 6 組手挑輸入(涵蓋空輸入、驗收案例、clamp 上限、低風險、邊界重量/高度、法人用途)---
const riskInputs = [
  { label: "case-01 空輸入", input: {} },
  {
    label: "case-02 驗收案例:西屯區/商業攝影/1500g/80m/夜間+人群",
    input: { district: "西屯區", purpose: "商業攝影", altitude: 80, droneWeight: 1500, isNight: true, nearCrowd: true, nearBuilding: false, nearRoad: false, nearAirport: false, isOrganizationUse: false },
  },
  {
    label: "case-03 全開條件 → clamp 100",
    input: { district: "北屯區", purpose: "活動拍攝", altitude: 130, droneWeight: 2500, isNight: true, nearCrowd: true, nearBuilding: true, nearRoad: true, nearAirport: true, isOrganizationUse: true },
  },
  {
    label: "case-04 和平區低風險",
    input: { district: "和平區", purpose: "休閒娛樂", altitude: 30, droneWeight: 100, isNight: false, nearCrowd: false, nearBuilding: false, nearRoad: false, nearAirport: false, isOrganizationUse: false },
  },
  {
    label: "case-05 邊界:249g/61m/道路+建物",
    input: { district: "中區", purpose: "空拍測繪", altitude: 61, droneWeight: 249, isNight: false, nearCrowd: false, nearBuilding: true, nearRoad: true, nearAirport: false, isOrganizationUse: false },
  },
  {
    label: "case-06 法人用途 250g",
    input: { district: "大甲區", purpose: "課堂專題", altitude: 50, droneWeight: 250, isNight: false, nearCrowd: true, nearBuilding: false, nearRoad: false, nearAirport: false, isOrganizationUse: true },
  },
];

const calculateRiskCases = riskInputs.map(({ label, input }) => ({
  label,
  input,
  output: Engine.calculateRisk(input),
}));

// --- 全部 25 筆情境跑 evaluateScenario(最強的行為鎖)---
const scenarioCases = DATA.flightScenarios.map((scenario) => ({
  id: scenario.id,
  scenario,
  output: Engine.evaluateScenario(scenario),
}));

// --- getDroneType 重量矩陣 ---
const droneTypeCases = [];
for (const weight of [0, 100, 249, 250, 1999, 2000, 14999, 15000, 25000]) {
  for (const isOrg of [false, true]) {
    droneTypeCases.push({ weight, isOrg, outputId: Engine.getDroneType(weight, isOrg)?.id ?? null });
  }
}

// --- getRiskLevel 邊界 ---
const riskLevelCases = [0, 24, 25, 49, 50, 74, 75, 100, -5, 250].map((score) => ({
  score,
  output: Engine.getRiskLevel(score),
}));

const fixture = {
  generatedAt: new Date().toISOString(),
  note: "由 generate-legacy-fixtures.mjs 直接執行 legacy js 產生;TS 移植版輸出必須與本檔逐位一致。",
  data: {
    taichungRiskZones: DATA.taichungRiskZones,
    droneTypes: DATA.droneTypes,
    flightScenarios: DATA.flightScenarios,
  },
  calculateRiskCases,
  scenarioCases,
  droneTypeCases,
  riskLevelCases,
};

const outPath = resolve(here, "legacy-rules.fixture.json");
writeFileSync(outPath, JSON.stringify(fixture, null, 2), "utf8");
console.log(`fixture written: ${outPath}`);
console.log(`calculateRisk cases: ${calculateRiskCases.length}, scenarios: ${scenarioCases.length}, droneType: ${droneTypeCases.length}, riskLevel: ${riskLevelCases.length}`);
console.log(`zones: ${DATA.taichungRiskZones.length}, droneTypes: ${DATA.droneTypes.length}`);
