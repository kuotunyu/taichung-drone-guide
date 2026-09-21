// 選取 → 面板內容的對應表。從 main.ts 抽出(計畫 14);計畫 18 起輸出「標題 + 清單 body」。
// 純函式:給 id / 名稱 / 命中陣列,回 PanelContent 或 null(查不到就回 null,由
// selectionCoordinator 決定要不要退回「尚未選取」)。
//
// 為什麼單選也走清單:下拉、搜尋、點擊三條路徑以前各自組一份不同的 HTML,同一個場域
// 從不同入口進來長得不一樣。現在單選就是「只有一項的清單」,三條路徑輸出一致。
import type { DemoZone } from "../../types.ts";
import type { MapDataIndex } from "../dataIndex.ts";
import {
  buildAirspaceHitItem,
  buildHitListHtml,
  buildMarkerHitItem,
  buildZoneHitItem,
  countPhrase,
  HEAD_SUBTITLE_BY_KIND,
  ICON_HIT_NOTE_HTML,
  OUTSIDE_HTML,
  OUTSIDE_SUBTITLE,
  OUTSIDE_TITLE,
  type HitListItem,
} from "../hitList.ts";
import { buildDistrictPanel } from "../panel.ts";
import type { PanelContent, SelectionRenderers } from "../selectionCoordinator.ts";

export interface PanelRendererDeps {
  index: MapDataIndex;
  demoZones: DemoZone[];
  filterZones(zones: DemoZone[], filters: { district: string; zoneType: string; riskLevel: string }): DemoZone[];
  zoneSourceUrl: string;
  officialMapUrl: string;
  /** 民航局圖層沒載入時,清單頂端要有「未能比對」(規格 §5.2、ROADMAP 規則 5) */
  hasCaaLayer: boolean;
}

export function createPanelRenderers(deps: PanelRendererDeps): SelectionRenderers {
  const listOptions = { caaUnavailable: !deps.hasCaaLayer };

  function zoneItem(id: string, headDistrict?: string, pointQuery = false): HitListItem | null {
    const zone = deps.index.zone(id);
    const meta = deps.index.zoneMeta(id);
    return zone && meta
      ? buildZoneHitItem(zone, meta, deps.zoneSourceUrl, deps.officialMapUrl, { headDistrict, pointQuery })
      : null;
  }
  function airspaceItem(name: string, headDistrict?: string, pointQuery = false): HitListItem | null {
    const airspace = deps.index.airspace(name);
    const meta = deps.index.airspaceMeta(name);
    return airspace && meta
      ? buildAirspaceHitItem(airspace, meta, deps.officialMapUrl, { headDistrict, pointQuery })
      : null;
  }
  function markerItem(id: string): HitListItem | null {
    const point = deps.index.point(id);
    return point ? buildMarkerHitItem(point) : null;
  }
  /** head 的標題放**地點**、副標放**這是什麼 / 有幾項**。改前標題放的是項目名稱,
   *  與清單第一項一模一樣(2026-09-07 實測兩者相隔 60px 印同一串字)。 */
  function content(title: string, subtitle: string, item: HitListItem | null): PanelContent | null {
    return item ? { kind: "content", title, subtitle, body: buildHitListHtml([item], listOptions) } : null;
  }

  return {
    district: (name) => {
      const district = deps.index.district(name);
      if (!district) return null;
      const relatedZones = deps.filterZones(deps.demoZones, { district: name, zoneType: "", riskLevel: "" });
      return { kind: "content", title: name, body: buildDistrictPanel(name, district.group, relatedZones) };
    },
    point: (id) => {
      const point = deps.index.point(id);
      return point ? content(point.district, HEAD_SUBTITLE_BY_KIND.marker, markerItem(id)) : null;
    },
    zone: (id) => {
      const zone = deps.index.zone(id);
      return zone ? content(zone.district, HEAD_SUBTITLE_BY_KIND.zone, zoneItem(id, zone.district)) : null;
    },
    airspace: (name) => {
      const airspace = deps.index.airspace(name);
      return airspace
        ? content(airspace.district, HEAD_SUBTITLE_BY_KIND.airspace, airspaceItem(name, airspace.district))
        : null;
    },
    hits: (hits, district) => {
      const headDistrict = district ?? undefined;
      const items = hits
        .map((hit) => {
          const item =
            hit.kind === "zone"
              ? zoneItem(hit.id, headDistrict, hit.via === "geometry")
              : hit.kind === "airspace"
                ? airspaceItem(hit.id, headDistrict, hit.via === "geometry")
                : markerItem(hit.id);
          // 計畫 21:幾何沒命中、畫面上卻點到的場域圖示——說清楚這不是精確比對
          if (item && hit.kind === "zone" && hit.via === "icon") item.bodyHtml = ICON_HIT_NOTE_HTML + item.bodyHtml;
          return item;
        })
        .filter((item): item is HitListItem => item !== null);
      if (items.length === 0) return null;
      const first = hits[0]!;
      const fallback =
        first.kind === "zone"
          ? deps.index.zone(first.id)?.district
          : first.kind === "airspace"
            ? deps.index.airspace(first.id)?.district
            : deps.index.point(first.id)?.district;
      return {
        kind: "content",
        title: district ?? fallback ?? "",
        subtitle: countPhrase(items.length),
        body: buildHitListHtml(items, {
          ...listOptions,
          applyPointQuery:
            district !== null && hits.some((hit) => (hit.kind === "zone" || hit.kind === "airspace") && hit.via === "geometry"),
        }),
      };
    },
    outside: () => ({ kind: "content", title: OUTSIDE_TITLE, subtitle: OUTSIDE_SUBTITLE, body: OUTSIDE_HTML }),
    none: () => ({ kind: "empty" }),
  };
}
