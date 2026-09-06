// 地圖側欄:顯示選取行政區摘要 + 相關 demo 場域 + 帶入風險檢查器按鈕,
// 以及風險標記詳情(A6)、官方場域詳情與資料狀態橫幅(A7)。
// 對應 legacy renderMapSnapshot()/renderMapSelected() 的精神,但內容更豐富(legacy 從無官方層)。
import { badgeClass, escapeHtml, numberText } from "../core/utils.ts";
import type { DemoZone } from "../types.ts";
import type {
  CaaAirspaceFeature,
  DistrictGroup,
  OfficialZoneCollection,
  OfficialZoneFeature,
  RiskPointFeature,
} from "../data/schema.ts";
import type { SearchResult } from "./search.ts";
import { VIEW_LABELS } from "./views.ts";

const GROUP_LABELS: Record<DistrictGroup, string> = {
  urban: "都會核心",
  hills: "山城走廊",
  mountain: "和平山區",
  coast: "海線",
};

export function buildNoSelectionPanel(): string {
  return (
    '<p class="muted">尚未選取行政區。點擊地圖上的行政區,或使用上方搜尋定位地標與行政區。</p>' +
    '<p class="notice">地圖僅顯示區域級提示,不代表完整禁限區圖層或官方核准。</p>'
  );
}

export function buildDistrictPanel(districtName: string, group: DistrictGroup, relatedZones: DemoZone[]): string {
  const zoneListHtml = relatedZones.length
    ? '<ul class="reason-list">' +
      relatedZones
        .map(
          (zone) =>
            `<li><strong>${escapeHtml(zone.name)}</strong><br><span class="${badgeClass(zone.riskLevel)}">${escapeHtml(zone.riskLevel)}</span> ${escapeHtml(zone.zoneType)}</li>`,
        )
        .join("") +
      "</ul>"
    : '<p class="muted">本區目前無 demo 場域資料。</p>';

  return (
    `<h3>${escapeHtml(districtName)}</h3>` +
    `<p class="meta-pill">${escapeHtml(GROUP_LABELS[group])}</p>` +
    `<h4>相關 demo 場域(${relatedZones.length} 筆)</h4>` +
    zoneListHtml +
    `<button type="button" class="ghost-action" data-apply-map-district="${escapeHtml(districtName)}">帶入風險檢查器</button>` +
    '<p class="notice">demo 場域為教學示意,非官方完整禁限區清單;實際飛行前請查詢官方系統。</p>'
  );
}

export function buildRiskPointPanel(point: RiskPointFeature["properties"]): string {
  return (
    `<span class="${badgeClass(point.level)}">${escapeHtml(point.level)}風險</span>` +
    `<h3>${escapeHtml(point.title)}</h3>` +
    `<p class="meta-pill">${escapeHtml(point.district)}</p>` +
    `<p class="meta-pill">${escapeHtml(point.category)}</p>` +
    `<p>${escapeHtml(point.reason)}</p>` +
    `<h4>建議</h4><p class="muted">${escapeHtml(point.action)}</p>` +
    `<button type="button" class="ghost-action" data-apply-map-point="${escapeHtml(point.id)}">帶入風險檢查器</button>` +
    '<p class="notice">區域級風險提示,非官方完整禁限區座標;實際飛行前請查詢官方系統。</p>'
  );
}

export function buildLevelFilterButtonsHtml(): string {
  const levels: { key: string; label: string }[] = [
    { key: "all", label: "全部" },
    { key: "極高", label: "極高" },
    { key: "高", label: "高" },
    { key: "中", label: "中" },
  ];
  return (
    "<span>風險</span>" +
    levels
      .map(
        (level) =>
          `<button type="button" data-map-level="${level.key}" aria-pressed="false">` +
          `${escapeHtml(level.label)}</button>`,
      )
      .join("")
  );
}

// ---- 官方場域(A7)----

const RESTRICTION_LABELS: Record<OfficialZoneFeature["properties"]["restriction"], string> = {
  prohibited: "禁止飛航",
  altitude: "限高",
  conditional: "有條件許可",
  "event-restricted": "演習/重大事件期間限制",
  other: "其他",
};

