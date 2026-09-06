// 本機關卡總表。取代 CI 的角色:這個專案沒有 remote,所有關卡原本都靠人記得跑
// (docs/ROADMAP.md P1-4)。把它們收成一個指令,並讓 npm run deploy 依賴它,
// 「沒過就上不了線」這件事才有強制力,而不是靠自律。
//
// 分三層,因為「慢到會被繞過的關卡等於沒有關卡」:
//   npm run verify:quick  型別 + lint,約 12 秒 —— pre-commit hook 跑這層
//   npm run verify:fast   再加單元測試與 pipeline pytest,約 90 秒 —— 一批工作做完跑
//   npm run verify        再加 build 與 E2E,約 4 分鐘 —— npm run deploy 會強制跑這層
//
// 每一關各自是獨立子行程,一關失敗就停,並印出是哪一關、怎麼單獨重跑。
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(appRoot, "..");
const pythonPath = resolve(repoRoot, "pipeline", ".venv", "Scripts", "python.exe");
// 1 = quick(型別/lint)、2 = fast(再加單元與 pytest)、3 = full(再加 build 與 E2E)
const LEVELS = { quick: 1, fast: 2, full: 3 };
const requested = process.argv.find((arg) => arg.startsWith("--level="))?.slice(8) ?? "full";
const level = LEVELS[requested];
if (!level) {
  console.error(`未知的層級 ${requested}——可用:quick / fast / full`);
  process.exit(2);
}

/** @type {{name: string, cmd: string, args: string[], cwd: string, tier: number, rerun: string}[]} */
const GATES = [
  {
    name: "TypeScript 型別(src)",
    cmd: "npx", args: ["tsc", "--noEmit"], cwd: appRoot, tier: 1,
    rerun: "cd app && npm run typecheck",
  },
  {
    name: "TypeScript 型別(e2e)",
    cmd: "npx", args: ["tsc", "-p", "e2e", "--noEmit"], cwd: appRoot, tier: 1,
    rerun: "cd app && npm run typecheck:e2e",
  },
  {
    name: "ESLint",
    cmd: "npx", args: ["eslint", "src", "tests", "e2e"], cwd: appRoot, tier: 1,
    rerun: "cd app && npm run lint",
  },
  {
    name: "前端單元測試(Vitest)",
    cmd: "npx", args: ["vitest", "run"], cwd: appRoot, tier: 2,
    rerun: "cd app && npm run test",
  },
  {
    name: "pipeline 測試(pytest)",
    cmd: pythonPath, args: ["-m", "pytest", "-q"], cwd: resolve(repoRoot, "pipeline"), tier: 2,
    rerun: "cd pipeline && .venv/Scripts/python -m pytest -q",
  },
  {
    name: "正式建置(vite build)",
    cmd: "npx", args: ["vite", "build"], cwd: appRoot, tier: 3,
    rerun: "cd app && npm run build",
  },
  {
    name: "E2E(Playwright)",
    cmd: "npx", args: ["playwright", "test"], cwd: appRoot, tier: 3,
    rerun: "cd app && npm run test:e2e",
  },
];

const selected = GATES.filter((gate) => gate.tier <= level);
const needsPython = selected.some((gate) => gate.cmd === pythonPath);

if (needsPython && !existsSync(pythonPath)) {
  console.error(`[stop] 找不到 pipeline 的 venv:${pythonPath}`);
  console.error("       pipeline 測試是資料正確性的唯一防線,不允許靜默略過。");
  console.error("       建立方式見 pipeline/README 或 app/README.md〈測試〉。");
  process.exit(2);
}

// venv 存在不代表版本對,而版本錯了不會有任何錯誤訊息:`python -m venv` 用的是當下
// 手邊那支 python,新機器上那支未必是 3.9(2026-09-06 換機器時實際遇到 Anaconda 3.11),
// pip install 也會照樣成功。但 pipeline 是照 3.9 的限制寫的(第 6 節規則 9:不用 match、
// 不用執行期 X | Y),requirements 釘死的 PyMuPDF / shapely 也是 3.9 年代的輪子。
// 少了這道,七道關卡會在版本錯的 venv 上全綠,問題拖到執行期才爆(ROADMAP R2-P3-8)。
if (needsPython) {
  const pinned = readFileSync(resolve(repoRoot, "pipeline", ".python-version"), "utf-8").trim();
  const probe = spawnSync(pythonPath, ["--version"], { encoding: "utf8" });
  // 版本字串用 split 取,刻意不用正規表示式:這個檔案曾經被 heredoc 吃掉一層反斜線
  // 而讓斷言假性通過(第 6 節規則 15)。沒有反斜線就沒有那個風險。
  const reported = `${probe.stdout ?? ""}${probe.stderr ?? ""}`.trim();
  const actual = reported.split(" ").pop() ?? "";
  if (!actual || (actual !== pinned && !actual.startsWith(`${pinned}.`))) {
    console.error(`[stop] pipeline 的 venv 是「${reported || "無法取得版本"}」,但 pipeline/.python-version 釘的是 ${pinned}。`);
    console.error("       版本不符時 pytest 可能照樣全過,問題會拖到執行期才爆。");
    console.error(`       重建:rm -rf pipeline/.venv && uv python install ${pinned}`);
    console.error(`             cd pipeline && "$(uv python find ${pinned})" -m venv .venv`);
    console.error("             .venv/Scripts/python -m pip install -r requirements.txt -r requirements-dev.txt");
    console.error("       詳見 docs/ROADMAP.md §1.5 注意事項 7。");
    process.exit(2);
  }
}

console.log(`關卡 ${selected.length} 道(層級 ${requested})
`);

const results = [];
for (const [index, gate] of selected.entries()) {
  const label = `[${index + 1}/${selected.length}] ${gate.name}`;
  process.stdout.write(`${label} … `);
  const started = Date.now();
  const run = spawnSync(gate.cmd, gate.args, {
    cwd: gate.cwd,
    stdio: "pipe",
    shell: process.platform === "win32",
    encoding: "utf8",
    env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (run.status === 0) {
    console.log(`PASS (${seconds}s)`);
    results.push({ gate, ok: true });
    continue;
  }
  console.log(`FAIL (${seconds}s)\n`);
  process.stdout.write(run.stdout ?? "");
  process.stderr.write(run.stderr ?? "");
  console.error(`\n[stop] 「${gate.name}」未通過。單獨重跑:${gate.rerun}`);
  console.error(`       後面 ${selected.length - index - 1} 道關卡未執行。`);
  process.exit(1);
}

console.log(`\n${results.length} 道關卡全部通過。`);
