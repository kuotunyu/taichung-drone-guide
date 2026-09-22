// A6 風險標記抽取產生器:合併 legacy js/data.js 的 taichungMapPoints(20 點屬性:
// 標題/行政區/等級/類別/原因/建議)與 legacy js/app.js 的 mapPointCoordinates(20 點真實
// 經緯度)。兩者存在不同檔案且後者是 app.js IIFE 內的區域變數(不掛 window,無法用
// window.eval 直接取用),故此處以 app.js:33-54 的原始值原樣轉錄(已用 Read 工具核對
// 逐字一致),並用「20 個 id 完全對應」的執行期斷言防止轉錄疏漏。
// taichungMapPoints 的 x/y(SVG 畫布像素座標)不轉錄——這正是本次要修正的座標系統問題
// (README §資料可信度分層:「地圖上顯示的座標其實是 SVG 畫布像素座標,不是經緯度」)。
//
// 輸出:app/public/data/risk-points.geojson
// 重跑方式(於 app/ 目錄):node scripts/extract-risk-points.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..");
const legacyRoot = resolve(appRoot, "../legacy"); // 舊版站(2026-09-07 從根目錄搬進 legacy/)

globalThis.window = globalThis;
(0, eval)(readFileSync(resolve(legacyRoot, "js/data.js"), "utf8"));
const points = globalThis.TAICHUNG_DRONE_DATA.taichungMapPoints;

// legacy 快照把公告月份寫死在建議文字裡(js/data.js:754 的 map-001:
// 「…與臺中市 2026-06 公告。」),但公告會換期——現行版本是 115年度第2次修正、
// 2026-07-24 生效,畫面上那個 2026-06 已經是錯的。給使用者的行動建議帶著過期日期,
// 比不帶日期更糟。日期一律由 zones-manifest.json 供應(docs/MAINTENANCE.md 維護規則 3),
// 所以在 legacy 資料進入本專案的這道邊界就正規化掉;根目錄 legacy 是保真度基準線,不能改。
const STALE_ANNOUNCEMENT_DATE = /臺中市\s*20\d\d[-./]\d{1,2}\s*公告/g;

function normalizeAnnouncementReference(text) {
  return typeof text === "string" ? text.replace(STALE_ANNOUNCEMENT_DATE, "臺中市政府最新公告") : text;
}

// 原樣轉錄自 legacy js/app.js 第 33–54 行 mapPointCoordinates(2026-07-03 核對)。
const COORDINATES = {
  "map-001": { lon: 120.6217, lat: 24.2647 },
  "map-002": { lon: 120.6232, lat: 24.3445 },
  "map-003": { lon: 120.6465, lat: 24.1794 },
  "map-004": { lon: 120.515, lat: 24.275 },
  "map-005": { lon: 120.549, lat: 24.31 },
  "map-006": { lon: 120.7, lat: 24.324 },
  "map-007": { lon: 120.723, lat: 24.254 },
  "map-008": { lon: 120.686, lat: 24.199 },
  "map-009": { lon: 120.641, lat: 24.163 },
  "map-010": { lon: 120.685, lat: 24.137 },
  "map-011": { lon: 120.616, lat: 24.112 },
  "map-012": { lon: 120.65, lat: 24.12 },
  "map-013": { lon: 120.697, lat: 24.061 },
  "map-014": { lon: 120.985, lat: 24.203 },
  "map-015": { lon: 121.258, lat: 24.254 },
  "map-016": { lon: 120.646, lat: 24.145 },
  "map-017": { lon: 120.705, lat: 24.102 },
  "map-018": { lon: 120.706, lat: 24.212 },
  "map-019": { lon: 120.585, lat: 24.174 },
  "map-020": { lon: 120.6, lat: 24.085 },
};

if (points.length !== 20) {
  throw new Error(`taichungMapPoints 筆數 ${points.length}(預期 20)——legacy 資料已變動,需重新確認`);
}
const missingCoords = points.filter((p) => !COORDINATES[p.id]);
if (missingCoords.length) {
  throw new Error(`缺少經緯度轉錄:${missingCoords.map((p) => p.id).join(", ")}`);
}
const extraCoords = Object.keys(COORDINATES).filter((id) => !points.some((p) => p.id === id));
if (extraCoords.length) {
  throw new Error(`經緯度轉錄多出未知 id:${extraCoords.join(", ")}`);
}

const TAICHUNG_BBOX = { minLon: 120.4, maxLon: 121.5, minLat: 23.9, maxLat: 24.5 };
for (const point of points) {
  const { lon, lat } = COORDINATES[point.id];
  if (lon < TAICHUNG_BBOX.minLon || lon > TAICHUNG_BBOX.maxLon || lat < TAICHUNG_BBOX.minLat || lat > TAICHUNG_BBOX.maxLat) {
    throw new Error(`${point.id} 座標超出臺中 bbox:${lon},${lat}`);
  }
}

const features = points.map((point) => {
  const { lon, lat } = COORDINATES[point.id];
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [lon, lat] },
    properties: {
      id: point.id,
      title: point.title,
      district: point.district,
      level: point.level,
      category: point.category,
      reason: normalizeAnnouncementReference(point.reason),
      action: normalizeAnnouncementReference(point.action),
    },
  };
});

const collection = {
  type: "FeatureCollection",
  metadata: {
    note:
      "區域級風險提示標記,非官方完整禁限區座標;座標由 legacy app.js mapPointCoordinates 轉錄" +
      "(真實經緯度,原 SVG 畫布像素座標 x/y 已捨棄不採用)。",
    pointCount: features.length,
  },
  features,
};

const outDir = resolve(appRoot, "public", "data");
mkdirSync(outDir, { recursive: true });
const outPath = resolve(outDir, "risk-points.geojson");
writeFileSync(outPath, JSON.stringify(collection), "utf8");

console.log(`輸出 ${features.length} 點:${outPath}`);
const levelCounts = {};
for (const f of features) levelCounts[f.properties.level] = (levelCounts[f.properties.level] ?? 0) + 1;
console.log("等級分布:", JSON.stringify(levelCounts));
