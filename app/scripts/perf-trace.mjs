// 啟動路徑追蹤:讀 src/core/perf.ts 打的標記 + long task + paint,跑 N 次取中位數。
// 用法:node scripts/perf-trace.mjs --url=http://localhost:4190/ --runs=3
// 對 preview(build 後)跑才有代表性;dev server 未打包、未壓縮,數字會偏大。
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value] = arg.replace(/^--/, "").split("=");
    return [key, value ?? "true"];
  }),
);
const url = args.url ?? "http://localhost:4190/";
const runs = Number(args.runs ?? 3);

const MARKS = ["init:start", "sections:sync-done", "map:data-loaded", "map:style-loaded", "map:layers-added", "map:ready"];

async function once(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => {
    window.__longTasks = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__longTasks.push({ start: entry.startTime, duration: entry.duration });
    }).observe({ type: "longtask", buffered: true });
    window.__lcp = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__lcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded" });
  // 圖例在預設收合的浮窗裡(計畫 18),等 attached 不等 visible——與 verify-deploy.mjs
  // 第 10 項同一個原因。等 visible 會永遠逾時(2026-09-06 實測 113 次輪詢都拿到 9 個元素
  // 卻判定不可見)。
  await page.waitForSelector("#mapLegend li", { state: "attached", timeout: 60_000 });
  await page.waitForTimeout(1500);
  const sample = await page.evaluate((marks) => {
    const at = (name) => performance.getEntriesByName(`app:${name}`, "mark")[0]?.startTime ?? null;
    const paints = Object.fromEntries(performance.getEntriesByType("paint").map((e) => [e.name, e.startTime]));
    const tasks = window.__longTasks;
    return {
      marks: Object.fromEntries(marks.map((m) => [m, at(m)])),
      fcp: paints["first-contentful-paint"] ?? null,
      lcp: window.__lcp,
      longTaskCount: tasks.length,
      longTaskTotal: tasks.reduce((s, t) => s + t.duration, 0),
      longestTask: tasks.reduce((m, t) => Math.max(m, t.duration), 0),
      domNodes: document.getElementsByTagName("*").length,
    };
  }, MARKS);
  await context.close();
  return sample;
}

function median(values) {
  const sorted = values.filter((v) => v !== null && v !== undefined).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.floor(sorted.length / 2)];
}

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const samples = [];
for (let i = 0; i < runs; i += 1) samples.push(await once(browser));
await browser.close();

const row = (label, values) => console.log(`${label.padEnd(22)} ${String(Math.round(median(values) ?? 0)).padStart(7)} ms`);
console.log(`perf-trace ${url}(${runs} 次取中位數;SwiftShader 軟體 GPU,絕對值偏慢,看相對變化)\n`);
row("first-contentful-paint", samples.map((s) => s.fcp));
row("largest-contentful-paint", samples.map((s) => s.lcp));
for (const mark of MARKS) row(`mark ${mark}`, samples.map((s) => s.marks[mark]));
row("long task 總和", samples.map((s) => s.longTaskTotal));
row("最長 long task", samples.map((s) => s.longestTask));
console.log(`${"long task 數".padEnd(22)} ${String(median(samples.map((s) => s.longTaskCount))).padStart(7)}`);
console.log(`${"DOM 節點".padEnd(22)} ${String(median(samples.map((s) => s.domNodes))).padStart(7)}`);
