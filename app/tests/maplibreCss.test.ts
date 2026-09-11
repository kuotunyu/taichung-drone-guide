// 規則 19(b):engine.ts 的 scheduleAttributionCollapse 與 stage.css 的深色控制項規則都靠 MapLibre
// CSS 檔裡的 class 名。MapLibre 升版把 class 改名時,這條先紅,不要等到正式站的署名永遠收不起來。
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// vitest 跑在 app/(package.json 的 test script);import.meta.url 在 vitest 裡不是 file: URL
const css = readFileSync(resolve(process.cwd(), "node_modules/maplibre-gl/dist/maplibre-gl.css"), "utf8");

describe("maplibre-gl.css 仍有我們依賴的 class(計畫 23 Task 4)", () => {
  it.each([
    "maplibregl-compact",
    "maplibregl-compact-show",
    "maplibregl-ctrl-attrib",
    "maplibregl-ctrl-attrib-button",
    "maplibregl-ctrl-attrib-inner",
    "maplibregl-ctrl-group",
    "maplibregl-ctrl-icon",
  ])(".%s", (name) => {
    expect(css).toContain(`.${name}`);
  });

  it("compact-show 仍是「署名展開」的開關:有它 inner 才 display:block", () => {
    expect(css).toMatch(/\.maplibregl-ctrl-attrib\.maplibregl-compact-show \.maplibregl-ctrl-attrib-inner\{display:block\}/);
    expect(css).toMatch(/\.maplibregl-ctrl-attrib\.maplibregl-compact \.maplibregl-ctrl-attrib-inner\{display:none\}/);
  });
});
