// 原樣移植自 legacy app.js readRiskInput()/renderRiskResult()。
import { badgeClass, escapeHtml } from "../core/utils.ts";
import type { OfficialContext, OfficialContextEntry, RiskInput, RiskResult } from "../types.ts";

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

/**
 * 計畫 21(U03):重量與高度的表單驗證。
 *
 * 改前 readRiskInput() 用 `Number(value) || 0` 讀值,`core/rules.ts` 也是同一招——兩欄清空
 * 提交會得到 0 分「低風險」(2026-09-09 實測),等於把「未知」呈現成「最安全」。
 *
 * 為什麼驗證放在這裡而不是修 calculateRisk:calculateRisk 與 readRiskInput 都是 legacy
 * 逐位元保真的函式(tests/rules.test.ts 對照 legacy-rules.fixture.json、
 * tests/sections.test.ts 對照 legacy-sections.fixture.json),不能動。正確的作法是
 * 在呼叫它們**之前**就把無效輸入擋下來。
 */
export interface RiskFieldError {
  field: "weightInput" | "altitudeInput";
  message: string;
}

export type RiskFormValidation =
  | { ok: true; weight: number; altitude: number }
  | { ok: false; errors: RiskFieldError[] };

/**
 * 合理性上限,不是法定門檻。25 公斤是民航局對「遙控無人機」的定義上限,拿來抓
 * 「單位打成公斤」這類輸入錯誤。**不要**改成 250 / 2000 g——那兩個是 core/rules.ts
 * 的計分門檻,把計分門檻當成表單上限會讓超限任務根本填不進來(評估 U03 明確提醒過)。
 */
export const MAX_WEIGHT_G = 25_000;
/** 同理:5,000 公尺是「這一定是打錯單位」的界線,不是法定高度上限(那是 400 呎 / 120 m)。
 *  使用者本來就可能在規劃需要申請的超限任務,表單不該替他決定。 */
export const MAX_ALTITUDE_M = 5_000;

export function validateRiskFormValues(raw: { weight: string; altitude: string }): RiskFormValidation {
  const errors: RiskFieldError[] = [];
  const weight = Number(raw.weight);
  const altitude = Number(raw.altitude);

  // 空白會被 Number("") 算成 0,和真的填 0 一樣沒有意義,共用同一句訊息。
  // 負數也走這條:加了 novalidate 之後瀏覽器不再擋 min,改由這裡擋並給出可讀的訊息。
  if (raw.weight.trim() === "" || !Number.isFinite(weight) || weight <= 0) {
    errors.push({ field: "weightInput", message: "請輸入無人機重量(公克),必須大於 0" });
  } else if (weight > MAX_WEIGHT_G) {
    errors.push({ field: "weightInput", message: "超過遙控無人機定義的 25 公斤,請確認單位是公克" });
  }

  if (raw.altitude.trim() === "" || !Number.isFinite(altitude) || altitude <= 0) {
    errors.push({ field: "altitudeInput", message: "請輸入預計飛行高度(公尺),必須大於 0" });
  } else if (altitude > MAX_ALTITUDE_M) {
    errors.push({ field: "altitudeInput", message: "超過 5,000 公尺,請確認單位是公尺" });
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, weight, altitude };
}

/** 輸入無效時的結果區。刻意不沿用「尚未產生結果」——那會讓人以為只是還沒按下按鈕;
 *  也絕不留著上一次的分數,那正是 U03 的問題。 */
export const RISK_INVALID_RESULT_HTML =
  '<p class="notice">請先修正上面標示的欄位,再產生風險檢查結果。</p>' +
  '<p class="muted">沒有填寫的條件不會被當成 0 分。</p>';

const EMPTY_RESULT_HTML =
  '<p class="muted">尚未產生結果。請輸入任務條件後產生風險檢查。</p>' +
  '<p class="notice">本工具不會輸出「可以飛」或「合法飛」結論，只提供風險提示。</p>';

/**
 * 計畫 21(U02):官方限制區塊。放在分數環**之前**——使用者第一眼該看到的是官方公告
 * 怎麼說,不是教學分數。
 *
 * 文案不得出現「可以飛」「合法」,連否定句也不行(ROADMAP 規則 2,守門測試逐字比對),
 * 所以是「不代表官方限制已解除」而不是「不評定是否合法」。
 * 也刻意不寫成永久禁飛:restriction 由呼叫端帶原本的分類文字過來(禁止飛航 / 限高 /
 * 演習期間限制…),不在這裡改寫。
 */
