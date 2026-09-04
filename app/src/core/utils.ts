// 自 legacy js/utils.js 移植的純函式。行為以 tests/fixtures 與 utils.test.ts 鎖定。
// DOM 相關(byId、CSV 下載觸發)不在此檔,將於 Phase A4 落入 dom.ts。

export function clamp(value: unknown, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}

export function escapeHtml(value: unknown): string {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalize(value: unknown): string {
  return String(value == null ? "" : value).trim().toLowerCase();
}

export function searchRows<T extends object>(rows: T[], keyword: unknown, fields: string[]): T[] {
  const q = normalize(keyword);
  if (!q) return rows.slice();
  return rows.filter((row) => {
    const record = row as Record<string, unknown>;
    return fields.some((field) => normalize(record[field]).indexOf(q) !== -1);
  });
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const textA = String(a == null ? "" : a);
  const textB = String(b == null ? "" : b);
  return textA.localeCompare(textB, "zh-Hant", { numeric: true });
}

export function sortRows<T extends object>(
  rows: T[],
  field: string | null | undefined,
  direction?: string,
): T[] {
  if (!field) return rows.slice();
  const sign = direction === "desc" ? -1 : 1;
  return rows
    .slice()
    .sort(
      (a, b) =>
        compareValues((a as Record<string, unknown>)[field], (b as Record<string, unknown>)[field]) *
        sign,
    );
}

export interface PageResult<T> {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function paginate<T>(rows: T[], page: unknown, pageSize: unknown): PageResult<T> {
  const total = rows.length;
  const size = Math.max(1, Number(pageSize) || 10);
  const totalPages = Math.max(1, Math.ceil(total / size));
  const safePage = clamp(page, 1, totalPages);
  const start = (safePage - 1) * size;
  return {
    rows: rows.slice(start, start + size),
    page: safePage,
    pageSize: size,
    total,
    totalPages,
  };
}

export function countBy<T extends object>(rows: T[], field: string): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, row) => {
    const raw = (row as Record<string, unknown>)[field];
    const key = raw == null || raw === "" ? "未分類" : String(raw);
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
}

export function groupBy<T extends object>(rows: T[], field: string): Record<string, T[]> {
  // legacy 用 falsy fallback(非 countBy 的 null/空字串判斷),原樣保留避免行為走樣。
  return rows.reduce<Record<string, T[]>>((acc, row) => {
    const key = ((row as Record<string, unknown>)[field] as string) || "未分類";
    (acc[key] ??= []).push(row);
    return acc;
  }, {});
}

export function sumBy<T extends object>(rows: T[], field: string): number {
  return rows.reduce((sum, row) => {
    const value = Number((row as Record<string, unknown>)[field]);
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);
}

export interface ChartEntry {
  label: string;
  value: number;
}

export function toEntries(counts: Record<string, number>): ChartEntry[] {
  return Object.keys(counts).map((key) => ({ label: key, value: counts[key] ?? 0 }));
}

export type CsvColumn = string | { key: string; label?: string };

function csvCell(value: unknown): string {
  const text = String(value == null ? "" : value).replace(/"/g, '""');
  return `"${text}"`;
}

/**
 * 產生 CSV 字串(含 UTF-8 BOM,Excel 中文相容)。
 * 下載觸發(Blob/anchor)屬 DOM 職責,Phase A4 於 dom.ts 實作。
 */
export function buildCsv<T extends object>(rows: T[], columns?: CsvColumn[]): string {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeColumns: CsvColumn[] =
    Array.isArray(columns) && columns.length
      ? columns
      : Object.keys((safeRows[0] as Record<string, unknown>) ?? {});
  const header = safeColumns.map((column) =>
    csvCell(typeof column === "string" ? column : (column.label ?? column.key)),
  );
  const lines = [header.join(",")];
  safeRows.forEach((row) => {
    const record = row as Record<string, unknown>;
    lines.push(
      safeColumns
        .map((column) => {
          const key = typeof column === "string" ? column : column.key;
          return csvCell(record[key]);
        })
        .join(","),
    );
  });
  return "﻿" + lines.join("\n");
}

export function getStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function setStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隱私模式等環境下 storage 可能不可用;應用需照常運作。
  }
}

export function badgeClass(level: unknown): string {
  if (level === "極高") return "badge danger";
  if (level === "高") return "badge high";
  if (level === "中") return "badge medium";
  return "badge low";
}

export function boolText(value: unknown): string {
  return value ? "是" : "否";
}

export function numberText(value: unknown, suffix?: string): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return "-";
  return number.toLocaleString("zh-Hant") + (suffix ?? "");
}

export function unique<T extends object>(rows: T[], field: string): unknown[] {
  return Array.from(
    new Set(
      rows
        .map((row) => (row as Record<string, unknown>)[field])
        .filter((value) => value != null && value !== ""),
    ),
  ).sort((a, b) => String(a).localeCompare(String(b), "zh-Hant", { numeric: true }));
}
