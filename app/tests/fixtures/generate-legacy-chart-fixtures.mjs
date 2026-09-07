// charts.js 保真 fixture 產生器:以最小 document shim 執行 legacy js/charts.js,
// 捕捉每支 render 函式實際寫入 innerHTML 的字串,作為 TS 純字串產生器的行為基準。
// 重跑方式:node tests/fixtures/generate-legacy-chart-fixtures.mjs(於 app/ 目錄)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const legacyRoot = resolve(here, "../../../legacy"); // 舊版站(2026-09-07 從根目錄搬進 legacy/)

globalThis.window = globalThis;

// 最小 document shim:byId 回傳可記錄 innerHTML 的 stub
const elements = new Map();
globalThis.document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { innerHTML: "" });
    return elements.get(id);
  },
};

for (const rel of ["js/utils.js", "js/data.js", "js/charts.js"]) {
  (0, eval)(readFileSync(resolve(legacyRoot, rel), "utf8"));
}

const Charts = globalThis.DroneCharts;
const DATA = globalThis.TAICHUNG_DRONE_DATA;
if (!Charts || !DATA) throw new Error("legacy charts/data 載入失敗");

function capture(id, run) {
  run();
  return globalThis.document.getElementById(id).innerHTML;
}

const barEntries = [
  { label: "機場周邊", value: 5 },
  { label: "人群聚集區", value: 12 },
  { label: '含"引號"<b>', value: 0 },
  { label: "車站", value: 7 },
];
const donutEntries = [
  { label: "極高", value: 6 },
  { label: "高", value: 14 },
  { label: "中", value: 22 },
];
const distEntries = [
  { label: "低", value: 3 },
  { label: "中", value: 1 },
  { label: "高", value: 0 },
];

const cases = {
  bar: [
    { label: "典型資料", args: [barEntries, undefined], html: capture("c1", () => Charts.renderBarChart("c1", barEntries)) },
    { label: "limit=2", args: [barEntries, { limit: 2 }], html: capture("c2", () => Charts.renderBarChart("c2", barEntries, { limit: 2 })) },
    { label: "空資料", args: [[], undefined], html: capture("c3", () => Charts.renderBarChart("c3", [])) },
  ],
  donut: [
    { label: "典型資料", args: [donutEntries, { label: "風險等級分布" }], html: capture("c4", () => Charts.renderDonutChart("c4", donutEntries, { label: "風險等級分布" })) },
    { label: "無 label 選項", args: [donutEntries, undefined], html: capture("c5", () => Charts.renderDonutChart("c5", donutEntries)) },
    { label: "總和為零", args: [[{ label: "無", value: 0 }], undefined], html: capture("c6", () => Charts.renderDonutChart("c6", [{ label: "無", value: 0 }])) },
  ],
  gauge: [
    { label: "37.5% 自訂標籤", args: [37.5, "checklist 完成率"], html: capture("c7", () => Charts.renderGauge("c7", 37.5, "checklist 完成率")) },
    { label: "超界 clamp 100", args: [150, undefined], html: capture("c8", () => Charts.renderGauge("c8", 150)) },
    { label: "0%", args: [0, "完成率"], html: capture("c9", () => Charts.renderGauge("c9", 0, "完成率")) },
  ],
  distribution: [
    { label: "含零值段", args: [distEntries], html: capture("c10", () => Charts.renderDistribution("c10", distEntries)) },
    { label: "總和為零", args: [[{ label: "無", value: 0 }]], html: capture("c11", () => Charts.renderDistribution("c11", [{ label: "無", value: 0 }])) },
  ],
  weight: [
    { label: "真實 droneTypes", args: [DATA.droneTypes], html: capture("c12", () => Charts.renderWeightChart("c12", DATA.droneTypes)) },
  ],
};

const outPath = resolve(here, "legacy-charts.fixture.json");
writeFileSync(outPath, JSON.stringify({ note: "由 generate-legacy-chart-fixtures.mjs 執行 legacy js/charts.js 產生", cases }, null, 2), "utf8");
console.log(`fixture written: ${outPath}`);
console.log(Object.entries(cases).map(([k, v]) => `${k}:${v.length}`).join(", "));
