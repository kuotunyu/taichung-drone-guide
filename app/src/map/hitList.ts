// 「這一點適用 N 項範圍」清單的純函式(規格 §5.2)。
// 一次點擊或一次定位查詢的結果都是這個清單:每項一個 <details class="hit">,summary 一行
// (徽章 + 名稱 + 關鍵事實),展開後才是適用範圍、官方原文、連結。預設只展開第一項。
//
// 關鍵事實只用資料裡有的東西:民航局有 penalty 官方原文;市府場域**沒有罰則欄位**,
// 「3 萬至 15 萬」只存在程式註解裡,所以市府這行顯示限高或官方原文第一句,不編金額
// (規格 §2 決策表、MAINTENANCE 規則 3 的精神)。
//
// 免責聲明不在這裡:它在側欄 foot 只出現一次(規格 §3 原則 4)。
import { badgeClass, escapeHtml, numberText } from "../core/utils.ts";
import { CONDITIONAL_TIMING_NOTE, EVENT_TIMING_NOTE } from "../core/restrictionCopy.ts";
import type { CaaAirspaceFeature, OfficialZoneFeature, RiskPointFeature } from "../data/schema.ts";
import { CAA_BADGE_CLASS, RESTRICTION_BADGE_CLASS, RESTRICTION_LABELS } from "./badges.ts";
import type { HitMeta, Severity } from "./clickResolver.ts";

// 換行字元用 fromCharCode 而不用跳脫寫法:這個檔若經 heredoc 寫入,成對反斜線會被吃掉一層
// (MAINTENANCE 規則 15)。
const NEWLINE = String.fromCharCode(10);
const KEY_FACT_MAX = 24;

// 連結一列在 358px 的側欄裡會折成兩行(2026-09-07 實測 46px / 2 行)。文案縮到夠短
// 就能一行——連結指向哪裡,前面的「查看」「前往」不帶資訊。
export const ZONE_SOURCE_LINK_TEXT = "臺中市政府公告";
export const OFFICIAL_MAP_LINK_TEXT = "民航局即時狀態";

/**
 * 場域的顯示名稱:「中303 大甲淨水廠」。計畫 22 抽出來,側欄清單、場域下拉、帶入後的
 * 官方限制與建議說明共用這一份。
 *
 * 8 個不是「中」編號的特殊場域,name 本身就以 id 開頭:7 個完全相同(高鐵-臺中、臺鐵-臺中、
 * 公路局臺61/63/74-臺中、高速公路兩側範圍(中區)5/6),1 個在後面加註
 * (高速公路兩側範圍(中區)1-4(官方檔案未區分個別項次範圍))。原本一律拼成
 * 「高鐵-臺中 高鐵-臺中」,側欄從計畫 18 起、下拉從更早就一直這樣顯示。
 *
 * 「id 後面緊接數字」不算以 id 開頭:假設哪天有 id「中1」、name「中10號公園」,
 * 省掉 id 會讓人以為它是中10。
 */
export function zoneDisplayName(id: string, name: string): string {
  const rest = name.startsWith(id) ? name.slice(id.length) : null;
  return rest !== null && !/^\d/.test(rest) ? name : `${id} ${name}`;
}

/** 506 處 prohibited 裡 504 處的 restrictionText 第一句就是這句;徽章已寫「禁止飛航」,再印是冗餘。 */
const GENERIC_PROHIBITED_SENTENCE = "本區禁止遙控無人機飛航活動";

/** 單選一項時 head 的副標(head 的標題放行政區,回答「哪裡」)。 */
export const HEAD_SUBTITLE_BY_KIND = {
  zone: "市府公告場域",
  airspace: "民航局空域",
  marker: "教學標記",
} as const;

/** 多項命中時 head 的副標。計數不再由清單自己印(那是與 head 重複的第三層)。 */
export function countPhrase(n: number): string {
  return `這一點適用 ${n} 項範圍`;
}

