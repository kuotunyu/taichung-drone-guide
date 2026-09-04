// A3 內容資料抽取產生器:執行 legacy js/data.js,把「內容類」資料機械寫成
// src/data/content.ts 與 src/data/demoZones.ts(避免人工轉寫誤差)。
// 重跑方式:node scripts/extract-legacy-content.mjs(於 app/ 目錄)
//
// 抽取範圍(依 PROJECT_RECOVERY_PLAN §4):
//   內容類(保留):metadata / districts / officialTimeline / mapRiskLegend / purposes /
//                 droneRules / checklistItems / droneTypes / flightScenarios / quizQuestions
//   demo 類(保留但標示):taichungRiskZones → demoZones.ts
//   地圖舊資產(不抽取,計畫丟棄):taichungDistrictMap / officialCoordinateDensity /
//                 taichungMapPoints(其屬性於 A6 併入 risk-points 時另行處理)
//
// 資料修正(有意為之,非轉寫錯誤):
//   flightScenarios 移除 legacy 過時欄位 riskScore —— 舊站 UI(app.js getScenarioRows)
//   一律即時重算未使用該欄位,且其中 10 筆與引擎實算不符(見 tests/rules.test.ts 明文清單)。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..");
const legacyRoot = resolve(appRoot, "..");

globalThis.window = globalThis;
(0, eval)(readFileSync(resolve(legacyRoot, "js/data.js"), "utf8"));
const D = globalThis.TAICHUNG_DRONE_DATA;
if (!D) throw new Error("legacy data.js 載入失敗");

const json = (value) => JSON.stringify(value, null, 2);

const scenariosWithoutStale = D.flightScenarios.map((scenario) => {
  const { riskScore, ...rest } = scenario;
  void riskScore;
  return rest;
});

const HEADER = `// ⚠️ 本檔由 scripts/extract-legacy-content.mjs 自 legacy js/data.js 機械抽取產生,請勿手改。
// 重生方式(於 app/ 目錄):node scripts/extract-legacy-content.mjs
`;

const contentTs = `${HEADER}// 內容修正:flightScenarios 不含 legacy 過時欄位 riskScore(舊站 UI 未使用;
// 風險分數一律由 core/rules.ts 即時計算)。
import type {
  AppMetadata,
  ChecklistItem,
  DroneRule,
  DroneType,
  FlightScenario,
  MapRiskLegendEntry,
  OfficialTimelineEntry,
  QuizQuestion,
} from "../types.ts";

export const metadata: AppMetadata = ${json(D.metadata)};

export const districts: string[] = ${json(D.districts)};

export const officialTimeline: OfficialTimelineEntry[] = ${json(D.officialTimeline)};

export const mapRiskLegend: MapRiskLegendEntry[] = ${json(D.mapRiskLegend)};

export const purposes: string[] = ${json(D.purposes)};

export const droneRules: DroneRule[] = ${json(D.droneRules)};

export const checklistItems: ChecklistItem[] = ${json(D.checklistItems)};

export const droneTypes: DroneType[] = ${json(D.droneTypes)};

export const flightScenarios: FlightScenario[] = ${json(scenariosWithoutStale)};

export const quizQuestions: QuizQuestion[] = ${json(D.quizQuestions)};
`;

const demoZonesTs = `${HEADER}// 42 筆課堂教學 demo 場域 —— 非官方禁限飛區資料,不得在 UI 上呈現為正式圖層。
// 官方 515 處正式資料由 pipeline 產出的 no-fly-zones.geojson 提供(Phase A7/Track B)。
import type { DemoZone } from "../types.ts";

/** 資料出處標記:demo(課堂示意),對應 metadata.demoDataNotice 的免責描述。 */
export const DEMO_ZONES_PROVENANCE = "demo" as const;

export const demoZones: DemoZone[] = ${json(D.taichungRiskZones)};
`;

mkdirSync(resolve(appRoot, "src/data"), { recursive: true });
writeFileSync(resolve(appRoot, "src/data/content.ts"), contentTs, "utf8");
writeFileSync(resolve(appRoot, "src/data/demoZones.ts"), demoZonesTs, "utf8");

console.log("written: src/data/content.ts, src/data/demoZones.ts");
console.log(
  `counts: districts=${D.districts.length} timeline=${D.officialTimeline.length} legend=${D.mapRiskLegend.length}`,
  `purposes=${D.purposes.length} rules=${D.droneRules.length} checklist=${D.checklistItems.length}`,
  `types=${D.droneTypes.length} scenarios=${scenariosWithoutStale.length} quiz=${D.quizQuestions.length} demoZones=${D.taichungRiskZones.length}`,
);
console.log("metadata.riskLevels =", JSON.stringify(D.metadata.riskLevels));
