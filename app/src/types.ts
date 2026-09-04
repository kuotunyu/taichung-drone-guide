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

export interface OfficialSnapshot {
  jurisdiction: string;
  versionLabel: string;
  mapMonth: string;
  announcedAt: string;
  effectiveAt: string;
  lastModifiedAt: string;
  officialZoneCount: number;
  updateCycle: string;
  sourceTitle: string;
  sourceUrl: string;
  officialMapUrl: string;
  note: string;
}

export interface AppMetadata {
  projectTitle: string;
  version: string;
  updatedAt: string;
  disclaimer: string;
  demoDataNotice: string;
  officialSnapshot: OfficialSnapshot;
  sources: SourceRef[];
  riskLevels: string[];
}

export interface OfficialTimelineEntry {
  date: string;
  title: string;
  detail: string;
}

export interface MapRiskLegendEntry {
  level: string;
  label: string;
  color: string;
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
