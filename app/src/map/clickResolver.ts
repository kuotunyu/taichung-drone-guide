// 一次點擊可能同時命中四層(行政區蓋滿全市、場域疊在上面、民航局空域與標記又疊在場域上)。
// 計畫 12 的做法是選一個主答案、其餘塞進「此點另有」;優先序寫死 airspace > zone,理由是
// 「民航局罰 30-150 萬比市府重」。2026-09-06 使用者實測:民航局 13.9x34.4 km 的「200 呎以上」
// 黃區涵蓋 22 個區,在裡面點到哪都先冒出清泉崗機場,真正點到的小型禁止區反而被降級。
// 現在改成:全部命中都回傳,依「嚴重度 → bbox 面積小者優先」排序,面板整個列出來
// (規格 docs/superpowers/specs/2026-09-06-map-stage-design.md §5.1)。
import type { CaaAirspaceFeature, OfficialZoneFeature } from "../data/schema.ts";
import type { PointQueryResult } from "../core/pointQuery.ts";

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

/**
 * 命中是怎麼來的。計畫 21 起法律範圍(場域 / 空域)的真相是幾何(core/pointQuery.ts),
 * 不取決於圖層有沒有畫出來;rendered 命中只剩兩種用途——教學標記(它本來就隨開關),
 * 以及 zoom < 12 時被點到的場域「圖示」(小場域畫成點,座標本身不在多邊形裡)。
 * "icon" 只會出現在 rendered 有、幾何沒有的場域 / 空域上;教學標記不標。
 */
export type HitVia = "geometry" | "icon";

export interface ClickHit {
  kind: ClickHitKind;
  id: string;
  severity: Severity;
  specificity: number;
  via?: HitVia;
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
    const key = hitKey(hit);
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(hit);
  }
  return sortHits(hits);
}

function hitKey(hit: ClickHit): string {
  return hit.kind + ":" + hit.id;
}

/** 規格 §5.1:嚴重度 → bbox 面積小者優先。三個入口(rendered / geometry / merge)共用。 */
export function sortHits(hits: ClickHit[]): ClickHit[] {
  return hits.sort((a, b) => a.severity - b.severity || a.specificity - b.specificity);
}

/**
 * 幾何命中 → ClickHit(計畫 21)。meta 查不到的略過,與 resolveClickHits 同一條規則:
 * 不猜嚴重度。這裡的結果**不受圖層開關影響**——這正是它存在的理由。
 */
export function geometryHits(result: PointQueryResult, meta: HitMetaLookup): ClickHit[] {
  const hits: ClickHit[] = [];
  for (const zone of result.zones) {
    const id = zone.properties.id;
    const found = meta.zoneMeta(id);
    if (found) hits.push({ kind: "zone", id, severity: found.severity, specificity: found.specificity, via: "geometry" });
  }
  for (const space of result.airspace) {
    const name = space.properties.name;
    const found = meta.airspaceMeta(name);
    if (found) {
      hits.push({ kind: "airspace", id: name, severity: found.severity, specificity: found.specificity, via: "geometry" });
    }
  }
  return sortHits(hits);
}

/**
 * 幾何命中為主,rendered 命中補兩種東西:教學標記(不標 via),以及幾何沒有、畫面上卻被
 * 點到的場域 / 空域(標 via: "icon"——低 zoom 的點,或多邊形邊緣的像素誤差)。
 * 行政區不進來:它由 pointQuery 的幾何決定,拿不到才由呼叫端退回 rendered(districtOf)。
 */
export function mergeHits(geometry: ClickHit[], rendered: ClickHit[]): ClickHit[] {
  const seen = new Set(geometry.map(hitKey));
  const merged = [...geometry];
  for (const hit of rendered) {
    if (hit.kind === "district") continue;
    const key = hitKey(hit);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(hit.kind === "marker" ? hit : { ...hit, via: "icon" });
  }
  return sortHits(merged);
}

/** 面板清單只列法律範圍與標記:行政區永遠命中,列了只是噪音(它顯示在 head 的小字)。 */
export function legalHits(hits: ClickHit[]): ClickHit[] {
  return hits.filter((hit) => hit.kind !== "district");
}

export function districtOf(hits: ClickHit[]): string | null {
  return hits.find((hit) => hit.kind === "district")?.id ?? null;
}
