// 原樣移植自 legacy app.js tableConfigs/renderDataTable()/renderCell()/exportCurrentTable()。
import { badgeClass, boolText, escapeHtml, paginate, searchRows, sortRows } from "../core/utils.ts";
import type { CsvColumn, PageResult } from "../core/utils.ts";
import type { TableKey, TableState } from "../core/store.ts";
import type { DemoZone, DroneRule } from "../types.ts";
import type { ScenarioRow } from "./scenarios.ts";
import { metadata } from "../data/content.ts";
import { ruleReferences } from "../data/ruleReferences.ts";

export interface TableConfig<T extends Record<string, unknown>> {
  rows: T[];
  notice: string;
  searchFields: string[];
  columns: CsvColumn[];
  /**
   * 手機卡片模式先露出的欄位(計畫 24 Task 1)。桌機不用這個欄位。
   * 全部欄位都攤在卡片上時,10 列要 5,234px(390×844 實測);只露三欄、其餘收進
   * 「其他欄位」的 <details>,回到 2,700 上下。挑的是「這是什麼 / 多嚴重 / 下一步」。
   */
  primary: string[];
}

// 三個頁籤的 row 形狀不同(DroneRule/DemoZone/ScenarioRow),但 state.activeTable 是
// 執行期才決定的聯集鍵——若讓每個頁籤保留各自精確型別,`tableConfigs[state.activeTable]`
// 會變成聯集型別,傳入 computeTablePage<T> 等泛型函式時 TS 無法收斂單一 T。
// 這裡統一收斂成 Record<string, unknown> 的共同形狀(執行期資料不受影響,
// buildTableConfigs 內部建構時仍是型別安全的),下游一律用此形狀操作。
export type AnyRow = Record<string, unknown>;

export interface TableConfigs {
  rules: TableConfig<AnyRow>;
  zones: TableConfig<AnyRow>;
  scenarios: TableConfig<AnyRow>;
}

export function buildTableConfigs(
  rules: DroneRule[],
  zones: DemoZone[],
  scenarioRows: ScenarioRow[],
): TableConfigs {
  const sourceByRuleId = new Map(ruleReferences.map((reference) => [reference.ruleId, reference]));
  const ruleRows = rules.map((rule) => ({
    ...rule,
    sourceName: sourceByRuleId.get(rule.id)?.sourceTitle ?? "來源細節待核對",
    sourceStatus: sourceByRuleId.get(rule.id)
      ? (sourceByRuleId.get(rule.id)?.kind === "guidance" ? "已核對：官方安全指引" : "已核對：法規依據")
      : "待核對",
  }));
  return {
    rules: {
      rows: ruleRows as unknown as AnyRow[],
      notice: "法規提醒摘要,請查看官方依據。",
      searchFields: ["title", "category", "summary", "detail", "riskLevel", "sourceName", "sourceStatus"],
      primary: ["title", "riskLevel", "summary"],
      columns: [
        { key: "category", label: "分類" },
        { key: "title", label: "標題" },
        { key: "riskLevel", label: "風險" },
        { key: "summary", label: "摘要" },
        { key: "sourceName", label: "來源" },
        { key: "sourceStatus", label: "來源狀態" },
      ],
    },
    zones: {
      rows: zones as unknown as AnyRow[],
      notice: `教學示意,非官方禁限飛清單。${metadata.demoDataNotice}`,
      searchFields: ["name", "district", "zoneType", "riskLevel", "reason", "suggestedAction"],
      primary: ["name", "riskLevel", "suggestedAction"],
      columns: [
        { key: "name", label: "名稱" },
        { key: "district", label: "行政區" },
        { key: "zoneType", label: "類型" },
        { key: "riskLevel", label: "風險" },
        { key: "needOfficialCheck", label: "需另查官方資料" },
        { key: "suggestedAction", label: "建議" },
      ],
    },
    scenarios: {
      rows: scenarioRows as unknown as AnyRow[],
      notice: "教學示意,非官方禁限飛清單。",
      searchFields: ["title", "district", "purpose", "computedLevel", "suggestion"],
      primary: ["title", "computedLevel", "suggestion"],
      columns: [
        { key: "title", label: "情境" },
        { key: "district", label: "行政區" },
        { key: "purpose", label: "目的" },
        { key: "altitude", label: "高度" },
        { key: "droneWeight", label: "重量" },
        { key: "computedScore", label: "分數" },
        { key: "computedLevel", label: "風險" },
        { key: "suggestion", label: "建議" },
      ],
    },
  };
}

export function computeTablePage<T extends Record<string, unknown>>(
  config: TableConfig<T>,
  tableState: TableState,
): PageResult<T> {
  const sorted = computeSearchedSortedRows(config, tableState);
  return paginate(sorted, tableState.page, 10);
}

/** 搜尋+排序但不分頁,供 CSV 匯出使用(legacy exportCurrentTable 匯出全部符合條件的列,非僅當前頁)。 */
export function computeSearchedSortedRows<T extends Record<string, unknown>>(
  config: TableConfig<T>,
  tableState: Pick<TableState, "search" | "sortKey" | "sortDir">,
): T[] {
  const searched = searchRows(config.rows, tableState.search, config.searchFields);
  return sortRows(searched, tableState.sortKey, tableState.sortDir);
}

export function buildTableHead(columns: CsvColumn[], tableState: TableState): string {
  const cells = columns
    .map((column) => {
      const key = typeof column === "string" ? column : column.key;
      const label = typeof column === "string" ? column : (column.label ?? column.key);
      const indicator =
        tableState.sortKey === key ? (tableState.sortDir === "asc" ? " ▲" : " ▼") : "";
      return `<th><button type="button" data-sort-key="${escapeHtml(key)}">${escapeHtml(label + indicator)}</button></th>`;
    })
    .join("");
  return `<tr>${cells}</tr>`;
}

