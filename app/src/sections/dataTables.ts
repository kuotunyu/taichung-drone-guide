// 原樣移植自 legacy app.js tableConfigs/renderDataTable()/renderCell()/exportCurrentTable()。
import { badgeClass, boolText, escapeHtml, paginate, searchRows, sortRows } from "../core/utils.ts";
import type { CsvColumn, PageResult } from "../core/utils.ts";
import type { TableKey, TableState } from "../core/store.ts";
import type { DemoZone, DroneRule } from "../types.ts";
import type { ScenarioRow } from "./scenarios.ts";

export interface TableConfig<T extends Record<string, unknown>> {
  rows: T[];
  searchFields: string[];
  columns: CsvColumn[];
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
  return {
    rules: {
      rows: rules as unknown as AnyRow[],
      searchFields: ["title", "category", "summary", "detail", "riskLevel", "sourceName"],
      columns: [
        { key: "category", label: "分類" },
        { key: "title", label: "標題" },
        { key: "riskLevel", label: "風險" },
        { key: "summary", label: "摘要" },
        { key: "sourceName", label: "來源" },
      ],
    },
    zones: {
      rows: zones as unknown as AnyRow[],
      searchFields: ["name", "district", "zoneType", "riskLevel", "reason", "suggestedAction"],
      columns: [
        { key: "name", label: "名稱" },
        { key: "district", label: "行政區" },
        { key: "zoneType", label: "類型" },
        { key: "riskLevel", label: "風險" },
        { key: "needOfficialCheck", label: "官方查詢" },
        { key: "suggestedAction", label: "建議" },
      ],
    },
    scenarios: {
      rows: scenarioRows as unknown as AnyRow[],
      searchFields: ["title", "district", "purpose", "computedLevel", "suggestion"],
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

export function buildTableBody(rows: Record<string, unknown>[], columns: CsvColumn[]): string {
  if (!rows.length) {
    return `<tr><td colspan="${columns.length}">沒有符合條件的資料。</td></tr>`;
  }
  return rows
    .map((row) => {
      const cells = columns
        .map((column) => {
          const key = typeof column === "string" ? column : column.key;
          return `<td>${renderCell(row, key)}</td>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");
}

export function buildPageInfoText(page: PageResult<unknown>): string {
  return `第 ${page.page} / ${page.totalPages} 頁，共 ${page.total} 筆`;
}

export function exportFilename(activeTable: TableKey): string {
  return `taichung-drone-${activeTable}.csv`;
}
