// 一次點擊可能同時命中四層(行政區蓋滿全市、場域疊在上面、民航局空域與標記又疊在場域上)。
// 接手時三個 per-layer click handler 依註冊順序「最後贏」,同一點落在兩個場域只看得到一個
// (docs/ROADMAP.md R2-P2-3)。scripts/find-overlaps.mjs 實測交付資料有 586 對法律範圍互相
// 重疊,其中 250 對是市府場域 × 民航局空域——罰則差一個量級,被吃掉的可能正好是重的那個。
// 這裡把 queryRenderedFeatures 的結果整理成「依優先序排序、去重」的命中清單:
// [0] 是主選取,其餘給面板列出來。
export type ClickHitKind = "marker" | "airspace" | "zone" | "district";

export interface ClickHit {
  kind: ClickHitKind;
  id: string;
}

export interface ClickLayerIds {
  markers: string;
  /** 民航局圖層可能沒載入 */
  airspace: string | null;
  zones: string;
  districts: string;
}

/** 只用到 queryRenderedFeatures 回傳物件的這兩個欄位,方便用假物件測。 */
export interface RenderedFeatureLike {
  layer: { id: string };
  properties?: Record<string, unknown> | null;
}

// 越具體、罰則越高的越優先:標記是使用者刻意放的點;民航局範圍罰 30-150 萬;
// 市府 3-15 萬;行政區只是底圖。
const PRIORITY: Record<ClickHitKind, number> = { marker: 0, airspace: 1, zone: 2, district: 3 };

function stringProp(properties: RenderedFeatureLike["properties"], key: string): string | null {
  const value = properties?.[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function resolveClickHits(features: RenderedFeatureLike[], ids: ClickLayerIds): ClickHit[] {
  const hits: ClickHit[] = [];
  const seen = new Set<string>();
  for (const feature of features) {
    let hit: ClickHit | null = null;
    const layer = feature.layer.id;
    if (layer === ids.markers) {
      const id = stringProp(feature.properties, "id");
      if (id) hit = { kind: "marker", id };
    } else if (ids.airspace !== null && layer === ids.airspace) {
      const name = stringProp(feature.properties, "name");
      if (name) hit = { kind: "airspace", id: name };
    } else if (layer === ids.zones) {
      const id = stringProp(feature.properties, "id");
      if (id) hit = { kind: "zone", id };
    } else if (layer === ids.districts) {
      const name = stringProp(feature.properties, "name");
      if (name) hit = { kind: "district", id: name };
    }
    if (!hit) continue;
    const key = `${hit.kind}:${hit.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(hit);
  }
  return hits.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);
}

/** 面板「此點另有」清單只列法律圖層:行政區永遠命中,列了只是噪音。 */
export function otherLegalHits(hits: ClickHit[]): ClickHit[] {
  return hits.slice(1).filter((hit) => hit.kind === "zone" || hit.kind === "airspace");
}
