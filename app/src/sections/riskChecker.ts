// 原樣移植自 legacy app.js readRiskInput()/renderRiskResult()。
import { badgeClass, escapeHtml } from "../core/utils.ts";
import type { OfficialContext, OfficialContextEntry, RiskInput, RiskResult } from "../types.ts";
import type { TaskDraftForm } from "../core/taskDraft.ts";
import { CONDITIONAL_TIMING_NOTE, EVENT_TIMING_NOTE } from "../core/restrictionCopy.ts";
import type { OperationReminder } from "../core/operationReminders.ts";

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

/**
 * 計畫 22(A03):地圖「帶入」時不再替使用者勾環境條件,改成列出「建議確認」。
 *
 * 改前 wiring/applyToChecker.ts 把推測結果直接寫進勾選框。場域的推測文字又包含公告原文,
 * 而公告原文幾乎都是「本區禁止遙控無人機飛航活動」——legacy 正規表示式把「活動」當成人群
 * 活動,**514 個場域 100% 會被勾「靠近人群」**(2026-09-10 實測,505 個只因為這四個字)。
 * 就算只用名稱推測也還有「陸軍新社機場禁止活動區」這種誤判,所以推測只能當建議,
 * 由使用者確認現場之後自己勾(02 文件 A03:推薦值不等於已確認事實)。
 */
export type SuggestibleField = "nightInput" | "crowdInput" | "buildingInput" | "roadInput" | "airportInput";

export interface RiskSuggestion {
  fields: SuggestibleField[];
  /** 推測依據,一句話:「依場域「中303 大甲淨水廠」的名稱推測」 */
  basis: string;
}

const FIELD_BY_FLAG: Record<keyof InferredRiskFlags, SuggestibleField> = {
  isNight: "nightInput",
  nearCrowd: "crowdInput",
  nearBuilding: "buildingInput",
  nearRoad: "roadInput",
  nearAirport: "airportInput",
};

/** 推測結果 → 要標「建議確認」的欄位,順序與表單上的勾選框一致。 */
export function suggestionFields(flags: InferredRiskFlags): SuggestibleField[] {
  const order: (keyof InferredRiskFlags)[] = ["isNight", "nearCrowd", "nearBuilding", "nearRoad", "nearAirport"];
  return order.filter((flag) => flags[flag]).map((flag) => FIELD_BY_FLAG[flag]);
}

export const SUGGESTIBLE_FIELDS: readonly SuggestibleField[] = Object.values(FIELD_BY_FLAG);

/**
 * 把建議畫到表單上:勾選框旁的「建議確認」標記,加上表單下方一行說明推測依據。
 * **不改變任何勾選狀態。** 傳 null 就全部清掉。
 */
export function renderRiskSuggestions(suggestion: RiskSuggestion | null): void {
  SUGGESTIBLE_FIELDS.forEach((field) => {
    const label = document.getElementById(field)?.closest("label");
    label?.querySelector(".field-suggestion")?.remove();
    if (label && suggestion?.fields.includes(field)) {
      const mark = document.createElement("span");
      mark.className = "field-suggestion";
      mark.textContent = "建議確認";
      // 放進文字 span 裡面、跟著文字一起換行。放在 label 底下會變成 flex 的第三個子項,
      // 與文字搶同一列寬度——「靠近道路、鐵路、捷運或高架道路」被擠成 5 行(2026-09-10 截圖)。
      (label.querySelector("span:not(.field-suggestion)") ?? label).append(mark);
    }
  });
  const note = document.getElementById("riskSuggestionNote");
  if (!note) return;
  if (suggestion && suggestion.fields.length > 0) {
    note.textContent = `${suggestion.basis},請依現場實際情況自行勾選。標為「建議確認」的項目尚未勾選,不計入分數。`;
    note.hidden = false;
  } else {
    note.textContent = "";
    note.hidden = true;
  }
}

const EMPTY_RESULT_HTML =
  '<p class="muted">尚未產生結果。請輸入任務條件後產生風險檢查。</p>' +
  '<p class="notice">本工具不會輸出「可以飛」或「合法飛」結論，只提供風險提示。</p>';

/**
 * 計畫 21(U02):官方限制區塊。放在分數環**之前**——使用者第一眼該看到的是官方公告
 * 怎麼說,不是教學分數。
 *
 * 文案不得出現「可以飛」「合法」,連否定句也不行(MAINTENANCE 規則 2,守門測試逐字比對),
 * 所以是「不代表官方限制已解除」而不是「不評定是否合法」。
 * 也刻意不寫成永久禁飛:restriction 由呼叫端帶原本的分類文字過來(禁止飛航 / 限高 /
 * 演習期間限制…),不在這裡改寫。
 */
