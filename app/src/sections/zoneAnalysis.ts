// 原樣移植自 legacy app.js getFilteredZones()/renderRiskZoneDashboard()。
import { badgeClass, boolText, countBy, escapeHtml, toEntries } from "../core/utils.ts";
import { riskRank, valueDesc } from "../core/sortHelpers.ts";
import type { DemoZone } from "../types.ts";

export interface ZoneFilter {
  district: string;
  zoneType: string;
  riskLevel: string;
}

export function filterZones(zones: DemoZone[], filter: ZoneFilter): DemoZone[] {
  return zones.filter(
    (zone) =>
      (!filter.district || zone.district === filter.district) &&
      (!filter.zoneType || zone.zoneType === filter.zoneType) &&
      (!filter.riskLevel || zone.riskLevel === filter.riskLevel),
  );
}

export function topRiskZones(zones: DemoZone[], limit = 10): DemoZone[] {
  return zones
    .slice()
    .sort(
      (a, b) =>
        (riskRank[b.riskLevel] || 0) - (riskRank[a.riskLevel] || 0) ||
        a.name.localeCompare(b.name, "zh-Hant"),
    )
    .slice(0, limit);
}

export function buildTopZonesList(zones: DemoZone[]): string {
  return zones
    .map(
      (zone) =>
        `<li><strong>${escapeHtml(zone.name)}</strong><br><span class="${badgeClass(zone.riskLevel)}">${escapeHtml(zone.riskLevel)}</span> ${escapeHtml(`${zone.district} / ${zone.zoneType}`)}</li>`,
    )
    .join("");
}

/** 首頁那張表的欄名。與 <thead> 的六個 <th> 逐字相同——卡片模式要把它印在每個值的左邊。 */
export const ZONE_TABLE_LABELS = ["名稱", "行政區", "類型", "風險", "官方查詢", "建議"] as const;

export interface ZoneTableOptions {
  /** 手機卡片模式:只顯示前幾筆(其餘看 /tables)。不給就是全部,桌機用 */
  limit?: number;
  /** 卡片正面的欄位(其餘收進「其他 N 欄」);不給就是一般表格列 */
  cards?: boolean;
}

/**
 * 計畫 26 Task 1(R2-P3-15):每個 td 帶 `data-label` + `role`,理由與 /tables 的 buildTableBody 相同
 * (`display: block` 會讓瀏覽器丟掉表格語意;欄名由 CSS 的 `content: attr(data-label)` 印出來)。
 * `cards` 模式把「行政區 / 類型 / 官方查詢」收進 <details>,卡片正面只留名稱 + 風險 + 建議——
 * 42 筆全部攤開在手機上是 9,700px,首頁會變成兩萬像素。
 */
export function buildZoneTableRows(zones: DemoZone[], options: ZoneTableOptions = {}): string {
  const shown = options.limit === undefined ? zones : zones.slice(0, options.limit);
  const cell = (index: number, html: string, cardRole?: "title" | "badge"): string => {
    const className = cardRole ? ` class="row-${cardRole}"` : "";
    return `<td role="cell"${className} data-label="${ZONE_TABLE_LABELS[index]}">${html}</td>`;
  };
  return shown
    .map((zone) => {
      const name = cell(0, escapeHtml(zone.name), options.cards ? "title" : undefined);
      const district = cell(1, escapeHtml(zone.district));
      const zoneType = cell(2, escapeHtml(zone.zoneType));
      const risk = cell(
        3,
        `<span class="${badgeClass(zone.riskLevel)}">${escapeHtml(zone.riskLevel)}</span>`,
        options.cards ? "badge" : undefined,
      );
      const official = cell(4, boolText(zone.needOfficialCheck));
      const action = cell(5, escapeHtml(zone.suggestedAction));
      if (!options.cards) {
        return `<tr role="row">${name}${district}${zoneType}${risk}${official}${action}</tr>`;
      }
      const rest =
        '<td role="cell" class="row-more" colspan="3"><details class="row-more__details">' +
        "<summary>其他 3 欄</summary><dl>" +
        `<dt>${ZONE_TABLE_LABELS[1]}</dt><dd>${escapeHtml(zone.district)}</dd>` +
        `<dt>${ZONE_TABLE_LABELS[2]}</dt><dd>${escapeHtml(zone.zoneType)}</dd>` +
        `<dt>${ZONE_TABLE_LABELS[4]}</dt><dd>${boolText(zone.needOfficialCheck)}</dd>` +
        "</dl></details></td>";
      return `<tr role="row">${name}${risk}${action}${rest}</tr>`;
    })
    .join("");
}

/** 手機只顯示前幾筆時的說明 + 連到完整清單。文字集中在這裡(規則 19) */
export function buildZoneTableMoreHtml(shown: number, total: number): string {
  if (shown >= total) return "";
  return (
    `<p class="zone-table-more">顯示前 ${shown} 筆(共 ${total} 筆)。` +
    '<a href="./tables#tab-zones">看完整資料表</a></p>'
  );
}

export interface ZoneDashboardCharts {
  zoneType: { label: string; value: number }[];
  district: { label: string; value: number }[];
  officialCheck: { label: string; value: number }[];
}

export function computeZoneDashboardCharts(zones: DemoZone[]): ZoneDashboardCharts {
  return {
    zoneType: toEntries(countBy(zones, "zoneType")).sort(valueDesc),
    district: toEntries(countBy(zones, "district")).sort(valueDesc),
    officialCheck: [
      { label: "需要查詢", value: zones.filter((zone) => zone.needOfficialCheck).length },
      { label: "未標記", value: zones.filter((zone) => !zone.needOfficialCheck).length },
    ],
  };
}
