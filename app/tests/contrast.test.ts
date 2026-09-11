// e2e/helpers/contrast.ts 的純函式:用已知色對釘住,量深色控制項的 E2E 才有可信的尺。
import { describe, expect, it } from "vitest";
import { composite, contrastRatio, parseCssColor, relativeLuminance, worstContrast } from "../e2e/helpers/contrast.ts";

describe("parseCssColor", () => {
  it("rgb / rgba 逗號語法", () => {
    expect(parseCssColor("rgb(23, 32, 31)")).toEqual({ r: 23, g: 32, b: 31, a: 1 });
    expect(parseCssColor("rgba(0, 0, 0, 0.75)")).toEqual({ r: 0, g: 0, b: 0, a: 0.75 });
  });

  it("color(srgb …/ a)(Chromium 對 color-mix 的計算值)與 #hex", () => {
    const c = parseCssColor("color(srgb 0.0901961 0.12549 0.121569 / 0.92)");
    expect(c.r).toBeCloseTo(23, 0);
    expect(c.g).toBeCloseTo(32, 0);
    expect(c.b).toBeCloseTo(31, 0);
    expect(c.a).toBe(0.92);
    expect(parseCssColor("#767676")).toEqual({ r: 118, g: 118, b: 118, a: 1 });
    expect(parseCssColor("#ffffff80").a).toBeCloseTo(0.502, 2);
  });

  it("看不懂就丟錯,不猜", () => {
    expect(() => parseCssColor("hsl(0 0% 50%)")).toThrow(/看不懂/);
  });
});

describe("contrastRatio / relativeLuminance", () => {
  it("黑白 21:1;白對白 1:1", () => {
    const white = parseCssColor("#ffffff");
    const black = parseCssColor("#000000");
    expect(relativeLuminance(white)).toBeCloseTo(1, 5);
    expect(relativeLuminance(black)).toBe(0);
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, black)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBe(1);
  });

  it("#767676 對白是 WCAG 常引用的 4.54:1", () => {
    expect(contrastRatio(parseCssColor("#767676"), parseCssColor("#ffffff"))).toBeCloseTo(4.54, 2);
  });
});

describe("composite / worstContrast", () => {
  it("半透明白疊在黑上是中灰", () => {
    const mixed = composite({ r: 255, g: 255, b: 255, a: 0.5 }, parseCssColor("#000000"));
    expect(mixed.r).toBeCloseTo(127.5, 5);
    expect(mixed.a).toBe(1);
  });

  it("兩邊都不透明時等於 contrastRatio;背景半透明時取白底與黑底較差的那個", () => {
    expect(worstContrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    // 深色表面 0.92 疊在白底上會變亮一點,對淺色文字的對比比黑底差,worst 取的是白底那次
    const onWhite = (() => {
      const ground = composite(parseCssColor("rgba(23, 32, 31, 0.92)"), parseCssColor("#ffffff"));
      return contrastRatio(parseCssColor("#edf7f3"), ground);
    })();
    expect(worstContrast("#edf7f3", "rgba(23, 32, 31, 0.92)")).toBeCloseTo(onWhite, 5);
  });
});
