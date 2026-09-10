// 原樣移植自 legacy app.js renderKpis()。拆成純函式(可測)+ 薄 DOM wrapper。
import { escapeHtml } from "../core/utils.ts";
import type { OfficialContext, RiskResult } from "../types.ts";
import type { ScenarioRow } from "./scenarios.ts";

/**
 * 計畫 21(U03):還沒算過風險時,「使用者目前風險分數」顯示這個字串而不是 0。
 * legacy 顯示 0,而 0 在同一張卡上與「真的算出 0 分」長得一模一樣——把「未知」
 * 呈現成「最安全」。這是評估 U03 指出的問題的一部分,不是版面偏好。
 */
export const NOT_EVALUATED = "尚未評估";

/**
 * 計畫 22(A08):有結果,但表單已經改過、還沒重新計算。那個分數不是「目前」的分數——
 * 卡片標題寫的是「使用者目前風險分數」,繼續印舊分數就是把舊結果當成目前的結果。
 */
export const RISK_STALE = "待重新計算";

/** 計畫 22(A08):帶入過官方限制,但表單已改到別的行政區。 */
export const OFFICIAL_LOCATION_STALE = "待重新查詢";

export interface KpiCard {
  label: string;
  /** 大多數是數字;只有「使用者目前風險分數」在未評估時是 NOT_EVALUATED。 */
  value: number | string;
}

export interface KpiInputs {
  rulesCount: number;
  officialZoneCount: number;
  /** 例如「2026.07 官方禁限區」。由 zones-manifest 的生效日推導,不寫死在標籤裡。 */
  officialZoneLabel: string;
  checklistCount: number;
  scenarios: ScenarioRow[];
  lastRisk: RiskResult | null;
  /** 計畫 22(A08):不傳時與 legacy 相同 */
  riskStale?: boolean;
}

export function computeKpiCards(inputs: KpiInputs): KpiCard[] {
  const highScenarios = inputs.scenarios.filter((s) => s.computedScore >= 50);
  const officialScenarios = inputs.scenarios.filter((s) => s.officialCheck);
  const riskScore: number | string = !inputs.lastRisk
    ? NOT_EVALUATED
    : inputs.riskStale
      ? RISK_STALE
      : inputs.lastRisk.score;
  return [
    { label: "法規提醒數", value: inputs.rulesCount },
    { label: inputs.officialZoneLabel, value: inputs.officialZoneCount },
    { label: "飛行前檢查項目數", value: inputs.checklistCount },
    { label: "高風險情境數", value: highScenarios.length },
    { label: "需要官方查詢的情境數", value: officialScenarios.length },
    { label: "使用者目前風險分數", value: riskScore },
  ];
}

/** ids:依卡片索引掛 id(例:{ 1: "zoneCount" }),給部署驗證與 E2E 讀數字用;
 *  不給就與 legacy 逐字相同(sections.test.ts 的保真比對靠這個)。 */
export function buildKpiCards(cards: KpiCard[], ids: Record<number, string> = {}): string {
  return cards
    .map((card, index) => {
      const id = ids[index] ? ` id="${escapeHtml(ids[index])}"` : "";
      return `<article class="card kpi-card"><span>${escapeHtml(card.label)}</span><strong${id}>${escapeHtml(card.value)}</strong></article>`;
    })
    .join("");
}

/** 原本在地圖標題塊的兩個數字(規格 §4.1):地圖改成舞台之後那塊沒了,併進 KPI 區,id 不變。 */
export function buildExtraKpiCards(extra: { sourceCount: number; officialState: string }): string {
  return (
    `<article class="card kpi-card"><span>資料來源</span><strong id="sourceCount">${escapeHtml(extra.sourceCount)}</strong></article>` +
    `<article class="card kpi-card"><span>官方查詢</span><strong id="heroOfficialState">${escapeHtml(extra.officialState)}</strong></article>`
  );
}

export function heroRiskScore(lastRisk: RiskResult | null): number | string {
  return lastRisk ? lastRisk.score : NOT_EVALUATED;
}

/**
 * 「官方查詢」KPI。第二個參數是計畫 21(U02)後加的:帶入過官方場域之後,這一格
 * 不該還停在「待查詢」——那會讓人以為官方資料還沒看過。不傳時輸出與 legacy 相同。
 * 第三個參數是計畫 22(A08):表單已改到別區,帶入的限制對應的是舊地點。
 */
export function heroOfficialState(
  lastRisk: RiskResult | null,
  officialContext?: OfficialContext | null,
  locationStale = false,
): string {
  if (officialContext && officialContext.entries.length > 0) {
    if (locationStale) return OFFICIAL_LOCATION_STALE;
    return officialContext.precision === "point"
      ? `查詢點命中 ${officialContext.entries.length} 項`
      : `已選場域:${officialContext.entries[0]!.restriction}`;
  }
  return lastRisk && lastRisk.flags.officialCheck ? "建議查詢" : "待查詢";
}
