// 一次性腳本(A12):產生 PWA manifest 需要的 192x192 / 512x512 PNG 圖示。
// 沒有沿用 public/favicon.svg——那個檔案用了 mask + Gaussian blur filter + CSS
// `color(display-p3 ...)` 這類現代瀏覽器才吃得下的語法,resvg(這個環境唯一能用的
// 純 Node SVG 轉 PNG 工具,無 ImageMagick/sharp)無法正確解析,渲出來整張變黑色色塊。
// 改成手繪一個簡單的無人機圖示(純幾何圖形,四轉子+機身+禁止符號),用 app 本身的
// --accent 主色當底色,resvg 能正確渲染,也比沿用泛用 scaffold 圖示更貼題。
// 跑法:node scripts/generate-pwa-icons.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const here = dirname(fileURLToPath(import.meta.url));
const ACCENT = "#007f73";
const outDir = resolve(here, "../public/icons");
mkdirSync(outDir, { recursive: true });

// 100x100 viewBox 的簡易無人機圖示:機身 + 四支轉子臂 + 禁止符號(呼應「禁飛區查詢」主題)。
const DRONE_GLYPH = `
  <g stroke="#ffffff" stroke-width="5" stroke-linecap="round">
    <line x1="30" y1="30" x2="70" y2="70" />
    <line x1="70" y1="30" x2="30" y2="70" />
  </g>
  <circle cx="30" cy="30" r="11" fill="none" stroke="#ffffff" stroke-width="5" />
  <circle cx="70" cy="30" r="11" fill="none" stroke="#ffffff" stroke-width="5" />
  <circle cx="30" cy="70" r="11" fill="none" stroke="#ffffff" stroke-width="5" />
  <circle cx="70" cy="70" r="11" fill="none" stroke="#ffffff" stroke-width="5" />
  <rect x="42" y="42" width="16" height="16" rx="4" fill="#ffffff" />
`;

function buildSquareSvg(size) {
  const padding = size * 0.16;
  const inner = size - padding * 2;
  const scale = inner / 100;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<rect width="${size}" height="${size}" rx="${size * 0.18}" fill="${ACCENT}"/>` +
    `<g transform="translate(${padding},${padding}) scale(${scale})">${DRONE_GLYPH}</g>` +
    "</svg>"
  );
}

for (const size of [192, 512]) {
  const svg = buildSquareSvg(size);
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: size } });
  const png = resvg.render().asPng();
  const outPath = resolve(outDir, `icon-${size}.png`);
  writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${png.length} bytes)`);
}
