// computed-style 快照:對代表性選擇器在三個寬度抓 getComputedStyle,存 JSON。
// 存在的理由:base.css 是九次設計 pass 的堆疊,同一個選擇器有多份規則靠 cascade
// 後蓋前生效。合併它們時「有沒有改到外觀」不該靠肉眼判斷——這支腳本把它變成
// 可機器驗證的 diff。
//
// 用法(需先另開終端 `npm run dev -- --port 5180 --strictPort`):
//   node scripts/css-snapshot.mjs .css-snapshot/before.json
//   node scripts/css-snapshot.mjs .css-snapshot/after.json
//   node scripts/css-snapshot.mjs --diff .css-snapshot/before.json .css-snapshot/after.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { chromium } from "@playwright/test";

// 1024 是為了覆蓋 1180px 斷點:.kpi-grid 在該區間是 3 欄,只量 1440/820/375 會漏掉。
const WIDTHS = [1440, 1024, 820, 375];
const SELECTORS = [
  "html",
  "body",
  "h1",
  "h2",
  "h3",
  ".kpi-grid",
  ".kpi-grid.section-shell",
  ".kpi-card",
  ".kpi-card span",
  ".kpi-card strong",
  ".kpi-card:nth-child(2)",
  ".card",
  ".notice",
  ".tab",
  ".panel-grid",
  ".section-shell",
  ".section-heading",
  ".map-detail-panel",
  // 2026-09-06 加入:.meta-pill 的多行溢出 bug 當初快照看不到,因為它不在取樣清單裡
  ".meta-pill",
  ".map-side-rail",
  ".map-command-stats",
  ".map-command-stats span",
  ".quick-nav",
  ".site-header",
  ".score-ring",
  ".primary-action",
  ".ghost-action",
  ".table-card",
  ".checklist-summary",
  // 計畫 13 要合併的 selector 都要在快照裡,否則 diff 為空不代表沒有視覺回歸。
  "body",
  ".brand-mark",
  ".brand div > span",
  ".eyebrow",
  ".risk-form",
  ".filters",
  ".filters span",
  ".official-map-board",
  ".map-control-panel",
  ".map-layer-toggles",
  ".maplibre-container",
  // 圖例群組標題(計畫 09 Task 4 把它從 h4 改成 h3 修 heading-order)。裸 h3 帶
  // line-height: 1.34、裸 h4 沒有任何規則,所以換標籤會連帶換行高——這條選擇器
  // 留著,下次動這一帶的 CSS 時 diff 會直接告訴你有沒有再踩到。
  ".map-legend-group h3",
];
const PSEUDO = { ".kpi-card": ["::before", "::after"] };
// 探針:頁面上唯一的 <h1> 在 .map-command-header 裡,那條規則(0,1,1)蓋掉了所有
// 裸 h1 規則——所以光量頁面元素,量不到本計畫要合併的那 9 份 h1 宣告。這裡臨時
// 注入一個裸元素到 body 末端量完就移除,讓裸元素的 cascade 也進快照。
const PROBES = ["h1", "h2", "h3", "p"];
const PROPS = [
  "display",
  "position",
  "font-size",
  "font-weight",
  "font-family",
  "line-height",
  "color",
  "background-color",
  "margin-top",
  "margin-bottom",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "max-width",
  "min-height",
  "width",
  "height",
  "top",
  "right",
  "bottom",
  "left",
  "border-top-width",
  "border-top-color",
  "border-bottom-width",
  // 2026-09-06(計畫 18 Task 1)補上:這兩個原本沒取樣,而 Task 1 做的正是「圓角收斂成
  // token、刪全部 box-shadow」——等於這個 task 的守門員在睡覺(同規則 15 那類假性通過)。
  // border-radius 取四角簡寫,不對稱的情況也抓得到。
  "border-radius",
  "box-shadow",
  "opacity",
  "transform",
  "grid-template-columns",
  "gap",
  "isolation",
  "content",
  "text-wrap",
  "letter-spacing",
];

const args = process.argv.slice(2);
if (args[0] === "--diff") {
  const before = JSON.parse(readFileSync(args[1], "utf8"));
  const after = JSON.parse(readFileSync(args[2], "utf8"));
  const diffs = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      diffs.push({ key, before: before[key], after: after[key] });
    }
  }
  if (diffs.length === 0) {
    console.log("快照一致:零視覺回歸");
    process.exit(0);
  }
  for (const d of diffs) {
    console.log(d.key, "\n  before:", JSON.stringify(d.before), "\n  after: ", JSON.stringify(d.after));
  }
  console.log(`共 ${diffs.length} 處差異`);
  process.exit(1);
}

const out = args[0];
if (!out) {
  console.error("用法:node scripts/css-snapshot.mjs <out.json> 或 --diff <before> <after>");
  process.exit(2);
}
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const snapshot = {};
for (const width of WIDTHS) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto("http://localhost:5180/", { waitUntil: "domcontentloaded" });
  // 必須等 initMap 跑完:地圖側欄與圖例是非同步填的,早一步抓到的是空面板,
  // 於是 .map-detail-panel 的高度與整份文件高度都會和下一次不一樣——那是內容差異,
  // 不是 CSS 回歸,會把 diff 淹掉。等到與 e2e/helpers/mocks.ts 相同的就緒信號為止。
  await page.waitForSelector("#kpiGrid .kpi-card");
  await page.waitForSelector("#mapViewFilter [data-map-view]", { state: "attached" });
  await page.waitForFunction(() => {
    const panel = document.querySelector("#mapDetailPanel");
    const legend = document.querySelector("#mapLegend");
    return (panel?.textContent?.trim().length ?? 0) > 0 && (legend?.textContent?.trim().length ?? 0) > 0;
  });
  await page.waitForTimeout(1200);
  const result = await page.evaluate(
    ({ selectors, pseudo, props, probes }) => {
      const pick = (style) => Object.fromEntries(props.map((p) => [p, style.getPropertyValue(p)]));
      const acc = {};
      for (const selector of selectors) {
        const el = document.querySelector(selector);
        if (!el) {
          acc[selector] = null;
          continue;
        }
        acc[selector] = pick(getComputedStyle(el));
        for (const ps of pseudo[selector] ?? []) acc[selector + ps] = pick(getComputedStyle(el, ps));
      }
      for (const tag of probes) {
        const el = document.createElement(tag);
        el.textContent = "探針";
        document.body.appendChild(el);
        acc[`probe:${tag}`] = pick(getComputedStyle(el));
        el.remove();
      }
      return acc;
    },
    { selectors: SELECTORS, pseudo: PSEUDO, props: PROPS, probes: PROBES },
  );
  for (const [selector, style] of Object.entries(result)) snapshot[`${width}px ${selector}`] = style;
  await page.close();
}
await browser.close();
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(snapshot, null, 1));
console.log(`寫入 ${out}${Object.keys(snapshot).length} 筆`);