const TIMING_NOTES: Record<OfficialContextEntry["timing"], string> = {
  always: "",
  event: EVENT_TIMING_NOTE,
  conditional: CONDITIONAL_TIMING_NOTE,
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
 * 文案不得出現「可以飛」「合法」,連否定句也不行(MAINTENANCE 規則 2,守門測試逐字比對)。
 * 演習期間與有條件的限制說「待確認」,不改寫成已解除或永久禁止。
 */
export function buildOfficialContextHtml(context: OfficialContext | null | undefined): string {
  if (!context || context.entries.length === 0) return "";
  const notice = '<p class="notice">下方的條件提示分數不代表官方限制已解除。</p>';
  // 計畫 22(A08):地點變更時 applyStaleMarks 讀它,說出這份公告對應的是哪一區
  const districtAttr = context.district ? ` data-district="${escapeHtml(context.district)}"` : "";

  if (context.precision === "point" && context.point) {
    return (
      `<section class="official-context" aria-labelledby="officialContextTitle"${districtAttr}>` +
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
    `<section class="official-context" aria-labelledby="officialContextTitle"${districtAttr}>` +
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

export function buildConditionLevelText(label: string): string {
  const reminderLevel: Record<string, string> = {
    低: "少量提醒",
    中: "部分提醒",
    高: "多項提醒",
    極高: "大量提醒",
  };
  return `輸入條件提示程度:${reminderLevel[label] ?? "未分類"}`;
}

const LOCATION_NOT_CHECKED_HTML =
  '<section class="location-check-status" aria-labelledby="locationCheckStatusTitle">' +
  '<h3 id="locationCheckStatusTitle">位置查核</h3>' +
  '<p class="notice">尚未帶入位置查核結果。</p>' +
  '<a href="#taichung-map">返回地圖查核實際起降點</a>' +
  "</section>";

/** 第二個參數是後加的:不傳 / 傳 null / 傳 undefined 必須保持同一種無官方 context 呈現。 */
function buildOperationRemindersHtml(reminders: OperationReminder[]): string {
  if (reminders.length === 0) return "";
  return (
    '<section class="operation-reminders" aria-labelledby="operationRemindersTitle">' +
    '<h3 id="operationRemindersTitle">操作限制提醒</h3>' +
    '<p class="notice">請先核對下列操作限制與適用例外；此分數僅整理輸入條件</p>' +
    '<ul class="reason-list">' +
    reminders
      .map(
        (item) =>
          `<li><span class="operation-reminders__icon" aria-hidden="true">!</span><strong>${escapeHtml(item.title)}</strong>` +
          `<span>${escapeHtml(item.detail)}</span> ` +
          `<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener">民航局操作規範</a></li>`,
      )
      .join("") +
    "</ul></section>"
  );
}

/** 第三個參數預設空陣列，保留既有呼叫與 legacy 結構相容性。 */
export function buildRiskResult(
  risk: RiskResult | null,
  officialContext?: OfficialContext | null,
  operationReminders: OperationReminder[] = [],
): string {
  const official = buildOfficialContextHtml(officialContext);
  if (!risk) return official + EMPTY_RESULT_HTML;
  const locationStatus = official ? "" : LOCATION_NOT_CHECKED_HTML;
  const reminders = buildOperationRemindersHtml(operationReminders);

  const flags = [
    { label: "官方圖資", value: risk.flags.officialCheck ? "需進一步查詢官方資料" : "仍建議查詢" },
    { label: "註冊提醒", value: risk.flags.registration ? "可能需要註冊" : "未由重量觸發" },
    { label: "操作證提醒", value: risk.flags.license ? "可能需要操作證" : "未由重量觸發" },
    { label: "活動申請", value: risk.flags.application ? "可能需要申請" : "依場域確認" },
  ];

  const matchedItems = risk.matchedZones
    .map(
      (zone) =>
        `<li><strong>${escapeHtml(zone.name)}</strong><br><span class="${badgeClass(zone.riskLevel)}">${escapeHtml(zone.riskLevel)}</span> ${escapeHtml(zone.suggestedAction)}</li>`,
    )
    .join("");
  // 計畫 22(A03):有選定地點時,同區的 demo 場域收進一個說清楚「不描述目前選定場域」的
  // 收合區塊——改前它與官方限制並排,「大甲鎮瀾宮周邊活動區 極高」看起來像在描述大甲淨水廠。
  // 沒有 officialContext 時，這個 matched 區塊維持 legacy 輸出(tests/sections.test.ts 的保真比對)。
  const matched = !risk.matchedZones.length
    ? ""
    : officialContext
      ? '<details class="demo-zones"><summary>同區教學案例(不描述目前選定的場域)</summary>' +
        `<ul class="reason-list">${matchedItems}</ul></details>`
      : "<h3>相關 demo 場域提示</h3><ul class=\"reason-list\">" + matchedItems + "</ul>";
  const conditionLevelClass = "badge";
  const officialFirstNotice = officialContext
    ? '<p class="notice">請先處理上方公告及適用條件</p>'
    : "";
  const contextualAdvice = operationReminders.length
    ? "請先核對上方操作限制與適用例外；此分數僅整理輸入條件。"
    : officialContext
      ? "請先核對上方官方限制與適用條件；此分數僅整理輸入條件。"
      : null;
  let recommendations = contextualAdvice
    ? Array.from(new Set([contextualAdvice, ...risk.recommendations.slice(1)]))
    : risk.recommendations;
  if (risk.level.label === "低") {
    recommendations = [
      "目前填寫條件未觸發主要加分項，仍需完成位置與現場查核。",
      ...(contextualAdvice ? recommendations : recommendations.slice(1)),
    ];
  }

  return (
    official +
    locationStatus +
    reminders +
    "<h3>輸入條件提示分數</h3>" +
    `<div class="score-ring" style="--score-deg:${risk.score * 3.6}deg"><strong>${risk.score}</strong></div>` +
    `<p><span class="${conditionLevelClass}">${escapeHtml(buildConditionLevelText(risk.level.label))}</span></p>` +
    '<p class="muted">此數值是輸入條件的教學指標，不代表位置查核結果。</p>' +
    officialFirstNotice +
    '<h3>謹慎建議</h3><ul class="reason-list">' +
    recommendations.map((item) => `<li>${escapeHtml(item)}</li>`).join("") +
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

// ---- 計畫 22(A08):舊結果失效 ----
//
// 改前:帶入後把重量改成 2500 不送出,畫面照樣是「25 中風險」,沒有任何提示;手動改行政區,
// 帶入的官方限制直接消失(2026-09-10 基線實測)。舊結果被當成目前的結果,地點變了公告卻不見了。
//
// 「過期」是**比較出來的**,不是事件開關:與上一次算分時的表單值不同才算。使用者把重量改掉
// 又改回原值、改到別區又改回帶入時那一區,就不再標——事件開關會留下一個無法消掉的警告。

/** readRiskInput 回傳的欄位;「表單與上一次算分時是否相同」逐一比這些 */
const RISK_INPUT_KEYS = [
  "district",
  "purpose",
  "droneWeight",
  "altitude",
  "isNight",
  "nearCrowd",
  "nearBuilding",
  "nearRoad",
  "nearAirport",
  "isOrganizationUse",
] as const satisfies readonly (keyof RiskInput)[];

/** 有一份結果(snapshot 是算出它的表單值),而目前的表單已經不同 → 那份結果待重新計算 */
export function isRiskInputStale(snapshot: RiskInput | null, current: RiskInput): boolean {
  if (!snapshot) return false;
  return RISK_INPUT_KEYS.some((key) => snapshot[key] !== current[key]);
}

/** 有帶入的官方限制,而表單的行政區已不是帶入時那一區 → 限制對應的是舊地點 */
export function isLocationStale(context: OfficialContext | null, district: string): boolean {
  return context !== null && context.district !== district;
}

export const RISK_STALE_TEXT = "條件已變更,請重新計算。下方仍是上一次的結果。";

export function locationStaleText(district: string): string {
  const where = district ? `先前帶入的地點(${district})` : "先前帶入的地點";
  return `地點已變更,請重新選點查詢。下列公告是${where}的資訊。`;
}

/**
 * 把「過期」標到已經畫好的結果區上:分數環上方一行提示、分數環與等級變灰;
 * 官方限制區塊標題下方一行「地點已變更」,區塊本身保留。
 *
 * **只在狀態真的改變時才動 DOM。** #riskResult 是 aria-live="polite":每打一個字就移除再插入,
 * 報讀軟體會一直重唸;整個結果區重畫,則會把整份結果從頭唸一遍。插入一行,就只唸那一行。
 * 所以提示本身不再加 role="status"——外層已經是 live region,巢狀的 live region 可能被唸兩次。
 */
export function applyStaleMarks(container: HTMLElement, stale: { risk: boolean; location: boolean }): void {
  const ring = container.querySelector(".score-ring");
  const riskNotice = container.querySelector(".result-stale");
  if (stale.risk && ring && !riskNotice) {
    const notice = document.createElement("p");
    notice.className = "notice result-stale";
    notice.textContent = RISK_STALE_TEXT;
    ring.before(notice);
  } else if ((!stale.risk || !ring) && riskNotice) {
    riskNotice.remove();
  }
  // 分數環後面緊接的就是等級徽章那一段(buildRiskResult 的結構)
  const level = ring?.nextElementSibling?.querySelector(".badge") ? ring.nextElementSibling : null;
  [ring, level].forEach((element) => element?.classList.toggle("is-stale", stale.risk));

  const official = container.querySelector<HTMLElement>(".official-context");
  const locationNotice = official?.querySelector(".official-context__stale") ?? null;
  const district = official?.dataset.district ?? "";
  if (stale.location && official && !locationNotice) {
    const notice = document.createElement("p");
    notice.className = "notice official-context__stale";
    notice.textContent = locationStaleText(district);
    official.querySelector("h3")?.after(notice);
  } else if (!stale.location && locationNotice) {
    locationNotice.remove();
  }
  official?.classList.toggle("is-stale", stale.location);
}

// ---- 計畫 22(A03):當次任務跨頁保存(草稿本身在 core/taskDraft.ts)----

const DRAFT_CHECKBOXES = {
  isNight: "nightInput",
  nearCrowd: "crowdInput",
  nearBuilding: "buildingInput",
  nearRoad: "roadInput",
  nearAirport: "airportInput",
  isOrganizationUse: "organizationInput",
} as const satisfies Record<string, string>;

function field<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

/** 表單上看到的值。與 readRiskInput 不同:重量與高度是原字串,不轉成數字(空白就是空白)。 */
export function readRiskFormDraft(): TaskDraftForm {
  return {
    district: field<HTMLSelectElement>("districtInput").value,
    purpose: field<HTMLSelectElement>("purposeInput").value,
    weight: field<HTMLInputElement>("weightInput").value,
    altitude: field<HTMLInputElement>("altitudeInput").value,
    isNight: field<HTMLInputElement>(DRAFT_CHECKBOXES.isNight).checked,
    nearCrowd: field<HTMLInputElement>(DRAFT_CHECKBOXES.nearCrowd).checked,
    nearBuilding: field<HTMLInputElement>(DRAFT_CHECKBOXES.nearBuilding).checked,
    nearRoad: field<HTMLInputElement>(DRAFT_CHECKBOXES.nearRoad).checked,
    nearAirport: field<HTMLInputElement>(DRAFT_CHECKBOXES.nearAirport).checked,
    isOrganizationUse: field<HTMLInputElement>(DRAFT_CHECKBOXES.isOrganizationUse).checked,
  };
}

/**
 * 把草稿的值寫回表單。**不觸發事件**(程式設值),呼叫端寫完之後自己重畫。
 * 行政區或用途已不在選項裡(資料換版):回 false,呼叫端應丟掉整份草稿——
 * select 設不存在的值會變成空白,帶著一個空白行政區還原比從預設值開始更糟。
 */
export function writeRiskFormDraft(form: TaskDraftForm): boolean {
  const district = field<HTMLSelectElement>("districtInput");
  const purpose = field<HTMLSelectElement>("purposeInput");
  const options = (select: HTMLSelectElement) => Array.from(select.options, (option) => option.value);
  if (!options(district).includes(form.district) || !options(purpose).includes(form.purpose)) return false;
  district.value = form.district;
  purpose.value = form.purpose;
  field<HTMLInputElement>("weightInput").value = form.weight;
  field<HTMLInputElement>("altitudeInput").value = form.altitude;
  (Object.keys(DRAFT_CHECKBOXES) as (keyof typeof DRAFT_CHECKBOXES)[]).forEach((key) => {
    field<HTMLInputElement>(DRAFT_CHECKBOXES[key]).checked = form[key];
  });
  return true;
}

export function restoredNoteText(savedAt: string): string {
  return `已恢復本次任務(更新於 ${formatClock(savedAt)})。`;
}

/**
 * 從其他頁面回來、草稿還原之後,結果區最上方一行「已恢復本次任務(更新於 HH:MM)」。
 * 使用者接著改任何一格或重新計算,這一行就拿掉(傳 null)。同 applyStaleMarks:只在要變時才動 DOM。
 */
export function applyRestoredNote(container: HTMLElement, savedAt: string | null): void {
  const existing = container.querySelector(".task-restored");
  if (savedAt && !existing) {
    const note = document.createElement("p");
    note.className = "task-restored";
    note.textContent = restoredNoteText(savedAt);
    container.prepend(note);
  } else if (!savedAt && existing) {
    existing.remove();
  }
}
