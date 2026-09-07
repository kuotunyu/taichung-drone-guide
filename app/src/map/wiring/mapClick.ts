// 地圖點擊的接線:一個 map.on("click") 看全部命中,交給呼叫端決定怎麼顯示。
// 行為與排序規則在 map/clickResolver.ts,這裡只負責接線。
//
// 計畫 12 之前是三個 per-layer handler 靠註冊順序「最後贏」;計畫 12 改成單一 resolver
// 但只顯示一個主答案;計畫 18 起全部命中都交出去,面板整個列出來(規格 §5)。
import type maplibregl from "maplibre-gl";
import {
  districtOf,
  legalHits,
  resolveClickHits,
  type ClickHit,
  type ClickLayerIds,
  type HitMetaLookup,
} from "../clickResolver.ts";

export interface MapClickDeps {
  map: maplibregl.Map;
  layerIds: ClickLayerIds;
  meta: HitMetaLookup;
  /** hits 已排序且不含行政區;district 是命中的行政區名(永遠會命中,除非點在市界外) */
  onHits(hits: ClickHit[], district: string | null): void;
}

export function wireMapClick(deps: MapClickDeps): void {
  const { map, layerIds } = deps;
  map.on("click", (event) => {
    // 只查真的存在的圖層:民航局圖層可能沒載入,B 段也可能還沒把圖層加上去。
    const layers = [layerIds.markers, layerIds.airspace, ...layerIds.zones, layerIds.districts].filter(
      (id): id is string => id !== null && map.getLayer(id) !== undefined,
    );
    const hits = resolveClickHits(map.queryRenderedFeatures(event.point, { layers }) as never, layerIds, deps.meta);
    if (hits.length === 0) return;
    deps.onHits(legalHits(hits), districtOf(hits));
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
