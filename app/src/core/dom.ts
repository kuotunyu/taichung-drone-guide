// DOM 存取輔助。純資料/字串邏輯留在各 section 的 build* 函式(可測);
// 本檔只做「取得元素」與「觸發瀏覽器 API(下載)」這類無法脫離 DOM 的動作。
import { buildCsv, type CsvColumn } from "./utils.ts";

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`元素不存在:#${id}`);
  return element as T;
}

export function setHtml(id: string, html: string): void {
  byId(id).innerHTML = html;
}

export function setText(id: string, text: string | number): void {
  byId(id).textContent = String(text);
}

export function fillSelect(id: string, options: unknown[], includeAll: boolean): void {
  const select = byId<HTMLSelectElement>(id);
  const optionHtml = (options || [])
    .map((option) => {
      const escaped = escapeSelectValue(option);
      return `<option value="${escaped}">${escaped}</option>`;
    })
    .join("");
  select.innerHTML = (includeAll ? '<option value="">全部</option>' : "") + optionHtml;
}

function escapeSelectValue(value: unknown): string {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function downloadCsv<T extends object>(filename: string, rows: T[], columns?: CsvColumn[]): void {
  const csv = buildCsv(rows, columns);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
