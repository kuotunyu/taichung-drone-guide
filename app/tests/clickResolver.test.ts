// 一次點擊回傳全部命中,依「嚴重度 → bbox 面積小者優先」排序(規格 §5.1)。
// 2026-09-06 使用者實測:在民航局 13.9x34.4 km 的 200 呎黃區裡點到哪都先冒出清泉崗,
// 真正點到的小型禁止區被降級成「此點另有」。這裡把新規則釘住。
import { describe, expect, it } from "vitest";
import {
  districtOf,
  geometryHits,
  legalHits,
  mergeHits,
  resolveClickHits,
  SEVERITY_BY_CAA,
  SEVERITY_BY_RESTRICTION,
  type ClickHit,
  type HitMeta,
} from "../src/map/clickResolver.ts";

const ids = {
  markers: "risk-points-circle",
  airspace: "caa-airspace-fill",
  zones: ["official-zones-fill", "official-zones-dots"],
  districts: "districts-fill",
};
const feat = (layer: string, properties: Record<string, unknown>) => ({ layer: { id: layer }, properties });
const m = (severity: HitMeta["severity"], specificity: number): HitMeta => ({
  severity,
  specificity,
  center: [120.6, 24.2],
});
// 數字取自真實交付資料的 bbox 面積(km²),見規格 §1.2 與計畫檔頭的量測
const meta = {
  zoneMeta: (id: string) =>
    ({
      中1: m(0, 0.077), // 歌劇院,禁止
      中509: m(0, 0.249), // 中科變電所,禁止
      "中509-1": m(1, 99.6), // 中科演習期間限制
      "臺鐵-臺中": m(0, 787.9), // 鐵路走廊,禁止,bbox 很大
    })[id] ?? null,
  airspaceMeta: (name: string) =>
    ({
      臺中清泉崗機場禁止施放範圍: m(0, 87.7), // 紅區
      臺中清泉崗機場200呎以上禁止施放範圍: m(3, 479.7), // 黃區,限高
    })[name] ?? null,
};

describe("resolveClickHits", () => {
  it("點在黃區裡的小型禁止區:禁止區排第一,黃區在後,行政區最後——與 queryRenderedFeatures 的順序無關", () => {
    const hits = resolveClickHits(
      [
        feat(ids.districts, { name: "西屯區" }),
        feat(ids.airspace, { name: "臺中清泉崗機場200呎以上禁止施放範圍" }),
        feat(ids.zones[0]!, { id: "中509-1" }),
        feat(ids.zones[0]!, { id: "中509" }),
      ],
      ids,
      meta,
    );
    expect(hits.map((h) => `${h.kind}:${h.id}`)).toEqual([
      "zone:中509",
      "zone:中509-1",
      "airspace:臺中清泉崗機場200呎以上禁止施放範圍",
      "district:西屯區",
    ]);
  });

  it("同一嚴重度時面積小者優先:紅區(87.7)排在臺鐵走廊(787.9)前面", () => {
    const hits = resolveClickHits(
      [feat(ids.zones[0]!, { id: "臺鐵-臺中" }), feat(ids.airspace, { name: "臺中清泉崗機場禁止施放範圍" })],
      ids,
      meta,
    );
    expect(hits.map((h) => h.id)).toEqual(["臺中清泉崗機場禁止施放範圍", "臺鐵-臺中"]);
  });

  it("教學標記嚴重度 4、面積 0:排在所有法律範圍之後、行政區之前", () => {
    const hits = resolveClickHits(
      [feat(ids.districts, { name: "西屯區" }), feat(ids.markers, { id: "map-001" }), feat(ids.zones[0]!, { id: "中1" })],
      ids,
      meta,
    );
    expect(hits.map((h) => h.kind)).toEqual(["zone", "marker", "district"]);
  });

  it("同一場域在 polygon 層與 dot 層都命中只算一次", () => {
    const hits = resolveClickHits([feat(ids.zones[0]!, { id: "中1" }), feat(ids.zones[1]!, { id: "中1" })], ids, meta);
    expect(hits).toHaveLength(1);
  });

  it("民航局圖層缺席(airspace: null)時不會誤判", () => {
    const hits = resolveClickHits([feat("caa-airspace-fill", { name: "x" })], { ...ids, airspace: null }, meta);
    expect(hits).toEqual([]);
  });

  it("缺 id/name、或索引查不到 meta 的圖徵一律略過,不猜、不拋錯", () => {
    expect(
      resolveClickHits([feat(ids.zones[0]!, {}), feat(ids.markers, { id: 3 }), feat(ids.zones[0]!, { id: "不存在" })], ids, meta),
    ).toEqual([]);
  });

  it("每個命中都帶 severity 與 specificity(面板要用)", () => {
    const [hit] = resolveClickHits([feat(ids.zones[0]!, { id: "中1" })], ids, meta);
    expect(hit).toEqual({ kind: "zone", id: "中1", severity: 0, specificity: 0.077 });
  });
});

