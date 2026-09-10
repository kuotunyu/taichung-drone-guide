// 計畫 22(A03):當次任務的 sessionStorage 草稿。
//
// 鎖的是「怎樣都不能讓首頁壞掉」:認不得的版本、壞掉的 JSON、被竄改的內容、storage 本身不可用,
// 一律回 null,首頁照常以預設值開始。還原後表單要與離開前一模一樣(包括還沒送出的無效值)。
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearTaskDraft,
  loadTaskDraft,
  saveTaskDraft,
  SUGGESTIBLE_FIELD_OPTIONS,
  TASK_DRAFT_KEY,
  type TaskDraftV1,
} from "../src/core/taskDraft.ts";
import {
  applyRestoredNote,
  readRiskFormDraft,
  restoredNoteText,
  SUGGESTIBLE_FIELDS,
  writeRiskFormDraft,
} from "../src/sections/riskChecker.ts";

/** 記憶體版的 Storage(只實作草稿用到的三個方法) */
function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

const DRAFT: TaskDraftV1 = {
  schemaVersion: 1,
  savedAt: "2026-09-10T10:52:00.000Z",
  form: {
    district: "大甲區",
    purpose: "休閒空拍",
    weight: "2500",
    altitude: "121",
    isNight: false,
    nearCrowd: true,
    nearBuilding: false,
    nearRoad: false,
    nearAirport: false,
    isOrganizationUse: false,
  },
  computedFrom: {
    district: "大甲區",
    purpose: "休閒空拍",
    droneWeight: 249,
    altitude: 121,
    isNight: false,
    nearCrowd: false,
    nearBuilding: false,
    nearRoad: false,
    nearAirport: false,
    isOrganizationUse: false,
  },
  officialContext: {
    precision: "point",
    point: [120.626902, 24.339611],
    entries: [
      {
        source: "zone",
        label: "中303 大甲淨水廠",
        restriction: "禁止飛航",
        badgeClass: "badge danger",
        sourceUrl: "https://traffic.taichung.gov.tw/example",
        sourceLabel: "臺中市政府公告",
        timing: "always",
      },
    ],
    capturedAt: "2026-09-10T10:50:00.000Z",
    district: "大甲區",
  },
  suggestion: { fields: ["roadInput"], basis: "依場域「高鐵-臺中」的名稱推測" },
};

describe("存取往返", () => {
  it("存進去再讀出來一模一樣", () => {
    const storage = memoryStorage();
    saveTaskDraft(DRAFT, storage);
    expect(loadTaskDraft(storage)).toEqual(DRAFT);
  });

  it("沒有草稿:null", () => {
    expect(loadTaskDraft(memoryStorage())).toBeNull();
  });

  it("沒有結果、沒有官方限制、沒有建議的草稿也收(使用者只改了表單就離開)", () => {
    const storage = memoryStorage();
    const bare = { ...DRAFT, computedFrom: null, officialContext: null, suggestion: null };
    saveTaskDraft(bare, storage);
    expect(loadTaskDraft(storage)).toEqual(bare);
  });

  it("預設用的是 sessionStorage(分頁關掉就清,不跨天殘留)", () => {
    sessionStorage.clear();
    localStorage.clear();
    saveTaskDraft(DRAFT);
    expect(sessionStorage.getItem(TASK_DRAFT_KEY)).not.toBeNull();
    expect(localStorage.getItem(TASK_DRAFT_KEY)).toBeNull();
    expect(loadTaskDraft()).toEqual(DRAFT);
    clearTaskDraft();
    expect(loadTaskDraft()).toBeNull();
  });
});

describe("認不得或壞掉:丟掉,不拋錯", () => {
  const cases: [string, string][] = [
    ["schemaVersion 不認得", JSON.stringify({ ...DRAFT, schemaVersion: 2 })],
    ["沒有 schemaVersion(不知道是什麼格式)", JSON.stringify({ ...DRAFT, schemaVersion: undefined })],
    ["JSON 壞掉", '{"schemaVersion":1,"form":'],
    ["不是物件", '"hello"'],
    ["欄位型別錯", JSON.stringify({ ...DRAFT, form: { ...DRAFT.form, isNight: "yes" } })],
    ["官方限制是空清單", JSON.stringify({ ...DRAFT, officialContext: { ...DRAFT.officialContext, entries: [] } })],
    ["建議裡有不存在的欄位", JSON.stringify({ ...DRAFT, suggestion: { fields: ["passwordInput"], basis: "x" } })],
  ];
  for (const [name, raw] of cases) {
    it(name, () => {
      const storage = memoryStorage();
      storage.setItem(TASK_DRAFT_KEY, raw);
      expect(loadTaskDraft(storage)).toBeNull();
      // 壞掉的那份順手清掉,不會每次載入都再解析一次
      expect(storage.map.has(TASK_DRAFT_KEY)).toBe(false);
    });
  }

  it("官方來源網址不是 http(s):整份不收(會進 <a href>)", () => {
    const storage = memoryStorage();
    const entry = { ...DRAFT.officialContext!.entries[0]!, sourceUrl: "javascript:alert(1)" };
    storage.setItem(
      TASK_DRAFT_KEY,
      JSON.stringify({ ...DRAFT, officialContext: { ...DRAFT.officialContext, entries: [entry] } }),
    );
    expect(loadTaskDraft(storage)).toBeNull();
  });
});