const RESTRICTION_BADGE_CLASS: Record<OfficialZoneFeature["properties"]["restriction"], string> = {
  prohibited: "badge danger",
  altitude: "badge high",
  conditional: "badge medium",
  "event-restricted": "badge medium",
  other: "badge low",
};

const CAA_BADGE_CLASS: Record<CaaAirspaceFeature["properties"]["severity"], string> = {
  prohibited: "badge danger",
  altitude: "badge high",
  other: "badge low",
};

function officialZoneNotice(zoneCountPhrase: string): string {
  return (
    `<p class="notice">本圖層為${escapeHtml(zoneCountPhrase)}之重製,非官方核准圖資;` +
    "機場周邊與限航空域另見「民航局空域」圖層。實際飛行前請務必查詢官方系統。</p>"
  );
}

export function buildOfficialZonePanel(
  properties: OfficialZoneFeature["properties"],
  sourceUrl: string,
  officialMapUrl: string,
  zoneCountPhrase: string,
): string {
  const seqLabel =
    properties.seqs.length > 1
      ? `公告項次 ${properties.seqs.join("、")}(單一官方座標範圍涵蓋多項次,見下方原文)`
      : `公告項次 ${properties.seqs[0]}`;
  const altitudeHtml =
    properties.altitudeLimitFt != null
      ? `<p class="meta-pill">限高 ${numberText(properties.altitudeLimitFt)} 呎</p>`
      : "";
  // 圓形場域的界線是依公告的圓心與半徑推導,不是官方逐點座標——這件事會影響使用者
  // 對邊界精確度的預期,必須說出來。
  const circleHtml =
    properties.geometrySource === "circle" && properties.radiusM
      ? `<p class="meta-pill">官方以圓心加半徑 ${numberText(properties.radiusM)} 公尺公告,界線為依此推導</p>`
      : "";
  const changeHtml = properties.changeAction
    ? `<p class="meta-pill">本期公告${escapeHtml(properties.changeAction)}` +
      `${properties.sourceVersion ? `:${escapeHtml(properties.sourceVersion)}` : ""}</p>`
    : "";
  const degenerateHtml = properties.degenerate
    ? '<p class="notice">此場域官方座標經自動修復處理(退化幾何),範圍為概略呈現,精確界線請以官方地圖為準。</p>'
    : "";

  return (
    `<span class="${RESTRICTION_BADGE_CLASS[properties.restriction]}">${escapeHtml(RESTRICTION_LABELS[properties.restriction])}</span>` +
    `<h3>${escapeHtml(properties.name)}</h3>` +
    `<p class="meta-pill">${escapeHtml(properties.districts.join("、"))}</p>` +
    `<p class="meta-pill">${escapeHtml(seqLabel)}</p>` +
    altitudeHtml +
    circleHtml +
    changeHtml +
    `<h4>時間及其他管理事項(官方原文)</h4><p>${escapeHtml(properties.restrictionText)}</p>` +
    degenerateHtml +
    `<p><a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener">查看臺中市政府官方公告</a></p>` +
    `<p><a href="${escapeHtml(officialMapUrl)}" target="_blank" rel="noopener">前往民航局無人機資訊系統查詢即時狀態</a></p>` +
    `<button type="button" class="ghost-action" data-apply-map-zone="${escapeHtml(properties.id)}">帶入風險檢查器</button>` +
    officialZoneNotice(zoneCountPhrase)
  );
}

// ---- 民航局空域圖層 ----
// 市府公告不含機場周邊與限航空域,這一層補的正是那個缺口。罰則逐字呈現:
// 民航局管轄範圍的罰則是 30 萬至 150 萬,與市府範圍的 3 萬至 15 萬差一個量級,
// 使用者有權在同一個畫面上看到這個差別。

