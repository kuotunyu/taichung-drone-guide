// 中央狀態容器。取代 legacy app.js 的全域可變 var state({...})——
// 本檔仍是單一可變物件(未過度設計成 Redux 等級),但集中在一處、型別化,
// 並把 localStorage 持久化封裝成明確的 save/load 函式,方便各 section 呼叫而不直接碰 storage。
import { getStorage, setStorage } from "./utils.ts";
import type { DemoZone, OfficialContext, RiskInput, RiskResult } from "../types.ts";
import type { RiskSuggestion } from "../sections/riskChecker.ts";
import {
  CHECKLIST_META_KEY,
  clearChecklistSessionMeta,
  loadChecklistSessionMeta,
  saveChecklistSessionMeta,
  touchChecklistSessionMeta,
  type ChecklistSessionMeta,
} from "./checklistSession.ts";

export const STORAGE_KEYS = {
  theme: "taichung-drone-theme",
  checklist: "taichung-drone-checklist",
  checklistMeta: CHECKLIST_META_KEY,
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
  /**
   * 計畫 21(U02):從地圖帶入的官方限制,與 lastRisk 並列而不是塞進它。
   * 不進 localStorage——它綁在「這一次的任務」上,跨天殘留反而危險。計畫 22 Task 4 起
   * 隨當次任務草稿存進 sessionStorage(core/taskDraft.ts),分頁關掉就清。
   */
  officialContext: OfficialContext | null;
  /**
   * 計畫 22(A03):帶入時推測出、但使用者還沒確認的環境條件。**不計入分數**,
   * 只在表單上標「建議確認」;使用者自己勾或取消某一格,那一格就從這裡移除。
   */
  suggestion: RiskSuggestion | null;
  /**
   * 計畫 22(A08):算出 lastRisk 的那一份表單值。目前的表單與它不同,結果就是待重新計算。
   * riskStale / locationStale 是**比較出來的**(見 sections/riskChecker.ts 的 isRiskInputStale、
   * isLocationStale),這兩格只記「目前畫面上標成什麼」,用來判斷要不要重畫 KPI 與洞察。
   */
  lastRiskInput: RiskInput | null;
  riskStale: boolean;
  locationStale: boolean;
  /**
   * 計畫 22(A03):這次載入是從草稿還原的,草稿存於何時(ISO)。結果區最上方據此顯示
   * 「已恢復本次任務(更新於 HH:MM)」;使用者接著改任何一格或重新計算就清成 null。
   */
  restoredDraftAt: string | null;
  checkedItems: Set<string>;
  checklistMeta: ChecklistSessionMeta | null;
  /** 舊 checkedItems 存在但沒有 metadata；改動勾選時仍不可補寫今日時間。 */
  checklistTimeUnknown: boolean;
  /** 目前套用行政區/類型/風險篩選後的場域清單,供「匯出目前篩選 CSV」使用。 */
  filteredZones: DemoZone[];
  activeTable: TableKey;
  table: Record<TableKey, TableState>;
}

export function createInitialState(): AppState {
  const checkedItems = new Set(getStorage<string[]>(STORAGE_KEYS.checklist, []));
  const checklistMeta = loadChecklistSessionMeta();
  return {
    lastRisk: null,
    officialContext: null,
    suggestion: null,
    lastRiskInput: null,
    riskStale: false,
    locationStale: false,
    restoredDraftAt: null,
    checkedItems,
    checklistMeta,
    checklistTimeUnknown: checkedItems.size > 0 && checklistMeta === null,
    filteredZones: [],
    activeTable: "rules",
    table: {
      rules: { search: "", sortKey: "category", sortDir: "asc", page: 1 },
      zones: { search: "", sortKey: "riskLevel", sortDir: "desc", page: 1 },
      scenarios: { search: "", sortKey: "computedScore", sortDir: "desc", page: 1 },
    },
  };
}

export function saveChecklist(state: AppState, now = new Date()): void {
  setStorage(STORAGE_KEYS.checklist, Array.from(state.checkedItems));
  if (state.checklistTimeUnknown) return;
  state.checklistMeta = touchChecklistSessionMeta(state.checklistMeta, now);
  saveChecklistSessionMeta(state.checklistMeta);
}

export function clearChecklist(state: AppState): void {
  state.checkedItems = new Set();
  state.checklistMeta = null;
  state.checklistTimeUnknown = false;
  setStorage(STORAGE_KEYS.checklist, []);
  clearChecklistSessionMeta();
}

export function loadTheme(): "light" | "dark" {
  return getStorage<"light" | "dark">(STORAGE_KEYS.theme, "light");
}

export function saveTheme(theme: "light" | "dark"): void {
  setStorage(STORAGE_KEYS.theme, theme);
}
