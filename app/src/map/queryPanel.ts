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


export function buildAreaQueryPanel(query: import("../core/areaQuery.ts").AreaQueryResult, queriedAt: string, options: QueryPanelOptions): string {
  const items = [
    ...query.zones.map(f => buildZoneHitItem(f.properties, zoneHitMeta(f), options.zoneSourceUrl, options.officialMapUrl, { pointQuery: true })),
    ...query.airspace.map(f => buildAirspaceHitItem(f.properties, airspaceHitMeta(f), options.officialMapUrl, { pointQuery: true })),
  ];
  const coverage = query.errors.some(e => e.startsWith("districts")) ? "" : query.coverage === "partial" ? "範圍有部分超出本工具查詢範圍" : query.coverage === "outside" ? "整個範圍超出本工具查詢範圍" : "";
  const status = !query.complete ? "資料不完整，暫時無法完成範圍查詢" : coverage || (items.length ? `圈選範圍與 ${items.length} 項官方管制範圍重疊` : "圈選範圍未查到已收錄的禁限飛範圍");
  const missing = [
    !query.caaAvailable || query.errors.some(e => e.startsWith("airspace")) ? "民航局空域" : "",
    query.errors.some(e => e.startsWith("zones")) ? "市府公告幾何" : "",
    query.errors.some(e => e.startsWith("districts")) ? "市界覆蓋資料" : "",
  ].filter(Boolean);
  const time = new Date(queriedAt);
  const timeLabel = Number.isFinite(time.getTime()) ? time.toLocaleString("zh-TW") : queriedAt;
  return `<p class="query-coordinates">圓心：${query.circle.center[1].toFixed(5)}, ${query.circle.center[0].toFixed(5)} · 半徑：${query.circle.radiusM} 公尺</p>` +
    `<p class="query-coordinates">查詢時間：${escapeHtml(timeLabel)}</p><p class="notice query-status" role="status">${status}</p>` +
    (!query.complete ? `<p class="muted">未完成比對：${escapeHtml(missing.join("、") || "幾何運算")}。已知命中仍列於下方，請至官方地圖確認。</p>` : "") +
    (!query.complete && coverage ? `<p class="notice">${coverage}</p>` : "") +
    (items.length ? `<p class="query-hit-count">已知相交公告：${items.length} 項。地圖外框表示「公告範圍」，並非交集面積。</p>` : "") +
    '<p class="query-coordinates">圓形為球面多邊形近似，邊界接觸亦列入；近似誤差小於 0.10 公尺，不包含官方資料的位置誤差。仍需確認最新公告與現場規定。</p>' +
    buildHitListHtml(items, { caaUnavailable: !query.caaAvailable, emptyHtml: "", applyPointQuery: false });
}
