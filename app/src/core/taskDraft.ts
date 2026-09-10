// 計畫 22(A03):當次任務的草稿,存在 sessionStorage,讓使用者去 /rules 看完法規再回來時,
// 任務還在。
//
// 改前(2026-09-10 基線實測):大甲 249g 121m 送出(30 中風險、帶入的官方限制都在)→ 點頁首
// 「法規」→ 點「風險檢查」回來 → 中區 / 40m / 無結果 / 無官方限制。計畫 20 把四塊搬去各自的
// 頁面之後,「去看法規」變成完整的頁面導覽,首頁的記憶體狀態全部重來。
//
// 為什麼是 sessionStorage 而不是 localStorage:分頁關掉就清掉,不會跨天殘留一份舊地點的官方限制
// (計畫 21 不持久化 officialContext 的理由仍成立)。精確座標只在這裡,不進網址、不進任何分析。
//
// 格式照 map/mapState.ts 的模式:有版本欄位、讀取時整份驗證,認不得或壞掉就丟掉,不拋錯。
import { z } from "zod";
import type { OfficialContext, RiskInput } from "../types.ts";
import type { RiskSuggestion } from "../sections/riskChecker.ts";

export const TASK_DRAFT_KEY = "taichung-drone-task-draft";

/** 表單上看到的值。重量與高度存原字串:使用者可能填了空白或還沒送出的無效值,原樣還給他。 */
export interface TaskDraftForm {
  district: string;
  purpose: string;
  weight: string;
  altitude: string;
  isNight: boolean;
  nearCrowd: boolean;
  nearBuilding: boolean;
  nearRoad: boolean;
  nearAirport: boolean;
  isOrganizationUse: boolean;
}

/**
 * 與計畫 §2.4 的差異(計畫 22 Task 4 施工時決定,理由見計畫的完成紀錄):
 * - 不存 computed / riskStale / locationStale,改存 computedFrom——算出目前結果的那份表單值。
 *   還原時用它**重算舊結果**(不存分數本身,規則換版也拿到依現行規則的分數),再與表單比較,
 *   「條件已變更」「地點已變更」自然就回來了(Task 3 的過期是比較出來的)。
 *   用目前的表單重算會悄悄把舊結果換成新分數——那正是 Task 3 要避免的。
 * - suggestion 連同推測依據一起存,還原後說明文字才說得出「依場域「X」的名稱推測」。
 */
export interface TaskDraftV1 {
  schemaVersion: 1;
  /** ISO;還原時顯示「已恢復本次任務(更新於 HH:MM)」 */
  savedAt: string;
  form: TaskDraftForm;
  /** readRiskInput 的形狀;null = 離開前沒有有效的結果(還沒算,或最後一次送出是無效輸入) */
  computedFrom: RiskInput | null;
  officialContext: OfficialContext | null;
  suggestion: RiskSuggestion | null;
}

const formSchema = z.object({
  district: z.string(),
  purpose: z.string(),
  weight: z.string(),
  altitude: z.string(),
  isNight: z.boolean(),
  nearCrowd: z.boolean(),
  nearBuilding: z.boolean(),
  nearRoad: z.boolean(),
  nearAirport: z.boolean(),
  isOrganizationUse: z.boolean(),
});

/** 與 readRiskInput 回傳的形狀相同(全部欄位都有,數字就是數字) */
const riskInputSchema = z.object({
  district: z.string(),
  purpose: z.string(),
  droneWeight: z.number(),
  altitude: z.number(),
  isNight: z.boolean(),
  nearCrowd: z.boolean(),
  nearBuilding: z.boolean(),
  nearRoad: z.boolean(),
  nearAirport: z.boolean(),
  isOrganizationUse: z.boolean(),
});

const officialContextSchema: z.ZodType<OfficialContext> = z.object({
  precision: z.enum(["selected-zone", "point"]),
  point: z.tuple([z.number(), z.number()]).optional(),
  entries: z
    .array(
      z.object({
        source: z.enum(["zone", "airspace"]),
        label: z.string(),
        restriction: z.string(),
        badgeClass: z.string(),
        // 會進 <a href>:只收 http(s),不讓一份被竄改的草稿帶進 javascript: 之類的網址
        sourceUrl: z.string().regex(/^https?:\/\//),
        sourceLabel: z.string(),
        timing: z.enum(["always", "event", "conditional"]),
      }),
    )
    .min(1),
  capturedAt: z.string(),
  district: z.string(),
});

/** 選項與 sections/riskChecker.ts 的 SUGGESTIBLE_FIELDS 相同(tests/taskDraft.test.ts 斷言兩者一致) */
export const SUGGESTIBLE_FIELD_OPTIONS = ["nightInput", "crowdInput", "buildingInput", "roadInput", "airportInput"] as const;

const suggestionSchema: z.ZodType<RiskSuggestion> = z.object({
  fields: z.array(z.enum(SUGGESTIBLE_FIELD_OPTIONS)),
  basis: z.string(),
});

const taskDraftSchema: z.ZodType<TaskDraftV1> = z.object({
  schemaVersion: z.literal(1),
  savedAt: z.string(),
  form: formSchema,
  computedFrom: riskInputSchema.nullable(),
  officialContext: officialContextSchema.nullable(),
  suggestion: suggestionSchema.nullable(),
});

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** 連 window.sessionStorage 這個存取本身都可能丟例外(部分沙盒與封鎖網站資料的設定) */
function sessionStore(): DraftStorage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** 認不得、壞掉、或 storage 不可用:回 null,呼叫端照常以預設值開始。壞掉的那份順手清掉。 */
export function loadTaskDraft(storage: DraftStorage | null = sessionStore()): TaskDraftV1 | null {
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(TASK_DRAFT_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: ReturnType<typeof taskDraftSchema.safeParse>;
  try {
    parsed = taskDraftSchema.safeParse(JSON.parse(raw));
  } catch {
    clearTaskDraft(storage);
    return null;
  }
  if (!parsed.success) {
    clearTaskDraft(storage);
    return null;
  }
  return parsed.data;
}

export function saveTaskDraft(draft: TaskDraftV1, storage: DraftStorage | null = sessionStore()): void {
  try {
    storage?.setItem(TASK_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // 容量滿或 storage 不可用:這次存不了,任務本身照常進行
  }
}

export function clearTaskDraft(storage: DraftStorage | null = sessionStore()): void {
  try {
    storage?.removeItem(TASK_DRAFT_KEY);
  } catch {
    // 同上
  }
}