export function buildCaaAirspacePanel(
  properties: CaaAirspaceFeature["properties"],
  sourceUrl: string,
): string {
  const penaltyLines = properties.penalty
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const penaltyHtml = penaltyLines.length
    ? '<h4>罰則(官方原文)</h4><ul class="reason-list">' +
      penaltyLines.map((line) => `<li>${escapeHtml(line)}</li>`).join("") +
      "</ul>"
    : "";
  const coordHtml = properties.coordAuthority
    ? `<p class="meta-pill">會商機關:${escapeHtml(properties.coordAuthority)}</p>`
    : "";
  return (
    `<span class="${CAA_BADGE_CLASS[properties.severity]}">${escapeHtml(properties.color)}</span>` +
    `<h3>${escapeHtml(properties.name)}</h3>` +
    `<p class="meta-pill">${escapeHtml(properties.category)}</p>` +
    `<p class="meta-pill">${escapeHtml(properties.districts.join("、"))}</p>` +
    `<p class="meta-pill">主管機關:${escapeHtml(properties.authority)}</p>` +
    coordHtml +
    (properties.description
      ? `<h4>空域說明(官方原文)</h4><p>${escapeHtml(properties.description)}</p>`
      : "") +
    penaltyHtml +
    `<p><a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener">前往民航局無人機資訊系統查詢即時狀態</a></p>` +
    '<p class="notice">本圖層來自民航局 dronegis 官方圖資,為抓取當下的快照;臨時管制與演習公告不在其中,實際飛行前請查詢官方系統。</p>'
  );
}

// ---- 資料狀態橫幅 ----

export interface DataStatusInputs {
  zones: OfficialZoneCollection["metadata"];
  /** 資料是否可能落後(由 manifest 的更新週期與生效日推導,不寫死日期) */
  staleness: { overdue: boolean; message: string };
  caa: { layerTitle: string; featureCount: number; fetchedAt: string } | null;
}

export function buildDataStatusHtml(inputs: DataStatusInputs): string {
  const { zones, staleness, caa } = inputs;
  const statusLabel = zones.sample ? "樣本資料(非正式)" : "正式官方資料";
  const groupedNote = zones.groupedSeqs.length
    ? `,含 ${zones.groupedSeqs.length} 組聯合場域(項次 ${zones.groupedSeqs.map((g) => g.join("+")).join("、")})`
    : "";
  const changeNote = zones.changeSummary
    ? `;本期新增 ${zones.changeSummary.added}、修正 ${zones.changeSummary.modified}、刪除 ${zones.changeSummary.removed}`
    : "";
  const caaNote = caa
    ? `<span class="data-status-line">另疊加${escapeHtml(caa.layerTitle)} ${numberText(caa.featureCount)} 處` +
      `(資料取得於 ${escapeHtml(caa.fetchedAt.slice(0, 10))})。</span>`
    : '<span class="data-status-line notice">民航局空域圖層未載入,本次查詢僅涵蓋市府公告範圍。</span>';
  const stalenessHtml = staleness.overdue
    ? `<span class="data-status-line notice">${escapeHtml(staleness.message)}</span>`
    : "";
  return (
    `<span class="data-status-line"><strong>${escapeHtml(statusLabel)}</strong> — ${escapeHtml(zones.announcementVersion)}` +
    `(公告 ${escapeHtml(zones.announcedAt)},生效 ${escapeHtml(zones.effectiveAt)})` +
    `,共 ${numberText(zones.zoneCount)} 處 / ${numberText(zones.featureCount)} 個圖徵${groupedNote}${changeNote}。</span>` +
    caaNote +
    stalenessHtml
  );
}

// ---- 官方場域下拉(鍵盤可及的 514 處入口)----
// 接手時 514 處官方場域只能用滑鼠點 canvas,鍵盤使用者一處都選不到(WCAG 2.1.1),
// 而這正是本站主打功能。用原生 <select> + <optgroup>:鍵盤與螢幕報讀行為最可靠,
// 不自製 combobox。分組鍵用 district(單一代表區),不用 districts[]——同一處場域
// 若跨區出現在多個 optgroup 裡,選單長度會膨脹且同一 id 有多個 option。

export const CAA_OPTION_PREFIX = "caa:";

