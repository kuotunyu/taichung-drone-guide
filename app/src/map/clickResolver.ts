// 一次點擊可能同時命中四層(行政區蓋滿全市、場域疊在上面、民航局空域與標記又疊在場域上)。
// 計畫 12 的做法是選一個主答案、其餘塞進「此點另有」;優先序寫死 airspace > zone,理由是
// 「民航局罰 30-150 萬比市府重」。2026-09-06 使用者實測:民航局 13.9x34.4 km 的「200 呎以上」
// 黃區涵蓋 22 個區,在裡面點到哪都先冒出清泉崗機場,真正點到的小型禁止區反而被降級。
// 現在改成:全部命中都回傳,依「嚴重度 → bbox 面積小者優先」排序,面板整個列出來
// (規格 docs/superpowers/specs/2026-09-06-map-stage-design.md §5.1)。
import type { CaaAirspaceFeature, OfficialZoneFeature } from "../data/schema.ts";

export type ClickHitKind = "marker" | "airspace" | "zone" | "district";

/** 0 最嚴重。市府與民航局兩套分類用同一把尺,才能混排。 */
export type Severity = 0 | 1 | 2 | 3 | 4;

export interface HitMeta {
  severity: Severity;
  /** bbox 面積(km²)。越小越具體;同嚴重度時排前面。 */
  specificity: number;
  /** bbox 中心,給「點到小場域時拉近」用 */
  center: [number, number];
}

export interface ClickHit {
  kind: ClickHitKind;
  id: string;
  severity: Severity;
  specificity: number;
}

export interface ClickLayerIds {
  markers: string;
  /** 民航局圖層可能沒載入 */
  airspace: string | null;
  /** 市府場域現在有多個圖層(polygon / 大場域 / 點),任一命中都算場域 */
  zones: readonly string[];
  districts: string;
}

/** 由 dataIndex 提供。查不到就回 null——該命中會被略過,不猜嚴重度。
 *  方法名刻意與 MapDataIndex 的 zoneMeta / airspaceMeta 一致,讓 index 本身就滿足這個介面
 *  (它的 zone() / airspace() 已經被 properties 佔用,同名會撞型別)。 */
export interface HitMetaLookup {
  zoneMeta(id: string): HitMeta | null;
  airspaceMeta(name: string): HitMeta | null;
}

/** 只用到 queryRenderedFeatures 回傳物件的這兩個欄位,方便用假物件測。 */
export interface RenderedFeatureLike {
  layer: { id: string };
  properties?: Record<string, unknown> | null;
}

export const SEVERITY_BY_RESTRICTION: Record<OfficialZoneFeature["properties"]["restriction"], Severity> = {
  prohibited: 0,
  "event-restricted": 1,
  conditional: 2,
  other: 2,
  altitude: 3,
};

export const SEVERITY_BY_CAA: Record<CaaAirspaceFeature["properties"]["severity"], Severity> = {
  prohibited: 0,
  other: 2,
  altitude: 3,
};

const MARKER_SEVERITY: Severity = 4;
const DISTRICT_SEVERITY: Severity = 4;

function stringProp(properties: RenderedFeatureLike["properties"], key: string): string | null {
  const value = properties?.[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function resolveClickHits(
  features: RenderedFeatureLike[],
  ids: ClickLayerIds,
  meta: HitMetaLookup,
): ClickHit[] {
  const hits: ClickHit[] = [];
  const seen = new Set<string>();
  for (const feature of features) {
    const layer = feature.layer.id;
    let hit: ClickHit | null = null;
    if (layer === ids.markers) {
      const id = stringProp(feature.properties, "id");
      if (id) hit = { kind: "marker", id, severity: MARKER_SEVERITY, specificity: 0 };
    } else if (ids.airspace !== null && layer === ids.airspace) {
      const name = stringProp(feature.properties, "name");
      const found = name ? meta.airspaceMeta(name) : null;
      if (name && found) hit = { kind: "airspace", id: name, severity: found.severity, specificity: found.specificity };
    } else if (ids.zones.includes(layer)) {
      const id = stringProp(feature.properties, "id");
      const found = id ? meta.zoneMeta(id) : null;
      if (id && found) hit = { kind: "zone", id, severity: found.severity, specificity: found.specificity };
    } else if (layer === ids.districts) {
      const name = stringProp(feature.properties, "name");
      if (name) hit = { kind: "district", id: name, severity: DISTRICT_SEVERITY, specificity: Number.POSITIVE_INFINITY };
    }
    if (!hit) continue;
    const key = `${hit.kind}:${hit.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(hit);
  }
  return hits.sort((a, b) => a.severity - b.severity || a.specificity - b.specificity);
}

/** 面板清單只列法律範圍與標記:行政區永遠命中,列了只是噪音(它顯示在 head 的小字)。 */
export function legalHits(hits: ClickHit[]): ClickHit[] {
  return hits.filter((hit) => hit.kind !== "district");
}

export function districtOf(hits: ClickHit[]): string | null {
  return hits.find((hit) => hit.kind === "district")?.id ?? null;
}

// ---- 計畫 12 的過渡 API(Task 5 刪) ----
export function otherLegalHits(hits: ClickHit[]): ClickHit[] {
  return hits.slice(1).filter((hit) => hit.kind === "zone" || hit.kind === "airspace");
}