const TIMING_NOTES: Record<OfficialContextEntry["timing"], string> = {
  always: "",
  event: "時段狀態待確認:演習或重大事件期間才適用,本站無法得知目前是否在期間內。",
  conditional: "有條件限制,請確認公告適用條件。",
};

function entryHtml(entry: OfficialContextEntry): string {
  const note = TIMING_NOTES[entry.timing];
  return (
    `<strong>${escapeHtml(entry.label)}</strong> ` +
    `<span class="${escapeHtml(entry.badgeClass)}">${escapeHtml(entry.restriction)}</span> ` +
    `<a href="${escapeHtml(entry.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(entry.sourceLabel)}</a>` +
    (note ? `<span class="official-context__timing">${escapeHtml(note)}</span>` : "")
  );
}

/** 「24.33961, 120.62690」——與 GPS 結果的「查詢座標」同一種寫法(緯度在前) */
function formatPoint(point: [number, number]): string {
  return `${point[1].toFixed(5)}, ${point[0].toFixed(5)}`;
}

function formatClock(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/**
 * 計畫 21(U02):官方限制區塊。放在分數環**之前**——使用者第一眼該看到的是官方公告
 * 怎麼說,不是教學分數。
 *
 * 計畫 22(A01)分成兩種說法:
 * - point:「此查詢點命中 N 項公告」,帶座標與查詢時間,列出**全部**命中(市府與民航局各自標示來源)。
 * - selected-zone:「官方限制(已選場域資訊)」,明說不是實際起降座標的比對,並給出下一步。
 *
 * 文案不得出現「可以飛」「合法」,連否定句也不行(ROADMAP 規則 2,守門測試逐字比對)。
 * 演習期間與有條件的限制說「待確認」,不改寫成已解除或永久禁止。
 */
export function buildOfficialContextHtml(context: OfficialContext | null | undefined): string {
  if (!context || context.entries.length === 0) return "";
  const notice = '<p class="notice">下方的條件提示分數不代表官方限制已解除。</p>';

  if (context.precision === "point" && context.point) {
    return (
      '<section class="official-context" aria-labelledby="officialContextTitle">' +
      `<h3 id="officialContextTitle">此查詢點命中 ${context.entries.length} 項公告</h3>` +
      `<p class="official-context__where">查詢座標 ${escapeHtml(formatPoint(context.point))}` +
      `(查詢時間 ${escapeHtml(formatClock(context.capturedAt))})</p>` +
      '<ul class="official-context__list">' +
      context.entries.map((entry) => `<li>${entryHtml(entry)}</li>`).join("") +
      "</ul>" +
      "<p>請先確認最新公告與適用程序;臨時管制與現場管理規定不在本站比對範圍內。</p>" +
      notice +
      "</section>"
    );
  }

  const [entry] = context.entries;
  return (
    '<section class="official-context" aria-labelledby="officialContextTitle">' +
    '<h3 id="officialContextTitle">官方限制(已選場域資訊)</h3>' +
    `<p class="official-context__zone">${entryHtml(entry!)}</p>` +
    "<p>這是所選場域的公告資訊,不是實際起降座標的比對;請先確認最新公告與適用程序。</p>" +
    '<p class="official-context__next">在地圖上點選實際起降點,可比對該點所有重疊的範圍(含民航局空域)。</p>' +
    notice +
    "</section>"
  );
}

/** 輸入無效時:官方限制照樣要在(它與輸入對不對無關),下面接「請先修正欄位」。 */
export function buildInvalidRiskResult(context?: OfficialContext | null): string {
  return buildOfficialContextHtml(context) + RISK_INVALID_RESULT_HTML;
}

/** 第二個參數是後加的:不傳時輸出與 legacy 逐位元相同(sections.test.ts 的保真比對靠這點)。 */
export function buildRiskResult(risk: RiskResult | null, officialContext?: OfficialContext | null): string {
  const official = buildOfficialContextHtml(officialContext);
  if (!risk) return official + EMPTY_RESULT_HTML;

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
    official +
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
