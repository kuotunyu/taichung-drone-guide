// 地圖側欄剩下的 HTML 組裝:行政區摘要、資料狀態橫幅、場域下拉、圖例與圖層開關、
// GPS、搜尋、視角按鈕。
//
// 計畫 18 Task 5 起,「選到一個場域 / 空域 / 標記」的詳情不在這裡了——三條路徑
// (點擊、下拉、搜尋)一律走 hitList.ts 的清單,單選只是「一項的清單」。
import { badgeClass, escapeHtml, numberText } from "../core/utils.ts";
import type { DemoZone } from "../types.ts";
import type {
  CaaAirspaceFeature,
  DistrictGroup,
  OfficialZoneCollection,
  OfficialZoneFeature,
} from "../data/schema.ts";
import type { SearchResult } from "./search.ts";
import { airspaceHitMeta, zoneHitMeta } from "./dataIndex.ts";
import {
  buildAirspaceHitItem,
  buildHitListHtml,
  buildZoneHitItem,
  OFFICIAL_MAP_LINK_TEXT,
  ZONE_SOURCE_LINK_TEXT,
  zoneDisplayName,
} from "./hitList.ts";
import { VIEW_LABELS } from "./views.ts";

const GROUP_LABELS: Record<DistrictGroup, string> = {
  urban: "都會核心",
  hills: "山城走廊",
  mountain: "和平山區",
  coast: "海線",
};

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
    // class 給手機抽屜藏用:head 的標題已經是行政區名,body 再印一次是重複(桌機也重複,屬已知取捨)
    `<h3 class="hit__district-title">${escapeHtml(districtName)}</h3>` +
    `<p class="hit__meta">${escapeHtml(GROUP_LABELS[group])}</p>` +
    `<h4>相關 demo 場域(${relatedZones.length} 筆)</h4>` +
    zoneListHtml +
    `<button type="button" class="ghost-action" data-apply-map-district="${escapeHtml(districtName)}">帶入風險檢查器</button>`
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

// ---- 資料狀態橫幅 ----

