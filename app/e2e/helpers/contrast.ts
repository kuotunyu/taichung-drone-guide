// 對比比值(WCAG 2.x 的相對亮度公式)。axe 對浮在 canvas 上的元素算不出背景(a11y.spec.ts 因此
// exclude #map),深色主題的地圖控制項要自己量:tests/contrast.test.ts 釘住已知色對。
export interface Rgba {
  r: number;
  g: number;
  b: number;
  /** 0–1 */
  a: number;
}

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };

function parseAlpha(value: string | undefined): number {
  if (value === undefined) return 1;
  return value.endsWith("%") ? parseFloat(value) / 100 : parseFloat(value);
}

/**
 * 解析 getComputedStyle 會回的寫法:rgb()/rgba()(逗號或空白語法)、color(srgb r g b / a)、#hex。
 * 看不懂就丟錯——量對比時猜顏色比不量更糟。
 */
export function parseCssColor(input: string): Rgba {
  const text = input.trim();
  let m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.%]+)\s*)?\)$/.exec(text);
  if (m) return { r: +m[1]!, g: +m[2]!, b: +m[3]!, a: parseAlpha(m[4]) };
  m = /^rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.%]+)\s*)?\)$/.exec(text);
  if (m) return { r: +m[1]!, g: +m[2]!, b: +m[3]!, a: parseAlpha(m[4]) };
  m = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.%]+)\s*)?\)$/.exec(text);
  if (m) return { r: +m[1]! * 255, g: +m[2]! * 255, b: +m[3]! * 255, a: parseAlpha(m[4]) };
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(text);
  if (m) {
    const n = parseInt(m[1]!, 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
  }
  throw new Error(`parseCssColor:看不懂的顏色 ${input}`);
}

/** 前景(可能半透明)疊在背景上,標準 source-over 合成 */
export function composite(fg: Rgba, bg: Rgba): Rgba {
  const a = fg.a + bg.a * (1 - fg.a);
  const mix = (f: number, b: number): number => (a === 0 ? 0 : (f * fg.a + b * bg.a * (1 - fg.a)) / a);
  return { r: mix(fg.r, bg.r), g: mix(fg.g, bg.g), b: mix(fg.b, bg.b), a };
}

export function relativeLuminance({ r, g, b }: Rgba): number {
  const linear = (channel: number): number => {
    const v = channel / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** 兩個不透明色的對比比值(1–21) */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * 前景對背景的對比,兩者都可能半透明(工具列是 0.92 的表面色浮在地圖上,底下是什麼不知道):
 * 背景先疊在白與黑上各算一次,取小的——地圖再怎麼亮或暗都不會比這個差。
 */
export function worstContrast(fg: string, bg: string): number {
  const f = parseCssColor(fg);
  const b = parseCssColor(bg);
  return Math.min(
    ...[WHITE, BLACK].map((under) => {
      const ground = composite(b, under);
      return contrastRatio(composite(f, ground), ground);
    }),
  );
}