/**
 * 點到的位置在市界內、但沒有命中任何公告範圍時的副標(計畫 25 Task 4,02 文件 W02:
 * 零命中也要「清楚呈現各自狀態」)。改前這種點擊只會顯示行政區摘要與「相關 demo 場域」,
 * 沒有一句話說明「你點的那一點沒有命中」——容易被讀成那些 demo 場域適用於這一點。
 * 句型與 countPhrase 一致;規則 2:只說收錄範圍,不給准駁。
 */
export const POINT_NO_HIT_SUBTITLE = "這一點未落在本工具收錄的公告範圍內";

/** 展開項的「適用範圍」:只有一個行政區而且就是 head 那個時,不必再說一次。 */
function districtsLine(districts: string[], headDistrict?: string): string {
  if (districts.length === 1 && districts[0] === headDistrict) return "";
  if (districts.length > 3) {
    return (
      `<details class="hit__districts-details"><summary>適用行政區（${districts.length} 區）</summary>` +
      `<p class="hit__districts">${escapeHtml(districts.join("、"))}</p></details>`
    );
  }
  return `<p class="hit__districts">適用範圍:${escapeHtml(districts.join("、"))}</p>`;
}

/** 計畫 21:rendered 有、幾何沒有的場域(低 zoom 點到圖示)。放在展開後的 body 最上面。 */
export const ICON_HIT_NOTE_HTML =
  '<p class="hit__note muted">點到的是場域圖示;放大到看得見範圍後點在範圍內,才是精確比對。</p>';

export const SHEET_EMPTY_HTML = '<p class="muted">點地圖任一處查詢,或用工具列搜尋地標、行政區與場域。</p>';
export const HIT_LIST_EMPTY_HTML =
  '<p class="muted">這一點不在本工具收錄的任何公告範圍內(不含臨時管制與演習公告)。</p>';
// 計畫 25 Task 2(02 文件 W02):點在臺中市界外。改前 wiring/mapClick.ts 直接 return,畫面與「還沒查」
// 一模一樣(2026-09-12 正式站實測:抽屜維持 peek、文字維持「點地圖任一處查詢」),使用者無法分辨
// 「超出收錄範圍」與「網站壞了」。規則 2:只描述收錄範圍,不給准駁結論。
export const OUTSIDE_TITLE = "不在臺中市範圍";
export const OUTSIDE_SUBTITLE = "超出本工具收錄範圍";
export const OUTSIDE_HTML =
  '<p class="notice">這一點在臺中市界外。本工具只收錄臺中市公告的禁限飛範圍與民航局空域,' +
  "市界外不進行比對。請改點臺中市內的預計起降位置。</p>";
export const CAA_UNAVAILABLE_NOTICE_HTML =
  '<p class="notice">民航局空域圖層未載入,本次查詢未能比對機場周邊與限航空域。</p>';

export interface HitListItem {
  kind: "zone" | "airspace" | "marker";
  id: string;
  severity: Severity;
  specificity: number;
  badgeClass: string;
  badgeLabel: string;
  name: string;
  keyFact: string;
  bodyHtml: string;
}

export function firstSentence(text: string, max = KEY_FACT_MAX): string {
  const first = (text.split("。")[0] ?? "").trim();
  return first.length > max ? `${first.slice(0, max)}…` : first;
}