describe("storage 不可用:照常運作", () => {
  const throwing = {
    getItem: () => {
      throw new Error("SecurityError");
    },
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
    removeItem: () => {
      throw new Error("SecurityError");
    },
  };

  it("讀、寫、清都不拋錯", () => {
    expect(loadTaskDraft(throwing)).toBeNull();
    expect(() => saveTaskDraft(DRAFT, throwing)).not.toThrow();
    expect(() => clearTaskDraft(throwing)).not.toThrow();
  });

  it("連 storage 都拿不到(null)", () => {
    expect(loadTaskDraft(null)).toBeNull();
    expect(() => saveTaskDraft(DRAFT, null)).not.toThrow();
  });

  it("寫到一半丟例外之後,讀的時候照樣回 null", () => {
    const storage = { ...memoryStorage(), setItem: throwing.setItem };
    saveTaskDraft(DRAFT, storage);
    expect(loadTaskDraft(storage)).toBeNull();
  });
});

// 規則 19:建議欄位的選項在 schema 裡是另一份抄本
it("草稿接受的建議欄位與表單上可以建議的欄位一致", () => {
  expect([...SUGGESTIBLE_FIELD_OPTIONS].sort()).toEqual([...SUGGESTIBLE_FIELDS].sort());
});

describe("表單讀寫(DOM)", () => {
  beforeEach(() => {
    document.body.innerHTML =
      '<select id="districtInput"><option>中區</option><option>大甲區</option></select>' +
      '<select id="purposeInput"><option>休閒空拍</option><option>商業拍攝</option></select>' +
      '<input id="weightInput" type="number" value="249" /><input id="altitudeInput" type="number" value="40" />' +
      ["nightInput", "crowdInput", "buildingInput", "roadInput", "airportInput", "organizationInput"]
        .map((id) => `<input type="checkbox" id="${id}" />`)
        .join("");
  });

  it("寫進去再讀出來一模一樣——包括空白的重量(還沒送出的無效值原樣還回去)", () => {
    const form = { ...DRAFT.form, weight: "", isOrganizationUse: true };
    expect(writeRiskFormDraft(form)).toBe(true);
    expect(readRiskFormDraft()).toEqual(form);
  });

  it("行政區已不在選項裡(資料換版):回 false,表單一格都不動", () => {
    const before = readRiskFormDraft();
    expect(writeRiskFormDraft({ ...DRAFT.form, district: "不存在區" })).toBe(false);
    expect(writeRiskFormDraft({ ...DRAFT.form, purpose: "不存在的用途" })).toBe(false);
    expect(readRiskFormDraft()).toEqual(before);
  });
});

describe("applyRestoredNote(DOM)", () => {
  let container: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = '<aside id="riskResult"><section class="official-context"></section></aside>';
    container = document.getElementById("riskResult")!;
  });

  it("放在結果區最上方(官方限制之前),說出更新時間", () => {
    applyRestoredNote(container, DRAFT.savedAt);
    const note = container.firstElementChild!;
    expect(note.classList.contains("task-restored")).toBe(true);
    const local = new Date(DRAFT.savedAt);
    const clock = `${String(local.getHours()).padStart(2, "0")}:${String(local.getMinutes()).padStart(2, "0")}`;
    expect(note.textContent).toBe(`已恢復本次任務(更新於 ${clock})。`);
    expect(restoredNoteText(DRAFT.savedAt)).toBe(note.textContent);
  });

  it("重複呼叫不重插(結果區是 aria-live);傳 null 就拿掉", () => {
    applyRestoredNote(container, DRAFT.savedAt);
    const first = container.querySelector(".task-restored");
    applyRestoredNote(container, DRAFT.savedAt);
    expect(container.querySelectorAll(".task-restored")).toHaveLength(1);
    expect(container.querySelector(".task-restored")).toBe(first);
    applyRestoredNote(container, null);
    expect(container.querySelector(".task-restored")).toBeNull();
  });
});
