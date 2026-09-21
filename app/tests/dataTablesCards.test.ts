// 計畫 24 Task 1:/tables 的手機卡片模式。桌機標記(不傳 primary)由 tests/sections.test.ts 的
// legacy 保真測試守著,這裡只驗「傳了 primary 之後多出來的那一份」。
import { describe, expect, it } from "vitest";

import {
  buildTableExport,
  buildSortOptionsHtml,
  buildTableBody,
  buildTableConfigs,
  SORT_DIR_LABEL,
} from "../src/sections/dataTables.ts";
import type { TableState } from "../src/core/store.ts";
import { droneRules, flightScenarios } from "../src/data/content.ts";
import { demoZones } from "../src/data/demoZones.ts";
import { getScenarioRows } from "../src/sections/scenarios.ts";

const configs = buildTableConfigs(droneRules, demoZones, getScenarioRows(flightScenarios, demoZones));
const rulesRow = configs.rules.rows[0]!;

describe("buildTableBody(卡片模式)", () => {
  it("不傳 primary:每一欄都是一個 td,沒有「其他 N 欄」", () => {
    const html = buildTableBody([rulesRow], configs.rules.columns);
    expect(html.match(/<td /g)).toHaveLength(configs.rules.columns.length);
    expect(html).not.toContain("row-more");
  });

  it("傳 primary:只有 primary 的欄位在卡片正面,其餘收進 details", () => {
    const html = buildTableBody([rulesRow], configs.rules.columns, { primary: configs.rules.primary });
    // rules 有 6 欄、primary 3 欄 → 正面 3 格 + 1 格 row-more
    expect(html.match(/<td /g)).toHaveLength(4);
    expect(html).toContain('class="row-more"');
    expect(html).toContain("<summary>其他 3 欄</summary>");
    // 收起來的欄位仍然在 DOM 裡(搜尋得到、展開就看得到),不是被丟掉
    expect(html).toContain("<dt>分類</dt>");
    expect(html).toContain("<dt>來源</dt>");
    expect(html).toContain("<dt>來源狀態</dt><dd>已核對：法規依據</dd>");
  });

  it("第一個 primary 欄是標題、風險欄是徽章,這兩格不印欄名", () => {
    const html = buildTableBody([rulesRow], configs.rules.columns, { primary: configs.rules.primary });
    expect(html).toContain('<td role="cell" class="row-title" data-label="標題">');
    expect(html).toContain('<td role="cell" class="row-badge" data-label="風險">');
    // 摘要維持一般格(CSS 會把欄名當行內前綴)
    expect(html).toContain('<td role="cell" data-label="摘要">');
  });

  it("三個頁籤的 primary 都挑到「這是什麼 / 多嚴重 / 下一步」", () => {
    expect(configs.rules.primary).toEqual(["title", "riskLevel", "summary"]);
    expect(configs.zones.primary).toEqual(["name", "riskLevel", "suggestedAction"]);
    expect(configs.scenarios.primary).toEqual(["title", "computedLevel", "suggestion"]);
    // primary 的每一個 key 都要真的存在於 columns,否則卡片會少一格而且不會報錯
    for (const config of [configs.rules, configs.zones, configs.scenarios]) {
      const keys = config.columns.map((column) => (typeof column === "string" ? column : column.key));
      for (const key of config.primary) expect(keys).toContain(key);
    }
  });

  it("沒有資料時仍然是一格 colspan,不會生出空的 details", () => {
    const html = buildTableBody([], configs.rules.columns, { primary: configs.rules.primary });
    expect(html).toContain("沒有符合條件的資料。");
    expect(html).not.toContain("row-more");
  });

  it("表格語意用 role 明寫(display: block 會讓瀏覽器丟掉隱含語意)", () => {
    const html = buildTableBody([rulesRow], configs.rules.columns, { primary: configs.rules.primary });
    expect(html).toContain('<tr role="row">');
    expect(html.match(/role="cell"/g)?.length).toBe(4);
  });
});

describe("buildSortOptionsHtml(卡片模式的排序入口)", () => {
  it("選項與表頭同一份 columns,目前的 sortKey 被選起來", () => {
    const html = buildSortOptionsHtml(configs.zones.columns, "riskLevel");
    expect(html.match(/<option /g)).toHaveLength(configs.zones.columns.length);
    expect(html).toContain('<option value="riskLevel" selected>風險</option>');
    expect(html).toContain('<option value="name">名稱</option>');
  });

  it("方向文字是使用者看得懂的中文,不是 asc / desc", () => {
    expect(SORT_DIR_LABEL.asc).toBe("由小到大");
    expect(SORT_DIR_LABEL.desc).toBe("由大到小");
  });
});

describe("buildTableExport(教材資料匯出)", () => {
  const state: TableState = { search: "高美", sortKey: "name", sortDir: "asc", page: 1 };

  it("zones 匯出保留搜尋結果並增加資料性質欄", () => {
    const result = buildTableExport("zones", configs.zones, state);
    expect(result.filename).toBe("taichung-drone-teaching-zones.csv");
    expect(result.columns.at(-1)).toEqual({ key: "dataNature", label: "資料性質" });
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      name: "清水高美濕地遊客區",
      needOfficialCheck: true,
      dataNature: "教學示意,非官方資料",
    });
  });

  it("rules 維持原檔名與原欄位", () => {
    const result = buildTableExport("rules", configs.rules, { ...state, search: "" });
    expect(result.filename).toBe("taichung-drone-rules.csv");
    expect(result.columns).toEqual(configs.rules.columns);
    expect(result.rows[0]).not.toHaveProperty("dataNature");
  });

  it("scenarios 同樣使用 teaching 檔名與資料性質欄", () => {
    const result = buildTableExport("scenarios", configs.scenarios, { ...state, search: "" });
    expect(result.filename).toBe("taichung-drone-teaching-scenarios.csv");
    expect(result.columns.at(-1)).toEqual({ key: "dataNature", label: "資料性質" });
    expect(result.rows.every((row) => row.dataNature === "教學示意,非官方資料")).toBe(true);
  });
});