export function penaltyLines(penalty: string): string[] {
  return penalty
    .split(NEWLINE)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function zoneKeyFact(properties: OfficialZoneFeature["properties"]): string {
  if (properties.altitudeLimitFt != null) return `限高 ${numberText(properties.altitudeLimitFt)} 呎`;
  const first = firstSentence(properties.restrictionText);
  // 徽章已經寫「禁止飛航」,旁邊再寫一次「本區禁止遙控無人機飛航活動」是同一件事講兩遍,
  // 而且它常常折成兩行。只在第一句真的多說了什麼的時候才印。
  if (properties.restriction === "prohibited" && first === GENERIC_PROHIBITED_SENTENCE) return "";
  return first;
}

export function airspaceKeyFact(properties: CaaAirspaceFeature["properties"]): string {
  if (properties.severity === "prohibited") return "禁止飛航";
  if (properties.severity === "altitude") {
    return airspaceMentions200Feet(properties) ? "高度限制:200 呎以上禁止" : "高度限制";
  }
  return properties.category.trim() || "請查閱官方條件";
}

function airspaceMentions200Feet(properties: CaaAirspaceFeature["properties"]): boolean {
  const officialText = [properties.name, properties.category, properties.description].join(" ");
  return /(^|[^0-9])200\s*呎/.test(officialText);
}

function link(href: string, text: string): string {
  return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(text)}</a>`;
}

function sourceDetails(summary: string, innerHtml: string): string {
  return `<details class="hit__source"><summary>${summary}</summary>${innerHtml}</details>`;
}

function zoneTimingNote(restriction: OfficialZoneFeature["properties"]["restriction"]): string {
  if (restriction === "event-restricted") return EVENT_TIMING_NOTE;
  if (restriction === "conditional") return CONDITIONAL_TIMING_NOTE;
  return "";
}

export function buildZoneHitItem(
  properties: OfficialZoneFeature["properties"],
  meta: HitMeta,
  zoneSourceUrl: string,
  officialMapUrl: string,
  options: { headDistrict?: string; pointQuery?: boolean } = {},
): HitListItem {
  const seqLabel =
    properties.seqs.length > 1
      ? `公告項次 ${properties.seqs.join("、")}(涵蓋多項次)`
      : `公告項次 ${properties.seqs[0]}`;
  // 四個獨立段落(各 23–25px)合成一行:它們都是同一類「這筆資料的來歷」。
  const metaParts = [seqLabel];
  if (properties.geometrySource === "circle" && properties.radiusM) {
    metaParts.push(`圓心加半徑 ${numberText(properties.radiusM)} m`);
  }
  if (properties.changeAction) {
    metaParts.push(
      `本期${properties.changeAction}${properties.sourceVersion ? `:${properties.sourceVersion}` : ""}`,
    );
  }
  if (properties.degenerate) metaParts.push("座標經自動修復,範圍為概略呈現");
  const timingNote = zoneTimingNote(properties.restriction);

  const bodyHtml =
    districtsLine(properties.districts, options.headDistrict) +
    `<p class="hit__meta">${escapeHtml(metaParts.join(" · "))}</p>` +
    (timingNote ? `<p class="hit__note">${escapeHtml(timingNote)}</p>` : "") +
    sourceDetails("官方原文", `<p>${escapeHtml(properties.restrictionText)}</p>`) +
    `<p class="hit__links">${link(zoneSourceUrl, ZONE_SOURCE_LINK_TEXT)} · ${link(officialMapUrl, OFFICIAL_MAP_LINK_TEXT)}</p>` +
    `<button type="button" class="ghost-action" data-view-map-zone="${escapeHtml(properties.id)}" aria-label="在地圖上查看 ${escapeHtml(zoneDisplayName(properties.id, properties.name))}">在地圖上查看</button>` +
    (options.pointQuery
      ? ""
      : `<button type="button" class="ghost-action" data-apply-map-zone="${escapeHtml(properties.id)}">帶入風險檢查器</button>`);

  return {
    kind: "zone",
    id: properties.id,
    severity: meta.severity,
    specificity: meta.specificity,
    badgeClass: RESTRICTION_BADGE_CLASS[properties.restriction],
    badgeLabel: RESTRICTION_LABELS[properties.restriction],
    name: zoneDisplayName(properties.id, properties.name),
    keyFact: zoneKeyFact(properties),
    bodyHtml,
  };
}

export function buildAirspaceHitItem(
  properties: CaaAirspaceFeature["properties"],
  meta: HitMeta,
  officialMapUrl: string,
  options: { headDistrict?: string; pointQuery?: boolean } = {},
): HitListItem {
  const authorities = [`主管機關:${properties.authority}`];
  if (properties.coordAuthority) authorities.push(`會商機關:${properties.coordAuthority}`);
  const lines = penaltyLines(properties.penalty);
  const penaltyHtml = lines.length
    ? sourceDetails("罰則原文", `<ul class="reason-list">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>`)
    : "";
  const altitudeNote = properties.severity === "altitude"
    ? (airspaceMentions200Feet(properties)
      ? '<p class="hit__note">原文高度以呎表示,1 呎 = 0.3048 公尺;200 呎約 60.96 公尺。仍以官方原文及適用條件為準。</p>'
      : "") +
      '<p class="hit__note">公告以地面或水面為基準;山區沿途離地高度不等於相對起飛點高度。請一起確認返航高度與路線。</p>'
    : "";
  const bodyHtml =
    districtsLine(properties.districts, options.headDistrict) +
    `<p class="hit__meta">${escapeHtml([properties.category, ...authorities].join(" · "))}</p>` +
    altitudeNote +
    (properties.description ? sourceDetails("官方原文", `<p>${escapeHtml(properties.description)}</p>`) : "") +
    penaltyHtml +
    (options.pointQuery ? "" : '<p class="hit__note">請在地圖上點選實際起降點,比對該點全部重疊範圍。</p>') +
    `<p class="hit__links">${link(officialMapUrl, OFFICIAL_MAP_LINK_TEXT)}</p>` +
    `<button type="button" class="ghost-action" data-view-map-airspace="${escapeHtml(properties.name)}" aria-label="在地圖上查看 ${escapeHtml(properties.name)}">在地圖上查看</button>`;

  return {
    kind: "airspace",
    id: properties.name,
    severity: meta.severity,
    specificity: meta.specificity,
    badgeClass: CAA_BADGE_CLASS[properties.severity],
    badgeLabel: properties.color,
    name: properties.name,
    keyFact: airspaceKeyFact(properties),
    bodyHtml,
  };
}

export function buildMarkerHitItem(properties: RiskPointFeature["properties"]): HitListItem {
  const bodyHtml =
    `<p class="hit__meta">${escapeHtml(properties.district)} · ${escapeHtml(properties.category)}</p>` +
    `<p>${escapeHtml(properties.reason)}</p>` +
    `<p class="hit__meta">建議:${escapeHtml(properties.action)}</p>` +
    `<button type="button" class="ghost-action" data-view-map-point="${escapeHtml(properties.id)}" aria-label="在地圖上查看 ${escapeHtml(properties.title)}">在地圖上查看</button>` +
    `<button type="button" class="ghost-action" data-apply-map-point="${escapeHtml(properties.id)}">帶入風險檢查器</button>`;
  return {
    kind: "marker",
    id: properties.id,
    severity: 4,
    specificity: 0,
    badgeClass: badgeClass(properties.level),
    badgeLabel: `${properties.level}風險`,
    name: properties.title,
    keyFact: "教學示意,非官方範圍",
    bodyHtml,
  };
}

/** 嚴重度 → 面積小者優先。回新陣列,不動輸入。 */
export function sortHitItems(items: HitListItem[]): HitListItem[] {
  return [...items].sort((a, b) => a.severity - b.severity || a.specificity - b.specificity);
}

export function buildHitListHtml(
  items: HitListItem[],
  options: { caaUnavailable: boolean; emptyHtml?: string; applyPointQuery?: boolean },
): string {
  const notice = options.caaUnavailable ? CAA_UNAVAILABLE_NOTICE_HTML : "";
  if (items.length === 0) return notice + (options.emptyHtml ?? HIT_LIST_EMPTY_HTML);
  const sorted = sortHitItems(items);
  return (
    notice +
    '<ol class="hit-list">' +
    sorted
      .map(
        (item, index) =>
          `<li><details class="hit"${index === 0 ? " open" : ""} data-hit="${escapeHtml(`${item.kind}:${item.id}`)}">` +
          `<summary><span class="${item.badgeClass}">${escapeHtml(item.badgeLabel)}</span>` +
          `<strong class="hit__name">${escapeHtml(item.name)}</strong>` +
          (item.keyFact ? `<span class="hit__fact">${escapeHtml(item.keyFact)}</span>` : "") +
          "</summary>" +
          `<div class="hit__body">${item.bodyHtml}</div></details></li>`,
      )
      .join("") +
    "</ol>" +
    (options.applyPointQuery
      ? '<button type="button" class="ghost-action" data-apply-map-query>將此點位查詢帶入檢查器</button>'
      : "")
  );
}
