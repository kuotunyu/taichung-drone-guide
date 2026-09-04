// 中央狀態容器。取代 legacy app.js 的全域可變 var state({...})——
// 本檔仍是單一可變物件(未過度設計成 Redux 等級),但集中在一處、型別化,
// 並把 localStorage 持久化封裝成明確的 save/load 函式,方便各 section 呼叫而不直接碰 storage。
import { getStorage, setStorage } from "./utils.ts";
import type { DemoZone, RiskResult } from "../types.ts";

export const STORAGE_KEYS = {
  theme: "taichung-drone-theme",
  checklist: "taichung-drone-checklist",
  map: "taichung-drone-map",
} as const;

export type TableKey = "rules" | "zones" | "scenarios";

export interface TableState {
  search: string;
  sortKey: string;
  sortDir: "asc" | "desc";
  page: number;
}

export interface AppState {
  lastRisk: RiskResult | null;
  checkedItems: Set<string>;
  /** 目前套用行政區/類型/風險篩選後的場域清單,供「匯出目前篩選 CSV」使用。 */
  filteredZones: DemoZone[];
  activeTable: TableKey;
  table: Record<TableKey, TableState>;
}

export function createInitialState(): AppState {
  return {
    lastRisk: null,
    checkedItems: new Set(getStorage<string[]>(STORAGE_KEYS.checklist, [])),
    filteredZones: [],
    activeTable: "rules",
    table: {
      rules: { search: "", sortKey: "category", sortDir: "asc", page: 1 },
      zones: { search: "", sortKey: "riskLevel", sortDir: "desc", page: 1 },
      scenarios: { search: "", sortKey: "computedScore", sortDir: "desc", page: 1 },
    },
  };
}

export function saveChecklist(state: AppState): void {
  setStorage(STORAGE_KEYS.checklist, Array.from(state.checkedItems));
}

export function loadTheme(): "light" | "dark" {
  return getStorage<"light" | "dark">(STORAGE_KEYS.theme, "light");
}

export function saveTheme(theme: "light" | "dark"): void {
  setStorage(STORAGE_KEYS.theme, theme);
}
