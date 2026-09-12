// 計畫 26 Task 1(R2-P3-15):首頁「風險場域資料表」的手機卡片模式。
// 桌機標記(不傳 options)由 tests/sections.test.ts 的 legacy 保真測試守著,這裡只驗多出來的那一份。
import { describe, expect, it } from "vitest";

import { buildZoneTableMoreHtml, buildZoneTableRows, ZONE_TABLE_LABELS } from "../src/sections/zoneAnalysis.ts";
import { demoZones } from "../src/data/demoZones.ts";

describe("buildZoneTableRows(手機卡片)", () => {
  it("不傳 options:六欄一列,沒有「其他 N 欄」", () => {
    const html = buildZoneTableRows(demoZones.slice(0, 1));
    expect(html.match(/<td /g)).toHaveLength(6);
    expect(html).not.toContain("row-more");
  });

  it("cards:正面只有名稱 / 風險 / 建議,其餘三欄收進 details 但仍在 DOM 裡", () => {
    const html = buildZoneTableRows(demoZones.slice(0, 1), { cards: true });
    expect(html).toContain('class="row-title" data-label="名稱"');
    expect(html).toContain('class="row-badge" data-label="風險"');
    expect(html).toContain('data-label="建議"');
    expect(html).toContain("<summary>其他 3 欄</summary>");
    for (const label of ["行政區", "類型", "官方查詢"]) {
      expect(html, label + " 應該收在 details 裡,不是消失").toContain(`<dt>${label}</dt>`);
    }
  });

  it("limit:只產生前 N 列(資料本身不動)", () => {
    const html = buildZoneTableRows(demoZones, { cards: true, limit: 8 });
    expect(html.match(/<tr /g)).toHaveLength(8);
    expect(demoZones.length, "資料仍是完整的 42 筆").toBeGreaterThan(8);
  });

  it("欄名與 index.html 的 <thead> 同一份順序", () => {
    expect([...ZONE_TABLE_LABELS]).toEqual(["名稱", "行政區", "類型", "風險", "官方查詢", "建議"]);
  });

  it("表格語意用 role 明寫(display: block 會讓瀏覽器丟掉隱含語意)", () => {
    const html = buildZoneTableRows(demoZones.slice(0, 1), { cards: true });
    expect(html).toContain('<tr role="row">');
    expect(html.match(/role="cell"/g)).toHaveLength(4);
  });
});

describe("buildZoneTableMoreHtml", () => {
  it("有被截斷時說明筆數並連到資料表頁的場域頁籤", () => {
    const html = buildZoneTableMoreHtml(8, 42);
    expect(html).toContain("顯示前 8 筆(共 42 筆)");
    expect(html).toContain('href="./tables#tab-zones"');
  });

  it("沒有被截斷就不出現(桌機、或篩選後剩不到 8 筆)", () => {
    expect(buildZoneTableMoreHtml(8, 8)).toBe("");
    expect(buildZoneTableMoreHtml(42, 42)).toBe("");
  });
});