export function renderCell(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (key === "riskLevel" || key === "computedLevel") {
    return `<span class="${badgeClass(value)}">${escapeHtml(value)}</span>`;
  }
  if (typeof value === "boolean") return boolText(value);
  if (key === "altitude") return escapeHtml(`${value}m`);
  if (key === "droneWeight") return escapeHtml(`${value}g`);
  return escapeHtml(value);
}

/**
 * 計畫 24 Task 1:每個 td 帶 `data-label`(欄名)。≤820 時表格改成卡片,`thead` 收起來,
 * 欄名由 CSS 的 `td::before { content: attr(data-label) }` 印在值的左邊——同一份欄名,
 * 不另外寫一份手機標記(規則 19:重複來源會腐爛)。
 *
 * `role` 是刻意加的:`display: block` 會讓瀏覽器丟掉 table / row / cell 的隱含語意
 * (卡片化的已知代價),明寫 role 才能在手機上保住表格語意。桌機是原生語意的同義詞,不影響。
 */
const columnKey = (column: CsvColumn): string => (typeof column === "string" ? column : column.key);
const columnLabel = (column: CsvColumn): string =>
  typeof column === "string" ? column : (column.label ?? column.key);

/** 風險欄由 renderCell 畫成徽章;卡片模式讓它跟標題同一行,不必再印一次欄名 */
const BADGE_KEYS = ["riskLevel", "computedLevel"];

function cellHtml(row: Record<string, unknown>, column: CsvColumn, cardRole?: "title" | "badge"): string {
  const className = cardRole ? ` class="row-${cardRole}"` : "";
  return `<td role="cell"${className} data-label="${escapeHtml(columnLabel(column))}">${renderCell(row, columnKey(column))}</td>`;
}

export function buildTableBody(
  rows: Record<string, unknown>[],
  columns: CsvColumn[],
  options: { primary?: readonly string[] } = {},
): string {
  if (!rows.length) {
    return `<tr role="row"><td role="cell" colspan="${columns.length}">沒有符合條件的資料。</td></tr>`;
  }
  const primary = options.primary;
  return rows
    .map((row) => {
      if (!primary) {
        return `<tr role="row">${columns.map((column) => cellHtml(row, column)).join("")}</tr>`;
      }
      // 手機卡片:先露出 primary 的欄位,其餘收進一個 <details>(summary 說清楚裡面有幾欄)
      const shown = columns.filter((column) => primary.includes(columnKey(column)));
      // 第一個 primary 欄是卡片標題,風險欄是它旁邊的徽章——這兩個不印欄名(看得出來是什麼)
      const titleKey = primary[0];
      const rest = columns.filter((column) => !primary.includes(columnKey(column)));
      const restHtml = rest.length
        ? `<td role="cell" class="row-more" colspan="${rest.length}">` +
          `<details class="row-more__details"><summary>其他 ${rest.length} 欄</summary><dl>` +
          rest
            .map(
              (column) =>
                `<dt>${escapeHtml(columnLabel(column))}</dt><dd>${renderCell(row, columnKey(column))}</dd>`,
            )
            .join("") +
          "</dl></details></td>"
        : "";
      return (
        `<tr role="row">` +
        shown
          .map((column) => {
            const key = columnKey(column);
            if (key === titleKey) return cellHtml(row, column, "title");
            if (BADGE_KEYS.includes(key)) return cellHtml(row, column, "badge");
            return cellHtml(row, column);
          })
          .join("") +
        `${restHtml}</tr>`
      );
    })
    .join("");
}

/** 手機卡片模式沒有表頭可以點,排序改用工具列的下拉。選項與表頭同一份 columns。 */
export function buildSortOptionsHtml(columns: CsvColumn[], sortKey: string): string {
  return columns
    .map((column) => {
      const key = typeof column === "string" ? column : column.key;
      const label = typeof column === "string" ? column : (column.label ?? column.key);
      const selected = key === sortKey ? " selected" : "";
      return `<option value="${escapeHtml(key)}"${selected}>${escapeHtml(label)}</option>`;
    })
    .join("");
}

export const SORT_DIR_LABEL = { asc: "由小到大", desc: "由大到小" } as const;

export function buildPageInfoText(page: PageResult<unknown>): string {
  return `第 ${page.page} / ${page.totalPages} 頁，共 ${page.total} 筆`;
}

export function exportFilename(activeTable: TableKey): string {
  const prefix = activeTable === "rules" ? "" : "teaching-";
  return `taichung-drone-${prefix}${activeTable}.csv`;
}

export interface TableExport<T extends Record<string, unknown>> {
  filename: string;
  columns: CsvColumn[];
  rows: T[];
}

/** 匯出完整搜尋/排序結果；教材頁籤在每列附上資料性質，不插入額外說明列。 */
export function buildTableExport<T extends Record<string, unknown>>(
  key: TableKey,
  config: TableConfig<T>,
  tableState: Pick<TableState, "search" | "sortKey" | "sortDir">,
): TableExport<Record<string, unknown>> {
  const rows = computeSearchedSortedRows(config, tableState);
  if (key === "rules") {
    return { filename: exportFilename(key), columns: config.columns, rows };
  }
  return {
    filename: exportFilename(key),
    columns: [...config.columns, { key: "dataNature", label: "資料性質" }],
    rows: rows.map((row) => ({ ...row, dataNature: "教學示意,非官方資料" })),
  };
}
