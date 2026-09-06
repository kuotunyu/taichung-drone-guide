// 地圖點擊的接線:一個 map.on("click") 看全部命中,而不是三個 per-layer handler。
// 從 main.ts 抽出(計畫 14);行為與判定規則在 map/clickResolver.ts,這裡只負責接線。
//
// 為什麼是一個 handler:舊做法靠註冊順序「最後贏」,同一點落在兩個法律範圍只看得到
// 一個——實測交付資料有 586 對重疊、其中 250 對是市府場域 x 民航局空域,罰則差一個
// 量級,被吃掉的可能正好是重的那個(docs/ROADMAP.md R2-P2-3)。
import type maplibregl from "maplibre-gl";
import {
  otherLegalHits,
  resolveClickHits,
  type ClickHit,
  type ClickLayerIds,
  type HitMetaLookup,
} from "../clickResolver.ts";
import { buildOtherHitsHtml } from "../panel.ts";

export interface MapClickDeps {
  map: maplibregl.Map;
  panel: HTMLElement;
  layerIds: ClickLayerIds;
  /** 命中的嚴重度與 bbox 面積(計畫 18 Task 3):由 dataIndex 提供 */
  meta: HitMetaLookup;
  /** 把主選取套用到選取狀態與面板 */
  applyHit(hit: ClickHit): void;
  /** 「此點另有」清單上要顯示的文字 */
  hitLabel(hit: ClickHit): string;
}

export function wireMapClick(deps: MapClickDeps): void {
  const { map, panel, layerIds } = deps;

  map.on("click", (event) => {
    // 只查真的存在的圖層:民航局圖層可能沒載入,B 段也可能還沒把圖層加上去。
    const layers = [layerIds.markers, layerIds.airspace, ...layerIds.zones, layerIds.districts].filter(
      (id): id is string => id !== null && map.getLayer(id) !== undefined,
    );
    const hits = resolveClickHits(map.queryRenderedFeatures(event.point, { layers }) as never, layerIds, deps.meta);
    const primary = hits[0];
    if (!primary) return;
    deps.applyHit(primary);
    const others = otherLegalHits(hits).map((hit) => ({
      kind: hit.kind as "zone" | "airspace",
      id: hit.id,
      label: deps.hitLabel(hit),
    }));
    if (others.length) panel.insertAdjacentHTML("afterbegin", buildOtherHitsHtml(others));
  });

  // 清單裡的按鈕:切換主選取。用事件委派,因為面板內容每次選取都會被整個換掉。
  panel.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-map-hit]");
    if (!button) return;
    const [kind, ...rest] = (button.getAttribute("data-map-hit") ?? "").split(":");
    const id = rest.join(":");
    if ((kind === "zone" || kind === "airspace") && id) {
      // meta 查得到才切換:ClickHit 現在帶 severity / specificity(計畫 18 Task 3)。
      // 這整段是計畫 12 的過渡實作,Task 5 會換成 wireHitAccordion。
      const found = kind === "zone" ? deps.meta.zoneMeta(id) : deps.meta.airspaceMeta(id);
      if (found) deps.applyHit({ kind, id, severity: found.severity, specificity: found.specificity });
    }
  });
}
