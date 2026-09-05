// Lighthouse 包裝:跑 N 次取中位數,印四類分數與關鍵指標,可設門檻當關卡用。
// 用法:node scripts/lighthouse.mjs --url=https://taichung-drone-guide.pages.dev --runs=3 [--desktop] [--min-performance=70]
// 本機有 Chrome 就會自動找到(docs/ROADMAP.md 第 6 節第 16 條);沒有的話設 CHROME_PATH。
// lighthouse 用 npx 抓,不進 devDependencies。
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value] = arg.replace(/^--/, "").split("=");
    return [key, value ?? "true"];
  }),
);
const url = args.url ?? "https://taichung-drone-guide.pages.dev";
const runs = Number(args.runs ?? 3);
const desktop = args.desktop === "true";
const minPerformance = args["min-performance"] ? Number(args["min-performance"]) : null;

const dir = mkdtempSync(join(tmpdir(), "lh-"));
const scores = [];
const metrics = [];
for (let i = 0; i < runs; i += 1) {
  const out = join(dir, `run-${i}.json`);
  const flags = [
    url,
    "--quiet",
    '"--chrome-flags=--headless=new"',
    '"--only-categories=performance,accessibility,best-practices,seo"',
    "--output=json",
    `"--output-path=${out}"`,
    ...(desktop ? ["--preset=desktop"] : []),
  ];
  const result = spawnSync("npx", ["--yes", "lighthouse@12", ...flags], { stdio: "inherit", shell: true });
  if (result.status !== 0) {
    console.error("[stop] lighthouse 執行失敗(見上方輸出;通常是找不到 Chrome)");
    process.exit(2);
  }
  const report = JSON.parse(readFileSync(out, "utf8"));
  if (!report.categories || Object.keys(report.categories).length === 0) {
    // 曾經踩過:某些 shell 會把 --only-categories 的逗號當成引數分隔符,
    // lighthouse 收到殘缺的類別清單,報告就會生出空的 categories。
    console.error("[stop] 報告的 categories 是空的——--only-categories 的逗號可能被 shell 吃掉了");
    process.exit(2);
  }
  scores.push(Object.fromEntries(Object.entries(report.categories).map(([k, v]) => [k, Math.round((v.score ?? 0) * 100)])));
  const a = report.audits;
  metrics.push({
    fcp: a["first-contentful-paint"].numericValue,
    lcp: a["largest-contentful-paint"].numericValue,
    tbt: a["total-blocking-time"].numericValue,
    tti: a["interactive"].numericValue,
    cls: a["cumulative-layout-shift"].numericValue,
  });
}
rmSync(dir, { recursive: true, force: true });

const median = (values) => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
const score = Object.fromEntries(Object.keys(scores[0]).map((k) => [k, median(scores.map((s) => s[k]))]));
const metric = Object.fromEntries(Object.keys(metrics[0]).map((k) => [k, median(metrics.map((m) => m[k]))]));

console.log(`\nlighthouse ${url}(${desktop ? "桌機" : "行動版"}預設,${runs} 次取中位數)`);
console.log("分數:", score);
console.log(`FCP ${Math.round(metric.fcp)} ms | LCP ${Math.round(metric.lcp)} ms | TBT ${Math.round(metric.tbt)} ms | TTI ${Math.round(metric.tti)} ms | CLS ${metric.cls.toFixed(3)}`);

if (minPerformance !== null && score.performance < minPerformance) {
  console.error(`[stop] performance ${score.performance} < 門檻 ${minPerformance}`);
  process.exit(1);
}
