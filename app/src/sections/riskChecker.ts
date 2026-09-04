// 原樣移植自 legacy app.js readRiskInput()/renderRiskResult()。
import { badgeClass, escapeHtml } from "../core/utils.ts";
import type { RiskInput, RiskResult } from "../types.ts";

export function readRiskInput(): RiskInput {
  return {
    district: (document.getElementById("districtInput") as HTMLSelectElement).value,
    purpose: (document.getElementById("purposeInput") as HTMLSelectElement).value,
    droneWeight: Number((document.getElementById("weightInput") as HTMLInputElement).value) || 0,
    altitude: Number((document.getElementById("altitudeInput") as HTMLInputElement).value) || 0,
    isNight: (document.getElementById("nightInput") as HTMLInputElement).checked,
    nearCrowd: (document.getElementById("crowdInput") as HTMLInputElement).checked,
    nearBuilding: (document.getElementById("buildingInput") as HTMLInputElement).checked,
    nearRoad: (document.getElementById("roadInput") as HTMLInputElement).checked,
    nearAirport: (document.getElementById("airportInput") as HTMLInputElement).checked,
    isOrganizationUse: (document.getElementById("organizationInput") as HTMLInputElement).checked,
  };
}

/**
 * 原樣移植自 legacy app.js getPrimaryDistrict()(取「/」分隔的第一個行政區)。
 * 風險標記(risk-points)的 district 欄位可能是多區字串,如「沙鹿區 / 清水區 / 大雅區 / 神岡區」,
 * 不能直接塞進 districtInput(select 選項只有單一區名)。
 */
export function getPrimaryDistrict(district: string): string {
  return String(district || "").split("/")[0]?.trim() ?? "";
}

export interface InferredRiskFlags {
  nearAirport: boolean;
  nearCrowd: boolean;
  nearRoad: boolean;
  nearBuilding: boolean;
  isNight: boolean;
}

/**
 * 原樣移植自 legacy app.js applyMapPointToRiskForm()(app.js:1581–1585)的正規表示式,
 * 逐條照搬,不調整關鍵字或新增判斷邏輯——這是「點選風險標記→帶入檢查器」預先勾選的既有規則。
 * isNight 只會「開」不會「關」(legacy 用 if 不用指派,對應此處採 || 保留呼叫端既有勾選)。
 */
export function inferRiskFlagsFromText(text: string, previousNight: boolean): InferredRiskFlags {
  return {
    nearAirport: /機場|飛行場|清泉崗|航線/.test(text),
    nearCrowd: /人群|活動|賽事|市集|公園|觀光|宗教|商圈|節慶/.test(text),
    nearRoad: /道路|交通|港|車站|鐵路|高鐵|捷運|交流道/.test(text),
    nearBuilding: /市區|商圈|建築|住宅|港區|校園/.test(text),
    isNight: previousNight || /夜間|燈會|煙火/.test(text),
  };
}

const EMPTY_RESULT_HTML =
  '<p class="muted">尚未產生結果。請輸入任務條件後產生風險檢查。</p>' +
  '<p class="notice">本工具不會輸出「可以飛」或「合法飛」結論，只提供風險提示。</p>';

export function buildRiskResult(risk: RiskResult | null): string {
  if (!risk) return EMPTY_RESULT_HTML;

  const flags = [
    { label: "官方圖資", value: risk.flags.officialCheck ? "需進一步查詢官方資料" : "仍建議查詢" },
    { label: "註冊提醒", value: risk.flags.registration ? "可能需要註冊" : "未由重量觸發" },
    { label: "操作證提醒", value: risk.flags.license ? "可能需要操作證" : "未由重量觸發" },
    { label: "活動申請", value: risk.flags.application ? "可能需要申請" : "依場域確認" },
  ];

  const matched = risk.matchedZones.length
    ? "<h3>相關 demo 場域提示</h3><ul class=\"reason-list\">" +
      risk.matchedZones
        .map(
          (zone) =>
            `<li><strong>${escapeHtml(zone.name)}</strong><br><span class="${badgeClass(zone.riskLevel)}">${escapeHtml(zone.riskLevel)}</span> ${escapeHtml(zone.suggestedAction)}</li>`,
        )
        .join("") +
      "</ul>"
    : "";

  return (
    `<div class="score-ring" style="--score-deg:${risk.score * 3.6}deg"><strong>${risk.score}</strong></div>` +
    `<p><span class="${badgeClass(risk.level.label)}">${risk.level.label}風險</span></p>` +
    '<h3>謹慎建議</h3><ul class="reason-list">' +
    risk.recommendations.map((item) => `<li>${escapeHtml(item)}</li>`).join("") +
    '</ul><h3>風險來源</h3><ul class="reason-list">' +
    risk.reasons
      .map((item) => `<li><strong>+${item.points}</strong> ${escapeHtml(item.reason)}</li>`)
      .join("") +
    '</ul><h3>提醒項目</h3><ul class="reason-list">' +
    flags
      .map((flag) => `<li><strong>${escapeHtml(flag.label)}：</strong>${escapeHtml(flag.value)}</li>`)
      .join("") +
    "</ul>" +
    matched
  );
}
