// 地圖側欄:顯示選取行政區摘要 + 相關 demo 場域 + 帶入風險檢查器按鈕,
// 以及風險標記詳情(A6)、官方場域詳情與資料狀態橫幅(A7)。
// 對應 legacy renderMapSnapshot()/renderMapSelected() 的精神,但內容更豐富(legacy 從無官方層)。
import { badgeClass, escapeHtml, numberText } from "../core/utils.ts";
import type { DemoZone } from "../types.ts";
import type { DistrictGroup, OfficialZoneCollection, OfficialZoneFeature, RiskPointFeature } from "../data/schema.ts";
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
      .map((level) => `<button type="button" data-map-level="${level.key}">${escapeHtml(level.label)}</button>`)
      .join("")
  );
}

// ---- 官方場域(A7)----

const RESTRICTION_LABELS: Record<OfficialZoneFeature["properties"]["restriction"], string> = {
  prohibited: "禁止飛航",
  altitude: "限高",
  conditional: "有條件許可",
  other: "其他",
};

const RESTRICTION_BADGE_CLASS: Record<OfficialZoneFeature["properties"]["restriction"], string> = {
  prohibited: "badge danger",
  altitude: "badge high",
  conditional: "badge medium",
  other: "badge low",
};

export function buildOfficialZonePanel(
  properties: OfficialZoneFeature["properties"],
  sourceUrl: string,
  officialMapUrl: string,
): string {
  const seqLabel =
    properties.seqs.length > 1
      ? `公告項次 ${properties.seqs.join("、")}(單一官方座標範圍涵蓋多項次,見下方原文)`
      : `公告項次 ${properties.seqs[0]}`;
  const altitudeHtml =
    properties.altitudeLimitFt != null ? `<p class="meta-pill">限高 ${numberText(properties.altitudeLimitFt)} 呎</p>` : "";
  const degenerateHtml = properties.degenerate
    ? '<p class="notice">此場域官方座標經自動修復處理(退化幾何),範圍為概略呈現,精確界線請以官方地圖為準。</p>'
    : "";

  return (
    `<span class="${RESTRICTION_BADGE_CLASS[properties.restriction]}">${escapeHtml(RESTRICTION_LABELS[properties.restriction])}</span>` +
    `<h3>${escapeHtml(properties.name)}</h3>` +
    `<p class="meta-pill">${escapeHtml(properties.districts.join("、"))}</p>` +
    `<p class="meta-pill">${escapeHtml(seqLabel)}</p>` +
    altitudeHtml +
    `<h4>時間及其他管理事項(官方原文)</h4><p>${escapeHtml(properties.restrictionText)}</p>` +
    degenerateHtml +
    `<p><a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener">查看臺中市政府官方公告</a></p>` +
    `<p><a href="${escapeHtml(officialMapUrl)}" target="_blank" rel="noopener">前往民航局無人機資訊系統查詢即時狀態</a></p>` +
    `<button type="button" class="ghost-action" data-apply-map-zone="${escapeHtml(properties.id)}">帶入風險檢查器</button>` +
    '<p class="notice">本圖層為官方公告 515 處禁限飛區之教學重製,非官方核准圖資,亦不含機場周邊及限航空域;實際飛行前請務必查詢官方系統。</p>'
  );
}

export function buildDataStatusHtml(metadata: OfficialZoneCollection["metadata"]): string {
  const statusLabel = metadata.sample ? "樣本資料(非正式)" : "正式官方資料";
  const groupedNote = metadata.groupedSeqs.length
    ? `,含 ${metadata.groupedSeqs.length} 組聯合場域(項次 ${metadata.groupedSeqs.map((g) => g.join("+")).join("、")})`
    : "";
  return (
    `<strong>${escapeHtml(statusLabel)}</strong> — ${escapeHtml(metadata.announcementVersion)}` +
    `(公告 ${escapeHtml(metadata.announcedAt)},生效 ${escapeHtml(metadata.effectiveAt)})` +
    `,共 ${numberText(metadata.zoneCount)} 處 / ${numberText(metadata.featureCount)} 個圖徵${groupedNote}。`
  );
}

// ---- GPS「我能在這裡飛嗎」(A8)----
// 用語規則(見 docs/ACCEPTANCE.md A8):結果文案一律不直接使用「可以飛」「合法」等准駁動詞,
// 只陳述「座標是否落在官方公告範圍內」的事實,並附上官方查詢連結——與 riskChecker.ts
// EMPTY_RESULT_HTML 的既有慣例一致(唯有在明確聲明「本工具不會輸出 XX 結論」時才會引用該詞彙)。

function formatCoord(point: [number, number]): string {
  return `${point[1].toFixed(5)}, ${point[0].toFixed(5)}`; // 緯度, 經度(常見顯示順序)
}

export function buildGpsPromptHtml(): string {
  return (
    '<p class="muted">尚未查詢。可使用目前定位,或改用點擊地圖查詢任一位置。</p>' +
    '<p class="notice">本查詢僅比對臺中市政府公告的 515 處禁限飛區範圍,不含機場周邊、限航空域及其他中央主管機關公告區域;結果不會輸出「可以飛」或「合法」等結論,僅供教學參考。</p>'
  );
}

export function buildGpsErrorHtml(message: string): string {
  return `<p class="notice">${escapeHtml(message)}</p>`;
}

export function buildGpsResultHtml(
  point: [number, number],
  matches: OfficialZoneFeature["properties"][],
  sourceUrl: string,
  officialMapUrl: string,
): string {
  const coordHtml = `<p class="meta-pill">查詢座標:${escapeHtml(formatCoord(point))}</p>`;
  const linksHtml =
    `<p><a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener">查看臺中市政府官方公告</a></p>` +
    `<p><a href="${escapeHtml(officialMapUrl)}" target="_blank" rel="noopener">前往民航局無人機資訊系統查詢即時狀態</a></p>`;

  if (matches.length === 0) {
    return (
      coordHtml +
      '<p><strong>查詢座標未落在臺中市政府公告的 515 處禁限飛區範圍內。</strong></p>' +
      '<p class="notice">本資料不含機場周邊、限航空域及其他中央主管機關公告區域,實際飛行前仍應查詢民航局系統與臺中市最新公告。</p>' +
      linksHtml
    );
  }

  const zoneListHtml =
    '<ul class="reason-list">' +
    matches
      .map(
        (zone) =>
          `<li><span class="${RESTRICTION_BADGE_CLASS[zone.restriction]}">${escapeHtml(RESTRICTION_LABELS[zone.restriction])}</span> ` +
          `<strong>${escapeHtml(zone.name)}</strong><br>${escapeHtml(zone.restrictionText)}</li>`,
      )
      .join("") +
    "</ul>";

  return (
    coordHtml +
    `<p><strong>查詢座標落在 ${matches.length} 處臺中市政府公告禁限飛區範圍內:</strong></p>` +
    zoneListHtml +
    '<p class="notice">以上為市府公告範圍比對結果,不含機場周邊、限航空域及其他中央主管機關公告區域;實際飛行前請務必查詢官方系統。</p>' +
    linksHtml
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
    '<ul class="reason-list" role="listbox" aria-label="搜尋結果">' +
    results
      .map(
        (result, index) =>
          `<li><button type="button" class="ghost-action" role="option" data-search-result-index="${index}">` +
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
        `<button type="button" data-map-view="${key}">${escapeHtml(VIEW_LABELS[key])}</button>`,
    )
    .join("");
}
