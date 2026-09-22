// A3 內容資料抽取產生器:執行 legacy js/data.js,把「內容類」資料機械寫成
// src/data/content.ts 與 src/data/demoZones.ts(避免人工轉寫誤差)。
// 重跑方式:見下方 ACK_FLAG 護欄——2026-09-05 起不可直接重跑。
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
//
//   資料來源標籤(2026-09-09,計畫 21):legacy 把 a=2425 標成「一般民眾遙控無人機常見問題」,
//   但那個網址實際上是「第99條之14…」旁邊的「第99條之10 註冊與操作證篇」;真正的
//   「一般民眾常見問題」是 a=3005。標籤錯會讓使用者點進去找不到他被告知的東西。
//   見下方 SOURCE_NAME_FIXES / EXTRA_SOURCES。
//
//   教學文案(2026-09-10,計畫 22 Task 5):legacy 說高度超過 120 公尺「會被判定為高風險」,
//   計分實際只加 30 分(單獨一項是「中」)。修正表在 scripts/content-text-fixes.json,
//   測試讀同一份——修正前後的文字只存在那一個地方。見下方 CONTENT_TEXT_FIXES。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// 2026-09-05 護欄:content.ts 的版次欄位已改由 public/data/zones-manifest.json 於執行期
// 提供(見 src/data/manifest.ts),legacy 抽取會把寫死的 515 / 2026-06 倒灌回來。
// 本腳本的抽取範圍(officialTimeline / mapRiskLegend / officialSnapshot 版次欄位)
// 尚未同步修改,重跑即回歸。要重生必須先改抽取範圍,再帶下面這個旗標。
const ACK_FLAG = "--i-understand-this-overwrites-manifest-driven-content";
if (!process.argv.includes(ACK_FLAG)) {
  console.error(
    `[stop] 本腳本會整檔覆寫 src/data/content.ts 與 demoZones.ts,並倒灌已移除的寫死版次
(版次/日期/處數現由 public/data/zones-manifest.json 提供)。
若確定要重生,請先同步修改本腳本的抽取範圍,再加上參數 ${ACK_FLAG} 執行。`,
  );
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..");
const legacyRoot = resolve(appRoot, "../legacy"); // 舊版站(2026-09-07 從根目錄搬進 legacy/)

globalThis.window = globalThis;
(0, eval)(readFileSync(resolve(legacyRoot, "js/data.js"), "utf8"));
const D = globalThis.TAICHUNG_DRONE_DATA;
if (!D) throw new Error("legacy data.js 載入失敗");

const json = (value) => JSON.stringify(value, null, 2);

// ---- 資料來源標籤修正(計畫 21,見檔頭)----
// 證據:2026-09-09 抓三個頁面的 <title>——
//   a=2425 → 「第99條之10 註冊與操作證篇 - 交通部民用航空局」
//   a=2430 → 「第99條之14 操作規範篇 - 交通部民用航空局」
//   a=3005 → 「一般民眾常見問題 - 交通部民用航空局」
// 網址是對的,錯的是標籤。名稱沿用 legacy 的全形冒號(MAINTENANCE 規則 6)。
const SOURCE_NAME_FIXES = new Map([
  ["https://www.caa.gov.tw/Article.aspx?a=2425&lang=1", "交通部民用航空局：遙控無人機註冊與操作證篇"],
  // 計畫 23 Task 4(2026-09-11):≤820 的地圖署名只留底圖一行,「行政區界 © 內政部國土測繪中心
  // (政府資料開放授權第1版)」從地圖控制項拿掉;頁尾來源清單只印名稱不印 note,授權字樣補進
  // 這一筆的名稱——搬位置,不是刪字(tests/sections.test.ts 釘住 legacy 原本沒有這幾個字)。
  ["https://data.gov.tw/dataset/7441", "內政部國土測繪中心：鄉鎮市區界線(TWD97經緯度,政府資料開放授權第1版)"],
]);
const EXTRA_SOURCES = [
  {
    name: "交通部民用航空局：一般民眾常見問題",
    url: "https://www.caa.gov.tw/Article.aspx?a=3005&lang=1",
    note: "一般民眾的常見問題整理，實際規定仍以最新公告為準。",
  },
];

const renamedSources = new Map();
D.metadata.sources = D.metadata.sources.map((source) => {
  const fixed = SOURCE_NAME_FIXES.get(source.url);
  if (!fixed) return source;
  renamedSources.set(source.name, fixed);
  return { ...source, name: fixed };
});
// 法規卡片以 sourceName 字串指回來源,改名要一起帶
D.droneRules = D.droneRules.map((rule) =>
  renamedSources.has(rule.sourceName) ? { ...rule, sourceName: renamedSources.get(rule.sourceName) } : rule,
);
// a=3005 在 legacy 完全沒有出現過;補一筆,「常見問題」才有真正指得到的地方
D.metadata.sources = [...D.metadata.sources, ...EXTRA_SOURCES];

// ---- 教學文案修正(計畫 22 Task 5,見檔頭)----
// legacy 原文必須逐字等於 before 才套用;對不上就中止——寧可重生失敗,也不要悄悄漏套、
// 把「超過 120 公尺會被判定為高風險」倒灌回來。
const CONTENT_TEXT_FIXES = JSON.parse(readFileSync(resolve(here, "content-text-fixes.json"), "utf8")).fixes;
for (const fix of CONTENT_TEXT_FIXES) {
  const item = D[fix.collection]?.find((entry) => entry.id === fix.id);
  if (!item) throw new Error(`CONTENT_TEXT_FIXES:${fix.collection} 找不到 ${fix.id}`);
  if (item[fix.field] !== fix.before) {
    throw new Error(`CONTENT_TEXT_FIXES:${fix.id}.${fix.field} 的 legacy 原文與 before 不同,請先核對`);
  }
  item[fix.field] = fix.after;
}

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
