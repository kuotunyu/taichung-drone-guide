// 列出 base.css 裡的 class selector 在 index.html + src/**/*.ts 完全找不到字面值的。
// 只看 class(`.foo`),不看 tag / id / 屬性選擇器。
//
// **結果要人工確認,不自動刪**:動態組出來的 class(例如 `swatch-${x}`)會被誤判,
// maplibre 的 .maplibregl-* 是第三方 DOM 也不算。刪之前要 grep 前綴確認。
// 用法(於 app/):node scripts/css-unused.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const css = readFileSync(resolve(root, "src/styles/base.css"), "utf8");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|html)$/.test(name)) out.push(readFileSync(p, "utf8"));
  }
  return out;
}

const haystack = [readFileSync(resolve(root, "index.html"), "utf8"), ...walk(resolve(root, "src"))].join("\n");
const classes = new Set([...css.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]));
const unused = [...classes].filter((c) => !c.startsWith("maplibregl") && !haystack.includes(c)).sort();
console.log(`CSS 內 class 共 ${classes.size},在 index.html / src 找不到字面值的:${unused.length}`);
for (const c of unused) console.log("  ." + c);
console.log("\n(動態組合的 class 會被誤判,刪之前 grep 前綴確認;.maplibregl-* 已排除。)");
