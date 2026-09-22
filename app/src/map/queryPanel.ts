import type { LonLat } from "../core/geo.ts";
import type { PointQueryResult } from "../core/pointQuery.ts";
import { escapeHtml } from "../core/utils.ts";
import { airspaceHitMeta, zoneHitMeta } from "./dataIndex.ts";
import { buildAirspaceHitItem, buildHitListHtml, buildZoneHitItem } from "./hitList.ts";
export interface QueryPanelOptions { zoneSourceUrl: string; officialMapUrl: string }
export function buildPointQueryPanel(point: LonLat, query: PointQueryResult, options: QueryPanelOptions): string {
  const district = query.district?.properties.name;
  const items = [
    ...query.zones.map(feature => buildZoneHitItem(feature.properties, zoneHitMeta(feature), options.zoneSourceUrl, options.officialMapUrl, { headDistrict: district, pointQuery: true })),
    ...query.airspace.map(feature => buildAirspaceHitItem(feature.properties, airspaceHitMeta(feature), options.officialMapUrl, { headDistrict: district, pointQuery: true })),
  ];
  const hasProhibition = query.zones.some(feature => feature.properties.restriction === "prohibited") ||
    query.airspace.some(feature => feature.properties.severity === "prohibited");
  const status = !district
    ? "超出本工具收錄範圍：此點在臺中市界外，不能以本工具判定市界外限制。請改點臺中市內的預計起降位置，或至官方地圖確認。"
    : !query.caaAvailable
      ? "資料不完整：民航局空域未能比對，請至官方地圖確認。"
      : items.length === 0
        ? "此點位未查到已收錄的禁限飛範圍"
        : hasProhibition
          ? "此點位落在公告禁止範圍"
          : "此點位有飛行限制，請查看適用條件";
  return `<p class="query-coordinates">查詢座標:${point[1].toFixed(5)}, ${point[0].toFixed(5)}${district ? ` · ${escapeHtml(district)}` : ""}</p>` +
    `<p class="notice query-status" role="status">${status}</p>` +
    (items.length ? `<p class="muted query-hit-count">此點位查到 ${items.length} 項已收錄的禁限飛範圍</p>` : "") +
    '<p class="muted">比對臺中市政府公告範圍與交通部民航局空域；仍須確認最新公告、臨時管制與現場條件。</p>' +
    buildHitListHtml(items, { caaUnavailable: !query.caaAvailable, emptyHtml: "", applyPointQuery: Boolean(district && items.length) });
}
