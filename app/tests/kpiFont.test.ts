// 計畫 26(R2-P3-13):KPI 的數值用 var(--mono) 排版,但那個堆疊沒有中文字——
// 「尚未評估」「待查詢」「待重新計算」三個文字值會退回系統的最後手段字型(襯線),
// 與旁邊的數字看起來不像同一組。開發機實測:同一串中文在純 mono 下行高 44px,
// 補上 --font 之後 38.4px,與純中文字型一致。
//
// 為什麼讀 CSS 檔而不是量瀏覽器:實際選到哪一支字型是「這台機器裝了什麼」的事,
// E2E 環境與開發機的答案不同(實測 getComputedStyle 在 CI 的 headless 下還會回空字串)。
// 我們能保證的契約是堆疊本身,就釘堆疊——與 tests/maplibreCss.test.ts 同一套做法(規則 19)。
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/styles/base.css"), "utf8");
const tokens = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");

describe("KPI 數值的字型堆疊", () => {
  it(".kpi-card strong 先等寬、再中文字型", () => {
    const block = css.slice(css.indexOf(".kpi-card strong {"));
    const declaration = block.slice(0, block.indexOf("}"));
    expect(declaration).toContain("font-family: var(--mono), var(--font);");
  });

  it("--mono 沒有中文字型,--font 有(這就是要補後備的理由)", () => {
    const mono = tokens.slice(tokens.indexOf("--mono:"), tokens.indexOf(";", tokens.indexOf("--mono:")));
    const font = tokens.slice(tokens.indexOf("--font:"), tokens.indexOf(";", tokens.indexOf("--font:")));
    expect(mono).not.toMatch(/JhengHei|PingFang|Heiti/);
    expect(font).toMatch(/JhengHei|PingFang|Heiti/);
  });
});
