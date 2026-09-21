// core/store.ts 測試:jsdom 提供真實 localStorage(vite.config 選 jsdom 環境的主因),
// 驗證狀態初始化與持久化契約。STORAGE_KEYS 的字面值被使用者既存資料依賴——
// key 一旦漂移,使用者已存的勾選/主題會靜默遺失,故整組釘死。
import { beforeEach, describe, expect, it } from "vitest";
import { clearChecklist, createInitialState, loadTheme, saveChecklist, saveTheme, STORAGE_KEYS } from "../src/core/store.ts";

beforeEach(() => {
  localStorage.clear();
});

describe("STORAGE_KEYS 契約", () => {
  it("既有 key 保持不變並新增 checklist metadata key", () => {
    expect(STORAGE_KEYS).toEqual({
      theme: "taichung-drone-theme",
      checklist: "taichung-drone-checklist",
      checklistMeta: "taichung-drone-checklist-meta",
      map: "taichung-drone-map",
    });
  });
});

describe("createInitialState", () => {
  it("全新環境:空勾選、無風險結果、預設 rules 分頁", () => {
    const state = createInitialState();
    expect(state.checkedItems.size).toBe(0);
    expect(state.lastRisk).toBeNull();
    expect(state.filteredZones).toEqual([]);
    expect(state.activeTable).toBe("rules");
  });

  it("三個資料表各自的預設排序契約", () => {
    const state = createInitialState();
    expect(state.table.rules).toEqual({ search: "", sortKey: "category", sortDir: "asc", page: 1 });
    expect(state.table.zones).toEqual({ search: "", sortKey: "riskLevel", sortDir: "desc", page: 1 });
    expect(state.table.scenarios).toEqual({ search: "", sortKey: "computedScore", sortDir: "desc", page: 1 });
  });

  it("從 localStorage 還原既有勾選", () => {
    localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(["check-001", "check-002"]));
    expect(createInitialState().checkedItems).toEqual(new Set(["check-001", "check-002"]));
    expect(createInitialState().checklistMeta).toBeNull();
    expect(createInitialState().checklistTimeUnknown).toBe(true);
  });

  it("舊勾選沒有 metadata 時,改動後仍保持時間未知", () => {
    localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(["check-001", "check-002"]));
    const state = createInitialState();
    state.checkedItems.delete("check-002");
    saveChecklist(state, new Date("2026-09-21T02:03:04.000Z"));
    expect(state.checklistMeta).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.checklistMeta)).toBeNull();
    const reloaded = createInitialState();
    expect(reloaded.checkedItems).toEqual(new Set(["check-001"]));
    expect(reloaded.checklistTimeUnknown).toBe(true);
  });

  it("舊勾選清到零仍保留 unknown provenance,稍後重勾不建立時間", () => {
    localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(["check-001"]));
    const state = createInitialState();
    state.checkedItems.clear();
    saveChecklist(state, new Date("2026-09-21T02:03:04.000Z"));
    expect(state.checklistTimeUnknown).toBe(true);
    expect(state.checklistMeta).toBeNull();

    state.checkedItems.add("check-002");
    saveChecklist(state, new Date("2026-09-21T03:04:05.000Z"));
    expect(state.checklistMeta).toBeNull();
    expect(createInitialState().checklistTimeUnknown).toBe(true);
  });

  it("勾選資料損毀(非合法 JSON)時落回空集合,不拋錯", () => {
    localStorage.setItem(STORAGE_KEYS.checklist, "{oops");
    expect(() => createInitialState()).not.toThrow();
    expect(createInitialState().checkedItems.size).toBe(0);
  });
});

describe("saveChecklist / 主題持久化", () => {
  it("勾選集合以 JSON 陣列存放並可完整往返", () => {
    const state = createInitialState();
    state.checkedItems.add("check-003");
    saveChecklist(state);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.checklist)!)).toEqual(["check-003"]);
    expect(createInitialState().checkedItems).toEqual(new Set(["check-003"]));
  });

  it("儲存勾選時同步保存真實 session metadata", () => {
    const state = createInitialState();
    state.checkedItems.add("check-003");
    const now = new Date("2026-09-21T02:03:04.000Z");
    saveChecklist(state, now);
    expect(state.checklistMeta).toEqual({
      schemaVersion: 1,
      startedAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    expect(createInitialState().checklistMeta).toEqual(state.checklistMeta);
  });

  it("開始新檢查會清除勾選與 metadata", () => {
    const state = createInitialState();
    state.checkedItems.add("check-003");
    saveChecklist(state, new Date("2026-09-21T02:03:04.000Z"));
    clearChecklist(state);
    expect(state.checkedItems.size).toBe(0);
    expect(state.checklistMeta).toBeNull();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.checklist)!)).toEqual([]);
    expect(localStorage.getItem(STORAGE_KEYS.checklistMeta)).toBeNull();
    expect(state.checklistTimeUnknown).toBe(false);
    state.checkedItems.add("check-004");
    saveChecklist(state, new Date("2026-09-22T02:03:04.000Z"));
    expect(state.checklistMeta?.startedAt).toBe("2026-09-22T02:03:04.000Z");
  });

  it("主題預設 light", () => {
    expect(loadTheme()).toBe("light");
  });

  it("saveTheme 後 loadTheme 讀回;raw 值是 JSON 編碼字串(getStorage/setStorage 慣例)", () => {
    saveTheme("dark");
    expect(loadTheme()).toBe("dark");
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('"dark"');
  });
});
