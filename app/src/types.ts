// 共用型別:對應 legacy js/rules.js 與 js/data.js 的實際資料形狀。
// 移植原則:形狀忠實於舊版輸出,不「順便」收緊語意。

export type RiskLevelLabel = "低" | "中" | "高" | "極高";

export interface RiskLevelInfo {
  label: RiskLevelLabel;
  className: "low" | "medium" | "high" | "danger";
  advice: string;
}

export interface RiskReason {
  points: number;
  reason: string;
}

export interface RiskFlags {
  officialCheck: boolean;
  registration: boolean;
  license: boolean;
  application: boolean;
}

/** 風險檢查器輸入。legacy 對缺漏值全部有預設行為,故全部 optional。 */
export interface RiskInput {
  district?: string;
  purpose?: string;
  altitude?: number | string;
  droneWeight?: number | string;
  /** legacy 相容欄位:droneWeight 為 falsy 時退回 weight */
  weight?: number | string;
  isNight?: boolean;
  nearCrowd?: boolean;
  nearBuilding?: boolean;
  nearRoad?: boolean;
  nearAirport?: boolean;
  isOrganizationUse?: boolean;
}

export interface DemoZone {
  id: string;
  name: string;
  district: string;
  zoneType: string;
  riskLevel: string;
  reason: string;
  suggestedAction: string;
  needOfficialCheck: boolean;
}

export interface RiskResult {
  score: number;
  reasons: RiskReason[];
  flags: RiskFlags;
  recommendations: string[];
  level: RiskLevelInfo;
  matchedZones: DemoZone[];
}

export interface DroneType {
  id: string;
  name: string;
  minWeight: number;
  maxWeight: number | null;
  registrationHint: string;
  licenseHint: string;
  riskNote: string;
}

export interface FlightScenario {
  id: string;
  title: string;
  district: string;
  purpose: string;
  altitude: number;
  droneWeight: number;
  isNight: boolean;
  nearCrowd: boolean;
  nearBuilding: boolean;
  nearRoad: boolean;
  nearAirport: boolean;
  /**
   * legacy data.js 的預存展示分數。舊站 UI 未使用且其中 10 筆與引擎實算不符,
   * 新內容模組(data/content.ts)已移除此欄位;僅 legacy fixture 仍帶有。
   * 風險分數一律以 core/rules.ts 即時計算為準。
   */
  riskScore?: number;
  suggestion: string;
}

// ---- 內容資料型別(data/content.ts,自 legacy data.js 機械抽取)----

export interface SourceRef {
  name: string;
  url: string;
  note: string;
}

/**
 * 與特定公告期別無關的靜態說明。版次、發布/生效日、處數、公告連結一律改由
 * public/data/zones-manifest.json 於執行期提供(見 data/manifest.ts),
 * 不再寫死在內容資料裡——那正是換期(515 → 517)會讓畫面數字互相打架的原因。
 */
export interface OfficialSnapshot {
  jurisdiction: string;
  officialMapUrl: string;
  note: string;
}

export interface AppMetadata {
  projectTitle: string;
  version: string;
  disclaimer: string;
  demoDataNotice: string;
  officialSnapshot: OfficialSnapshot;
  sources: SourceRef[];
  riskLevels: string[];
}

export interface DroneRule {
  id: string;
  title: string;
  category: string;
  summary: string;
  detail: string;
  riskLevel: string;
  sourceName: string;
  sourceNote: string;
}

export interface ChecklistItem {
  id: string;
  category: string;
  item: string;
  required: boolean;
  riskIfMissing: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

/**
 * 計畫 21(U02):使用者從地圖「帶入風險檢查器」時一起帶過來的官方限制。
 *
 * 為什麼要有這個:帶入之前側欄明明標著「禁止飛航」,帶入之後結果區只剩教學分數——
 * 取消一個 checkbox 就變成 0 分「低風險」(2026-09-09 實測 中157 高美重要濕地:
 * 25 分中風險 → 取消「靠近人群」→ 0 分低風險,而官方禁止資訊完全消失)。
 *
 * 官方公告與教學分數是性質不同的兩種資訊,不能讓後者蓋掉前者。所以官方限制**並列**
 * 保存在這裡,不經過 calculateRisk——那支是 legacy 逐位元保真的函式,不能動,
 * 而且把官方限制塞進分數也是錯的:分數再高也不等於公告,分數是 0 也不代表沒有公告。
 */
/**
 * 計畫 22(A01):官方限制裡的一項。點座標查詢可能同時命中市府場域與民航局空域,
 * 所以 OfficialContext 帶的是「一串」,不是單一場域。
 */
export interface OfficialContextEntry {
  source: "zone" | "airspace";
  /** 市府場域是「中303 大甲淨水廠」(id + 空格 + name,與側欄 .hit__name 同一份組法);民航局是空域名稱 */
  label: string;
  /** 徽章文字:市府是「禁止飛航」「演習期間限制」…;民航局是「紅區」「黃區」 */
  restriction: string;
  /** 徽章 class。由地圖端(map/badges.ts)決定並帶過來,避免 sections/ 反向依賴 map/ */
  badgeClass: string;
  sourceUrl: string;
  /** 連結文字(「臺中市政府公告」/「民航局即時狀態」),同樣由地圖端決定 */
  sourceLabel: string;
  /**
   * 這一項的限制是否隨時生效。event = 演習或重大事件期間才適用;conditional = 有適用條件。
   * 本站無法得知目前是否在期間內、條件是否成立,所以這兩種都要說「待確認」,
   * 不能寫成已解除,也不能寫成永久禁止(02 文件 A01、T03)。
   */
  timing: "always" | "event" | "conditional";
}

/**
 * 計畫 21(U02):使用者從地圖「帶入風險檢查器」時一起帶過來的官方限制。
 *
 * 為什麼要有這個:帶入之前側欄明明標著「禁止飛航」,帶入之後結果區只剩教學分數——
 * 取消一個 checkbox 就變成 0 分「低風險」(2026-09-09 實測 中157 高美重要濕地)。
 * 官方公告與教學分數是性質不同的兩種資訊,官方限制**並列**保存在這裡,不經過 calculateRisk。
 *
 * 計畫 22(A01)再分成兩種精確度:
 * - "point":使用者在地圖上點了(或 GPS 定位了)一個座標,entries 是**該座標的全部幾何命中**。
 *   2026-09-10 實測中303 範圍內的點命中 2 項(還有民航局 200 呎黃區)。
 * - "selected-zone":使用者從選單或清單選了一個場域,entries 只有那一項,**不是**對實際起降點
 *   的比對——文案必須說清楚,並給出「去點實際起降點」的下一步。
 */
export interface OfficialContext {
  precision: "selected-zone" | "point";
  /** precision === "point" 才有:[lon, lat] */
  point?: [number, number];
  /** 至少一項;selected-zone 就是那一項,point 依側欄清單的排序(嚴重度 → 面積小者優先) */
  entries: OfficialContextEntry[];
  /** 擷取時間(ISO)。查詢時間不是飛行許可有效期,任務草稿(計畫 22 Task 4)要用它判斷新舊。 */
  capturedAt: string;
  /**
   * 計畫 22(A08):帶入當下填進表單的行政區(= 場域的 district)。使用者之後把表單改到別區,
   * 這份官方限制對應的就是舊地點——區塊保留,但標「地點已變更,請重新選點查詢」;改回這一區就不再標。
   */
  district: string;
}