describe("legalHits / districtOf", () => {
  it("清單只列法律範圍與標記;行政區永遠命中,拿去 head 顯示", () => {
    const hits = resolveClickHits(
      [feat(ids.districts, { name: "霧峰區" }), feat(ids.zones[0]!, { id: "中1" }), feat(ids.markers, { id: "map-001" })],
      ids,
      meta,
    );
    expect(legalHits(hits).map((h) => h.id)).toEqual(["中1", "map-001"]);
    expect(districtOf(hits)).toBe("霧峰區");
    expect(districtOf([])).toBeNull();
  });
});

describe("嚴重度對照表(跨市府與民航局用同一把尺)", () => {
  it("禁止 = 紅區 = 0;演習期間 1;有條件 = other 2;限高 = 黃區 3", () => {
    expect(SEVERITY_BY_RESTRICTION).toEqual({ prohibited: 0, "event-restricted": 1, conditional: 2, other: 2, altitude: 3 });
    expect(SEVERITY_BY_CAA).toEqual({ prohibited: 0, other: 2, altitude: 3 });
  });
});

// ---- 計畫 21:幾何命中與合併 ----
const geo = (zones: string[], airspace: string[], district: string | null) =>
  ({
    zones: zones.map((id) => ({ properties: { id } })),
    airspace: airspace.map((name) => ({ properties: { name } })),
    district: district ? { properties: { name: district } } : null,
    caaAvailable: true,
  }) as never;

const keys = (hits: ClickHit[]) => hits.map((h) => h.kind + ":" + h.id);

describe("geometryHits(計畫 21:圖層開關對它沒有影響)", () => {
  it("中科點:三個場域 + 黃區,依嚴重度與面積排序,全部標 via geometry", () => {
    const hits = geometryHits(geo(["中509-1", "中509", "臺鐵-臺中"], ["臺中清泉崗機場200呎以上禁止施放範圍"], "西屯區"), meta);
    expect(keys(hits)).toEqual([
      "zone:中509",
      "zone:臺鐵-臺中",
      "zone:中509-1",
      "airspace:臺中清泉崗機場200呎以上禁止施放範圍",
    ]);
    expect(hits.every((h) => h.via === "geometry")).toBe(true);
  });

  it("meta 查不到的略過,不猜嚴重度(與 resolveClickHits 同一條規則)", () => {
    expect(geometryHits(geo(["不存在"], ["也不存在"], null), meta)).toEqual([]);
  });
});

describe("mergeHits(幾何為主,rendered 只補教學標記與圖示)", () => {
  const g = geometryHits(geo(["中509"], [], "西屯區"), meta);

  it("同一場域幾何與 rendered 都有:只算一次,保留 geometry", () => {
    const r = resolveClickHits([feat(ids.zones[1]!, { id: "中509" })], ids, meta);
    const merged = mergeHits(g, r);
    expect(keys(merged)).toEqual(["zone:中509"]);
    expect(merged[0]?.via).toBe("geometry");
  });

  it("rendered 才有的場域(低 zoom 點到圖示)保留並標 via icon", () => {
    const r = resolveClickHits([feat(ids.zones[1]!, { id: "中1" })], ids, meta);
    const merged = mergeHits(g, r);
    expect(keys(merged)).toEqual(["zone:中1", "zone:中509"]); // 中1 面積更小,排前面
    expect(merged.find((h) => h.id === "中1")?.via).toBe("icon");
  });

  it("教學標記照舊進來、不標 via;rendered 的行政區不進來", () => {
    const r = resolveClickHits([feat(ids.markers, { id: "p1" }), feat(ids.districts, { name: "西屯區" })], ids, meta);
    const merged = mergeHits(g, r);
    expect(keys(merged)).toEqual(["zone:中509", "marker:p1"]);
    expect(merged[1]?.via).toBeUndefined();
  });

  it("rendered 是空的(圖層全關):結果就是幾何命中,一項都不會少", () => {
    const all = geometryHits(geo(["中509", "中509-1"], ["臺中清泉崗機場200呎以上禁止施放範圍"], "西屯區"), meta);
    expect(keys(mergeHits(all, []))).toEqual(keys(all));
  });
});
