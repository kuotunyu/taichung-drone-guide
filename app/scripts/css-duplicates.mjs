// 列出 base.css 裡「同一 selector 在同一 media 情境下單獨宣告 >=N 次」的清單。
// 用法(於 app/):node scripts/css-duplicates.mjs [--min=3] [--file=src/styles/base.css]
//
// 只算單獨區塊(`.tab { … }`)。群組區塊(`.tab, .card { … }`)另外算,不列為重複——
// 那是共用宣告,不是同一個 selector 被寫了兩次。合併時要小心:單獨區塊若在群組規則
// 之前,搬到群組之後會改變優先序(第一輪 .kpi-card 就是這樣被快照抓到 22 處差異)。
//
// 解析是逐字元的,不是逐行。逐行版本會被單行規則(`a { b: c; }` 同時含 { 與 })
// 弄壞括號深度,實測會漏掉 select 的 5 個頂層區塊、少算 .card 一個。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// key 的分隔字元。用 NUL 是因為 media query 與 selector 兩邊都可能含空格與標點;
// 這裡用 String.fromCharCode 產生,不在原始碼裡放實際位元組(那會讓 git 判定為二進位檔)。
const SEP = String.fromCharCode(0);

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
);
const min = Number(args.min ?? 3);
const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(here, "..", args.file ?? "src/styles/base.css");
const raw = readFileSync(file, "utf8");
const totalLines = raw.split("\n").length;

// 註解換成等長空白,行號才不會跑掉
const css = raw.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));

const counts = new Map();
const grouped = new Map();
const stack = [];          // at-rule 的堆疊(只關心 @media)
let prelude = "";
let line = 1;

const mediaContext = () => {
  const medias = stack.filter((s) => s.startsWith("@media"));
  return medias.length ? medias.join(" && ") : "top";
};

for (let i = 0; i < css.length; i += 1) {
  const ch = css[i];
  if (ch === "\n") line += 1;
  if (ch === "{") {
    const text = prelude.trim().replace(/\s+/g, " ");
    prelude = "";
    if (text.startsWith("@")) {
      stack.push(text);
      continue;
    }
    stack.push("");         // 一般規則區塊
    const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
    const target = parts.length === 1 ? counts : grouped;
    for (const part of parts) {
      const key = mediaContext() + SEP + part;
      if (!target.has(key)) target.set(key, []);
      target.get(key).push(line);
    }
    continue;
  }
  if (ch === "}") {
    stack.pop();
    prelude = "";
    continue;
  }
  prelude += ch;
}

const rows = [...counts.entries()]
  .map(([key, lineNos]) => {
    const [m, sel] = key.split(SEP);
    return { media: m, selector: sel, n: lineNos.length, lines: lineNos };
  })
  .filter((r) => r.n >= min)
  .sort((a, b) => b.n - a.n || a.selector.localeCompare(b.selector));

console.log(`單獨宣告 >=${min} 次的 selector:${rows.length}`);
for (const r of rows) {
  console.log(`  ${String(r.n).padStart(2)}x  ${r.selector.padEnd(30)} [${r.media}]  行 ${r.lines.join(", ")}`);
}
const twice = [...counts.values()].filter((v) => v.length === 2).length;
console.log(`\n單獨宣告恰好 2 次的:${twice}`);
console.log(`總行數:${totalLines}`);
process.exit(rows.length ? 1 : 0);
