// 地圖點擊的接線:一個 map.on("click") 看全部命中,交給呼叫端決定怎麼顯示。
// 行為與排序規則在 map/clickResolver.ts,這裡只負責接線。
//
// 計畫 12 之前是三個 per-layer handler 靠註冊順序「最後贏」;計畫 12 改成單一 resolver
// 但只顯示一個主答案;計畫 18 起全部命中都交出去,面板整個列出來(規格 §5)。
//
// 計畫 21:法律範圍(場域 / 空域)的命中改由幾何決定(core/pointQuery.ts,GPS 同一條路),
// 不再取決於圖層有沒有畫出來。之前只走 queryRenderedFeatures,使用者關掉「民航局空域」
// 開關,同一點就少一項(2026-09-09 實測中科點 ON 4 項 / OFF 3 項);關掉「市府公告」
// 517 處全部消失。rendered 命中只剩兩種用途:教學標記(本來就隨開關),以及 zoom < 12
// 時被點到的場域圖示(小場域畫成點,座標不在多邊形裡)——後者標 via: "icon"。
import type * as maplibregl from "maplibre-gl";
import type { PointQueryResult } from "../../core/pointQuery.ts";
import {
  districtOf,
  geometryHits,
  legalHits,
  mergeHits,
  resolveClickHits,
  type ClickHit,
  type ClickLayerIds,
  type HitMetaLookup,
} from "../clickResolver.ts";

export interface MapClickDeps {
  map: maplibregl.Map;
  layerIds: ClickLayerIds;
  meta: HitMetaLookup;
  /** 幾何查詢(注入,不在這裡讀資料);圖層開關對它沒有影響。 */
  queryPoint(lngLat: [number, number]): PointQueryResult;
  consumeClick?(lngLat: [number, number]): boolean;
  /**
   * hits 已排序且不含行政區;district 是命中的行政區名(永遠會命中,除非點在市界外)。
   * lngLat 是點擊的座標——計畫 22(A01):帶入風險檢查器時要知道這一次是哪一個點的查詢。
   */
  onHits(hits: ClickHit[], district: string | null, lngLat: [number, number]): void;
  /**
   * 點在臺中市界外(兩邊都沒命中)。計畫 25 Task 2:這裡原本直接 return,畫面完全沒有反應,
   * 使用者分不出「超出收錄範圍」與「網站壞了」(02 文件 W02)。
   */
  onOutside(lngLat: [number, number]): void;
}

export function wireMapClick(deps: MapClickDeps): void {
  const { map, layerIds } = deps;
  map.on("click", (event) => {
    if (deps.consumeClick?.([event.lngLat.lng, event.lngLat.lat])) return;
    // 只查真的存在的圖層:民航局圖層可能沒載入,B 段也可能還沒把圖層加上去。
    const layers = [layerIds.markers, layerIds.airspace, ...layerIds.zones, layerIds.districts].filter(
      (id): id is string => id !== null && map.getLayer(id) !== undefined,
    );
    const rendered = resolveClickHits(map.queryRenderedFeatures(event.point, { layers }) as never, layerIds, deps.meta);
    const lngLat: [number, number] = [event.lngLat.lng, event.lngLat.lat];
    const geometry = deps.queryPoint(lngLat);
    const hits = legalHits(mergeHits(geometryHits(geometry, deps.meta), rendered));
    // 行政區也走幾何(「行政區界線」開關關掉時 rendered 拿不到);市界外才會兩邊都沒有
    const district = geometry.district?.properties.name ?? districtOf(rendered);
    if (hits.length === 0 && district === null) {
      deps.onOutside(lngLat);
      return;
    }
    deps.onHits(hits, district, lngLat);
  });
}

export type HitKind = "zone" | "airspace" | "marker";

/**
 * 清單的手風琴:展開一項時收起其他項,並回呼「現在展開的是誰」(地圖上的高亮跟著走)。
 * 用 click 而不是 toggle:toggle 不冒泡、jsdom 也不保證發。click 時預設動作還沒切換 open,
 * 所以 `!details.open` 就是「即將展開」。內層的「官方原文」details 不算(class 不是 .hit)。
 */
export function wireHitAccordion(container: HTMLElement, onOpen: (kind: HitKind, id: string) => void): void {
  container.addEventListener("click", (event) => {
    const summary = (event.target as HTMLElement).closest("summary");
    if (!summary) return;
    const details = summary.parentElement;
    if (!(details instanceof HTMLDetailsElement) || !details.classList.contains("hit")) return;
    if (details.open) return; // 即將收起
    container.querySelectorAll<HTMLDetailsElement>("details.hit[open]").forEach((other) => {
      if (other !== details) other.open = false;
    });
    const [kind, ...rest] = (details.getAttribute("data-hit") ?? "").split(":");
    const id = rest.join(":");
    if ((kind === "zone" || kind === "airspace" || kind === "marker") && id) onOpen(kind, id);
  });
}