/** 「中249-1」→ 249。排序用:字典序會把 中10 排在 中2 前面。非 中N 開頭的 9 筆
 * (公路局臺61、高鐵、高速公路兩側範圍…)沒有數字序,一律沉到該區最後再以字典序穩定排列。 */
function zoneIdNumber(id: string): number {
  const match = /^中(\d+)/.exec(id);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export function buildZoneSelectOptionsHtml(
  zones: OfficialZoneFeature[],
  airspace: CaaAirspaceFeature[],
): string {
  const byDistrict = new Map<string, OfficialZoneFeature["properties"][]>();
  for (const feature of zones) {
    const list = byDistrict.get(feature.properties.district) ?? [];
    list.push(feature.properties);
    byDistrict.set(feature.properties.district, list);
  }
  const districtGroups = Array.from(byDistrict.entries())
    .sort(([a], [b]) => a.localeCompare(b, "zh-Hant"))
    .map(([district, items]) => {
      const options = items
        .sort((a, b) => zoneIdNumber(a.id) - zoneIdNumber(b.id) || a.id.localeCompare(b.id, "zh-Hant"))
        .map((zone) => `<option value="${escapeHtml(zone.id)}">${escapeHtml(`${zone.id} ${zone.name}`)}</option>`)
        .join("");
      return `<optgroup label="${escapeHtml(district)}">${options}</optgroup>`;
    })
    .join("");
  const airspaceGroup = airspace.length
    ? '<optgroup label="交通部民航局空域">' +
      airspace
        .map(
          (feature) =>
            `<option value="${escapeHtml(CAA_OPTION_PREFIX + feature.properties.name)}">` +
            `${escapeHtml(`${feature.properties.color} ${feature.properties.name}`)}</option>`,
        )
        .join("") +
      "</optgroup>"
    : "";
  return districtGroups + airspaceGroup;
}

// ---- 一次點擊命中多個法律範圍 ----
// 法規適用是聯集不是擇一:同一點落在市府場域與民航局紅區時,兩者的限制都適用,
// 而且罰則差一個量級(3-15 萬 vs 30-150 萬)。主選取顯示在面板本體,其餘命中列在這裡
// 讓使用者切換——不能像接手時那樣被註冊順序吃掉(docs/ROADMAP.md R2-P2-3)。
export interface OtherHit {
  kind: "zone" | "airspace";
  id: string;
  label: string;
}

export function buildOtherHitsHtml(hits: OtherHit[]): string {
  if (hits.length === 0) return "";
  return (
    `<div class="map-other-hits notice" role="group" aria-label="此點命中的其他範圍">` +
    `<p>此點另有 ${hits.length} 項法律範圍同時適用:</p><ul class="reason-list">` +
    hits
      .map(
        (hit) =>
          `<li><button type="button" class="ghost-action" data-map-hit="${escapeHtml(`${hit.kind}:${hit.id}`)}">` +
          `${escapeHtml(hit.label)}</button></li>`,
      )
      .join("") +
    "</ul></div>"
  );
}

// ---- 圖例與圖層開關 ----
// 接手前完全沒有圖例:官方層 506/512 是同一個紅色,而「限高」與「有條件」用的是
// 同一個 hex,使用者無從判讀。現在有市府與民航局兩套分類體系,圖例是必要的。

export interface LegendItem {
  swatchClass: string;
  label: string;
  count: number | null;
}

export interface LegendGroup {
  title: string;
  items: LegendItem[];
}

export function buildLegendHtml(groups: LegendGroup[]): string {
  return groups
    .filter((group) => group.items.length > 0)
    .map(
      (group) =>
        `<div class="map-legend-group"><h3>${escapeHtml(group.title)}</h3><ul>` +
        group.items
          .map(
            (item) =>
              `<li><span class="legend-swatch ${item.swatchClass}" aria-hidden="true"></span>` +
              `${escapeHtml(item.label)}` +
              (item.count === null ? "" : `<span class="legend-count">${numberText(item.count)}</span>`) +
              "</li>",
          )
          .join("") +
        "</ul></div>",
    )
    .join("");
}

export interface LayerToggle {
  key: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
}

export function buildLayerTogglesHtml(toggles: LayerToggle[]): string {
  return toggles
    .map(
      (toggle) =>
        `<label class="map-layer-toggle"><input type="checkbox" data-map-layer="${escapeHtml(toggle.key)}"` +
        `${toggle.checked ? " checked" : ""}${toggle.disabled ? " disabled" : ""}>` +
        `<span>${escapeHtml(toggle.label)}</span>` +
        (toggle.hint ? `<span class="legend-count">${escapeHtml(toggle.hint)}</span>` : "") +
        "</label>",
    )
    .join("");
}

// ---- GPS「我能在這裡飛嗎」(A8)----
// 用語規則(見 docs/ACCEPTANCE.md A8):結果文案一律不直接使用「可以飛」「合法」等准駁動詞,
// 只陳述「座標是否落在官方公告範圍內」的事實,並附上官方查詢連結——與 riskChecker.ts
// EMPTY_RESULT_HTML 的既有慣例一致(唯有在明確聲明「本工具不會輸出 XX 結論」時才會引用該詞彙)。
//
// 2026-09-05 起結果分成兩段,各自標明來源:市府公告範圍的罰則是 3 萬至 15 萬,民航局管轄
// 範圍是 30 萬至 150 萬,把兩者混在一起講會讓使用者低估機場周邊的風險。

function formatCoord(point: [number, number]): string {
  return `${point[1].toFixed(5)}, ${point[0].toFixed(5)}`; // 緯度, 經度(常見顯示順序)
}

const UNCOVERED_NOTICE =
  '<p class="notice">兩份資料都未涵蓋:臨時管制區、演習期間公告、活動性管制、' +
  "土地所有權人另訂之規定,以及各項飛行高度、距離與操作證規定。" +
  "本工具不會輸出「可以飛」或「合法」等結論,僅陳述座標與官方公告範圍的比對事實。</p>";

export function buildGpsPromptHtml(zoneCountPhrase: string, hasCaaLayer: boolean): string {
  const scope = hasCaaLayer
    ? `${zoneCountPhrase},以及民航局公告之機場周邊與限航空域`
    : `${zoneCountPhrase}(民航局空域圖層未載入)`;
  return (
    '<p class="muted">尚未查詢。可使用目前定位,或改用點擊地圖查詢任一位置。</p>' +
    `<p class="notice">本查詢比對${escapeHtml(scope)};結果不會輸出「可以飛」或「合法」等結論,僅供參考。</p>`
  );
}

export function buildGpsErrorHtml(message: string): string {
  return `<p class="notice">${escapeHtml(message)}</p>`;
}

export interface GpsResultInputs {
  point: [number, number];
  zoneMatches: OfficialZoneFeature["properties"][];
  caaMatches: CaaAirspaceFeature["properties"][];
  /** 民航局圖層是否成功載入。未載入時必須說出來,不能讓「沒命中」看起來像「已確認安全」 */
  hasCaaLayer: boolean;
  zoneSourceUrl: string;
  officialMapUrl: string;
  zoneCountPhrase: string;
}

function zoneSectionHtml(inputs: GpsResultInputs): string {
  const { zoneMatches, zoneCountPhrase } = inputs;
  if (zoneMatches.length === 0) {
    return (
      '<section class="gps-source-block"><h4>臺中市政府公告範圍</h4>' +
      `<p>查詢座標<strong>未落在</strong>${escapeHtml(zoneCountPhrase)}範圍內。</p></section>`
    );
  }
  return (
    '<section class="gps-source-block"><h4>臺中市政府公告範圍</h4>' +
    `<p>查詢座標落在 <strong>${zoneMatches.length}</strong> 處公告範圍內:</p>` +
    '<ul class="reason-list">' +
    zoneMatches
      .map(
        (zone) =>
          `<li><span class="${RESTRICTION_BADGE_CLASS[zone.restriction]}">${escapeHtml(RESTRICTION_LABELS[zone.restriction])}</span> ` +
          `<strong>${escapeHtml(zone.name)}</strong><br>${escapeHtml(zone.restrictionText)}</li>`,
      )
      .join("") +
    "</ul></section>"
  );
}

function caaSectionHtml(inputs: GpsResultInputs): string {
  if (!inputs.hasCaaLayer) {
    return (
      '<section class="gps-source-block"><h4>交通部民航局空域</h4>' +
      '<p class="notice">圖層未載入,本次查詢<strong>未能比對</strong>機場周邊與限航空域。' +
      "請務必另行查詢民航局系統。</p></section>"
    );
  }
  if (inputs.caaMatches.length === 0) {
    return (
      '<section class="gps-source-block"><h4>交通部民航局空域</h4>' +
      "<p>查詢座標<strong>未落在</strong>本工具收錄的民航局空域範圍內" +
      "(不含臨時管制與緊急管制區)。</p></section>"
    );
  }
  return (
    '<section class="gps-source-block"><h4>交通部民航局空域</h4>' +
    `<p>查詢座標落在 <strong>${inputs.caaMatches.length}</strong> 處民航局公告空域內:</p>` +
    '<ul class="reason-list">' +
    inputs.caaMatches
      .map((zone) => {
        const penalty = zone.penalty
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .join(" / ");
        const penaltyHtml = penalty ? `<br><span class="legend-count">${escapeHtml(penalty)}</span>` : "";
        return (
          `<li><span class="${CAA_BADGE_CLASS[zone.severity]}">${escapeHtml(zone.color)}</span> ` +
          `<strong>${escapeHtml(zone.name)}</strong><br>${escapeHtml(zone.description || zone.category)}${penaltyHtml}</li>`
        );
      })
      .join("") +
    "</ul></section>"
  );
}

export function buildGpsResultHtml(inputs: GpsResultInputs): string {
  return (
    `<p class="meta-pill">查詢座標:${escapeHtml(formatCoord(inputs.point))}</p>` +
    zoneSectionHtml(inputs) +
    caaSectionHtml(inputs) +
    UNCOVERED_NOTICE +
    `<p><a href="${escapeHtml(inputs.zoneSourceUrl)}" target="_blank" rel="noopener">查看臺中市政府官方公告</a></p>` +
    `<p><a href="${escapeHtml(inputs.officialMapUrl)}" target="_blank" rel="noopener">前往民航局無人機資訊系統查詢即時狀態</a></p>`
  );
}

// ---- 地點搜尋(A10)----

const SEARCH_SOURCE_LABELS: Record<SearchResult["source"], string> = {
  landmark: "地標",
  district: "行政區",
  nominatim: "OpenStreetMap",
};

export function buildSearchConfirmationHtml(result: SearchResult): string {
  return `<p class="notice">已定位到:${escapeHtml(result.name)}(${escapeHtml(SEARCH_SOURCE_LABELS[result.source])})</p>`;
}

export function buildSearchResultsHtml(query: string, results: SearchResult[]): string {
  if (!query.trim()) return "";
  if (results.length === 0) {
    return `<p class="muted">找不到「${escapeHtml(query)}」,可換個關鍵字再試。</p>`;
  }
  return (
    // 不用 listbox/option:<li> 夾在 listbox 與 option 之間會保留 listitem 角色,
    // 破壞必要的父子關係,且沒有 aria-selected / aria-activedescendant。
    // 這其實就是一串按鈕,用原生語意最可靠。
    '<ul class="reason-list" aria-label="搜尋結果">' +
    results
      .map(
        (result, index) =>
          `<li><button type="button" class="ghost-action" data-search-result-index="${index}">` +
          `<span class="meta-pill">${escapeHtml(SEARCH_SOURCE_LABELS[result.source])}</span> ${escapeHtml(result.name)}` +
          "</button></li>",
      )
      .join("") +
    "</ul>"
  );
}

export function buildViewButtonsHtml(): string {
  return (Object.keys(VIEW_LABELS) as (keyof typeof VIEW_LABELS)[])
    .map(
      (key) =>
        `<button type="button" data-map-view="${key}" aria-pressed="false">` +
        `${escapeHtml(VIEW_LABELS[key])}</button>`,
    )
    .join("");
}
