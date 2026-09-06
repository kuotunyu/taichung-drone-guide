// 地圖色票同步測試。
//
// MapLibre 的 paint 屬性不吃 CSS 變數,所以顏色必須在兩個地方各存一份:
// src/map/palette.ts(給圖層)與 src/styles/tokens.css(給圖例色塊)。
// 兩邊一旦不同步,圖例就會騙人——說某個顏色代表禁飛,地圖上卻是別的顏色。
// 這支測試把它們釘在一起。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MAP_PALETTE } from "../src/map/palette.ts";

const here = dirname(fileURLToPath(import.meta.url));
const tokensCss = readFileSync(resolve(here, "../src/styles/tokens.css"), "utf-8");

function cssVars(selector: string): Record<string, string> {
  const start = tokensCss.indexOf(selector);
  expect(start).toBeGreaterThanOrEqual(0);
  const block = tokensCss.slice(start, tokensCss.indexOf("}", start));
  const vars: Record<string, string> = {};
  for (const match of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    vars[match[1] as string] = (match[2] as string).trim();
  }
  return vars;
}

const SWATCH_MAP: [string, (theme: "light" | "dark") => string][] = [
  ["swatch-official-prohibited", (t) => MAP_PALETTE[t].official.prohibited],
  ["swatch-official-altitude", (t) => MAP_PALETTE[t].official.altitude],
  ["swatch-official-conditional", (t) => MAP_PALETTE[t].official.conditional],
  ["swatch-official-event", (t) => MAP_PALETTE[t].official.eventRestricted],
  ["swatch-official-other", (t) => MAP_PALETTE[t].official.other],
  ["swatch-caa-prohibited", (t) => MAP_PALETTE[t].caa.prohibited],
  ["swatch-caa-altitude", (t) => MAP_PALETTE[t].caa.altitude],
  ["swatch-marker-extreme", (t) => MAP_PALETTE[t].marker.extreme],
  ["swatch-marker-high", (t) => MAP_PALETTE[t].marker.high],
  ["swatch-marker-medium", (t) => MAP_PALETTE[t].marker.medium],
  ["swatch-marker-low", (t) => MAP_PALETTE[t].marker.low],
];

describe("地圖色票與 tokens.css 圖例色塊同步", () => {
  it("淺色主題:每個 --swatch-* 都等於 palette.ts 的對應值", () => {
    const vars = cssVars(":root {");
    for (const [name, pick] of SWATCH_MAP) {
      expect(vars[name], `--${name}`).toBe(pick("light"));
    }
  });

  it("深色主題:每個 --swatch-* 都等於 palette.ts 的對應值", () => {
    const vars = cssVars(':root[data-theme="dark"] {');
    for (const [name, pick] of SWATCH_MAP) {
      expect(vars[name], `--${name}`).toBe(pick("dark"));
    }
  });

  it("legacy 手繪地圖遺留的 --map-* 變數宣告已移除(換成 MapLibre 後零引用)", () => {
    // 只檢查「宣告」,不檢查註解——說明為什麼移除的那段文字本身會提到舊變數名
    const declarations = [...tokensCss.matchAll(/^\s*--([\w-]+):/gm)].map((m) => m[1] as string);
    expect(declarations.filter((name) => name.startsWith("map-"))).toEqual([]);
  });
});

describe("色票語意分離", () => {
  const themes: ("light" | "dark")[] = ["light", "dark"];

  it("四類法律分類的顏色彼此不重複", () => {
    for (const theme of themes) {
      const official = MAP_PALETTE[theme].official;
      const values = [official.prohibited, official.altitude, official.conditional, official.eventRestricted];
      expect(new Set(values).size, theme).toBe(values.length);
    }
  });

  it("教學風險標記不得與任何官方法律圖層同色", () => {
    // 接手前 markers 的「極高」與官方「禁止」都是 #c63e35,使用者無從分辨
    // 哪一個有法律效力、哪一個只是課堂示意。
    for (const theme of themes) {
      const { official, caa, marker } = MAP_PALETTE[theme];
      const legal = new Set([
        official.prohibited,
        official.altitude,
        official.conditional,
        official.eventRestricted,
        official.other,
        caa.prohibited,
        caa.altitude,
      ]);
      for (const value of [marker.extreme, marker.high, marker.medium, marker.low]) {
        expect(legal.has(value), `${theme} ${value}`).toBe(false);
      }
    }
  });

  it("民航局圖層不得與市府圖層同色(兩者罰則差一個量級)", () => {
    for (const theme of themes) {
      const { official, caa } = MAP_PALETTE[theme];
      expect(caa.prohibited).not.toBe(official.prohibited);
      expect(caa.altitude).not.toBe(official.altitude);
    }
  });

  it("深色主題的區名顏色必須是淺色(舊版寫死近黑,深色模式下看不見)", () => {
    expect(MAP_PALETTE.dark.district.label).not.toBe(MAP_PALETTE.light.district.label);
    expect(MAP_PALETTE.dark.district.label.toLowerCase()).toMatch(/^#[c-f]/);
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("currentMapTheme / paletteFor", { timeout: 20_000 }, () => {
  it("依 <html data-theme> 決定主題,沒設就是 light", async () => {
    const { currentMapTheme, paletteFor, MAP_PALETTE } = await import("../src/map/palette.ts");
    document.documentElement.removeAttribute("data-theme");
    expect(currentMapTheme()).toBe("light");
    expect(paletteFor(currentMapTheme())).toBe(MAP_PALETTE.light);
    document.documentElement.setAttribute("data-theme", "dark");
    expect(currentMapTheme()).toBe("dark");
    expect(paletteFor("dark")).toBe(MAP_PALETTE.dark);
    document.documentElement.removeAttribute("data-theme");
  });
});