export interface DataStatusInputs {
  zones: OfficialZoneCollection["metadata"];
  /** 資料是否可能落後(由 manifest 的更新週期與生效日推導,不寫死日期) */
  staleness: { status?: "current-cycle" | "overdue" | "invalid" | "missing"; overdue: boolean; message: string };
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
      `（CAA 資料取得日 ${escapeHtml(caa.fetchedAt.slice(0, 10))}）。</span>`
    : '<span class="data-status-line notice">民航局空域圖層未載入,本次查詢僅涵蓋市府公告範圍。</span>';
  const stalenessHtml = staleness.overdue || staleness.status === "missing" || staleness.status === "invalid"
    ? `<span class="data-status-line notice">${escapeHtml(staleness.message)}</span>`
    : "";
  // 側欄 foot 只有兩行的高度,所以先給一行摘要;完整句子(含聯合場域、本期異動、鮮度提示)
  // 收進同一個元素內的 <details>——textContent 仍然含版次與日期,dataStatus.spec 與部署
  // 驗證第 12 項的契約不變(規格 §4.2)。
  //
  // 計畫 19:「正式官方資料」前綴在正式資料時省略。1440 側欄 358px 實測,加了它摘要行會
  // 折成兩行(foot 因此 110px),而那五個字沒有增加資訊——完整句子就在下面的 <details>
  // 裡(smoke / pwaOffline 仍斷言它存在)。**樣本資料時一定要印**:那是「這不是正式資料」
  // 的警示,不是裝飾,寧可折行也不能藏(規則 5 的精神)。
  const summary =
    (zones.sample ? `${statusLabel} ` : "") +
    `${zones.announcementVersion} · ${numberText(zones.zoneCount)} 處 · ` +
    (caa ? `民航局 ${caa.fetchedAt.slice(0, 10)}` : "民航局未載入");
  return (
    `<span class="map-sheet__status-line">${escapeHtml(summary)}</span>` +
    '<details class="map-sheet__status-more"><summary>詳細</summary>' +
    `<span class="data-status-line"><strong>${escapeHtml(statusLabel)}</strong> — ${escapeHtml(zones.announcementVersion)}` +
    `（市府公告日 ${escapeHtml(zones.announcedAt)}；市府生效日 ${escapeHtml(zones.effectiveAt)}；` +
    `網站資料建置日 ${escapeHtml(zones.generatedAt.slice(0, 10))}）` +
    `,共 ${numberText(zones.zoneCount)} 處 / ${numberText(zones.featureCount)} 個圖徵${groupedNote}${changeNote}。</span>` +
    caaNote +
    stalenessHtml +
    // 側欄 foot 只放一句核心承諾,涵蓋範圍的細節收在這裡(規格 §4.2:foot 是一行 + 一行)。
    // 「土地所有權人另訂之規定」原本只在 GPS 結果卡的 UNCOVERED_NOTICE 裡,那張卡在
    // 計畫 18 Task 6 併進清單後不再存在——那一項不能跟著消失,所以搬到這裡。
    '<span class="data-status-line">臨時管制、演習期間公告、活動性管制、土地所有權人另訂之' +
    "規定,以及各項飛行高度、距離與操作證規定不在比對範圍內。</span>" +
    "</details>"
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
        .map((zone) => `<option value="${escapeHtml(zone.id)}">${escapeHtml(zoneDisplayName(zone.id, zone.name))}</option>`)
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
// 用語規則(見 docs/MAINTENANCE.md 維護規則 2):結果文案一律不直接使用「可以飛」「合法」等准駁動詞,
// 只陳述「座標是否落在官方公告範圍內」的事實,並附上官方查詢連結——與 riskChecker.ts
// EMPTY_RESULT_HTML 的既有慣例一致(唯有在明確聲明「本工具不會輸出 XX 結論」時才會引用該詞彙)。
//
// 2026-09-05 起結果分成兩段,各自標明來源:市府公告範圍的罰則是 3 萬至 15 萬,民航局管轄
// 範圍是 30 萬至 150 萬,把兩者混在一起講會讓使用者低估機場周邊的風險。

function formatCoord(point: [number, number]): string {
  return `${point[1].toFixed(5)}, ${point[0].toFixed(5)}`; // 緯度, 經度(常見顯示順序)
}

export function buildGpsPromptHtml(zoneCountPhrase: string, hasCaaLayer: boolean): string {
  // 計畫 18:免責聲明搬到側欄 foot(只出現一次),這裡只留「尚未查詢」與比對範圍。
  // 「尚未查詢」四個字是部署驗證第 14 項的契約,不要改。
  const scope = hasCaaLayer
    ? `${escapeHtml(zoneCountPhrase)},以及民航局公告的機場周邊與限航空域`
    : `${escapeHtml(zoneCountPhrase)};民航局空域圖層未載入,無法比對機場周邊與限航空域`;
  return `<p class="muted">尚未查詢:按工具列的定位鈕使用目前位置,或直接點地圖任一處。比對範圍:${scope}。</p>`;
}

export function buildGpsErrorHtml(message: string): string {
  return `<p class="notice">${escapeHtml(message)}</p>`;
}

export interface GpsResultInputs {
  point: [number, number];
  district?: string | null;
  zoneMatches: OfficialZoneFeature[];
  caaMatches: CaaAirspaceFeature[];
  /** 民航局圖層是否成功載入。未載入時必須說出來,不能讓「沒命中」看起來像「已確認安全」 */
  hasCaaLayer: boolean;
  zoneSourceUrl: string;
  officialMapUrl: string;
  zoneCountPhrase: string;
}

// 結果 = 座標一行 + 兩個來源各一行的事實陳述 + 與點擊共用的清單 + 連結一列。
// 兩份資料分開陳述:市府範圍與民航局範圍罰則差一個量級,混在一起講會讓使用者低估機場周邊的風險。
// 免責聲明不在這裡(側欄 foot 一次);「未能比對」規則保留(MAINTENANCE 規則 5)。
export function buildGpsResultHtml(inputs: GpsResultInputs): string {
  const { zoneMatches, caaMatches, hasCaaLayer } = inputs;
  const items = [
    ...zoneMatches.map((f) =>
      buildZoneHitItem(f.properties, zoneHitMeta(f), inputs.zoneSourceUrl, inputs.officialMapUrl, { pointQuery: true }),
    ),
    ...caaMatches.map((f) =>
      buildAirspaceHitItem(f.properties, airspaceHitMeta(f), inputs.officialMapUrl, { pointQuery: true }),
    ),
  ];
  const zoneLine = zoneMatches.length
    ? `查詢座標落在 <strong>${zoneMatches.length}</strong> 處公告範圍內`
    : `查詢座標<strong>未落在</strong>${escapeHtml(inputs.zoneCountPhrase)}範圍內`;
  const caaLine = !hasCaaLayer
    ? "未能比對"
    : caaMatches.length
      ? `查詢座標落在 <strong>${caaMatches.length}</strong> 處民航局公告空域內`
      : "查詢座標<strong>未落在</strong>本工具收錄的民航局空域範圍內(不含臨時管制與緊急管制區)";
  // 補上「清單裡沒有人提供」的官方連結,不重複列已經有的。
  // 每個場域項自己帶市府 + 民航局兩個連結,空域項只帶民航局;不這樣判的話,命中一項
  // 空域時畫面上會連著出現兩列「前往民航局無人機資訊系統查詢即時狀態」。
  const link = (href: string, text: string): string =>
    `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${text}</a>`;
  const missing: string[] = [];
  if (zoneMatches.length === 0) missing.push(link(inputs.zoneSourceUrl, ZONE_SOURCE_LINK_TEXT));
  if (items.length === 0) missing.push(link(inputs.officialMapUrl, OFFICIAL_MAP_LINK_TEXT));
  const linksHtml = missing.length ? `<p class="hit__links">${missing.join(" · ")}</p>` : "";

  return (
    `<p class="gps-result__point">查詢座標:${escapeHtml(formatCoord(inputs.point))}</p>` +
    `<p class="gps-result__line"><strong>臺中市政府公告範圍</strong>:${zoneLine}</p>` +
    `<p class="gps-result__line"><strong>交通部民航局空域</strong>:${caaLine}</p>` +
    buildHitListHtml(items, {
      caaUnavailable: !hasCaaLayer,
      emptyHtml: "",
      applyPointQuery: Boolean(inputs.district) && items.length > 0,
    }) +
    linksHtml
  );
}

// ---- 地點搜尋(A10)----

const SEARCH_SOURCE_LABELS: Record<SearchResult["source"], string> = {
  landmark: "地標位置",
  district: "行政區",
  "official-zone": "官方公告",
  nominatim: "外部地點 · OpenStreetMap",
};

function searchResultText(result: SearchResult): { name: string; address: string } {
  if (result.source !== "nominatim") return { name: result.name, address: "" };
  const comma = result.name.indexOf(",");
  if (comma < 0) return { name: result.name, address: "" };
  return { name: result.name.slice(0, comma).trim(), address: result.name.slice(comma + 1).trim() };
}

// 計畫 25 Task 2(02 文件 W05):搜尋只把地圖移過去,不代替使用者決定起降點(地標中心點不是
// 使用者要飛的那一點)。改前只寫「已定位到:X(地標)」,review 的 M17 實測到新手會把
// 「定位成功」當成「已經查到結果」。文案與抽屜副標共用同一個常數(規則 19:重複來源會腐爛)。
export const SEARCH_NEXT_STEP = "請點選地圖上的預計起降位置查看限制";

/** 抽屜 head 的「查詢前狀態」標題。peek 只露 head 一行,寫在這裡使用者不用展開就看得到 */
export function buildSearchLocatedTitle(name: string): string {
  return `已移到 ${name}`;
}

export function buildSearchConfirmationHtml(result: SearchResult): string {
  return (
    `<p class="notice">已移到:${escapeHtml(result.name)}(${escapeHtml(SEARCH_SOURCE_LABELS[result.source])});` +
    `${SEARCH_NEXT_STEP}。</p>`
  );
}

export function buildSearchResultsHtml(query: string, results: SearchResult[]): string {
  if (!query.trim()) return "";
  if (results.length === 0) {
    return '<p class="muted">找不到臺中市內的相符地點,請改用官方場域清單或直接點地圖。</p>';
  }
  return (
    // 不用 listbox/option:<li> 夾在 listbox 與 option 之間會保留 listitem 角色,
    // 破壞必要的父子關係,且沒有 aria-selected / aria-activedescendant。
    // 這其實就是一串按鈕,用原生語意最可靠。
    '<ul class="reason-list" aria-label="搜尋結果">' +
    results
      .map((result, index) => {
        const text = searchResultText(result);
        const sourceLabel = SEARCH_SOURCE_LABELS[result.source];
        const source = `<span class="search-result__source">${escapeHtml(sourceLabel)}</span>`;
        const address = text.address ? `<span class="search-result__address">${escapeHtml(text.address)}</span>` : "";
        return (
          `<li><button type="button" class="ghost-action search-result" data-search-result-index="${index}" aria-label="${escapeHtml(`${result.name} · ${sourceLabel}`)}">` +
          `<span class="search-result__name">${escapeHtml(text.name)}</span>` +
          `<span class="search-result__meta">${source}${address}</span>` +
          "</button></li>"
        );
      })
      .join("") +
    "</ul>"
  );
}

export function buildSearchUnavailableHtml(): string {
  return (
    '<p class="muted">地址搜尋服務暫時無法使用,可重試或改用官方場域清單。</p>' +
    '<button type="button" class="ghost-action" data-search-retry>重試搜尋</button>'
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
