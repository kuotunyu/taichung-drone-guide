import { describe, expect, it } from "vitest";
import { otherLegalHits, resolveClickHits } from "../src/map/clickResolver.ts";

const ids = {
  markers: "risk-points-circle",
  airspace: "caa-airspace-fill",
  zones: "official-zones-fill",
  districts: "districts-fill",
};
const feat = (layer: string, properties: Record<string, unknown>) => ({ layer: { id: layer }, properties });

describe("resolveClickHits", () => {
  it("依 標記 > 民航局 > 場域 > 行政區 排序,與 queryRenderedFeatures 回傳順序無關", () => {
    const hits = resolveClickHits(
      [
        feat(ids.districts, { name: "西屯區" }),
        feat(ids.zones, { id: "中1" }),
        feat(ids.airspace, { name: "臺中清泉崗機場禁止施放範圍" }),
        feat(ids.markers, { id: "map-001" }),
      ],
      ids,
    );
    expect(hits.map((h) => `${h.kind}:${h.id}`)).toEqual([
      "marker:map-001",
      "airspace:臺中清泉崗機場禁止施放範圍",
      "zone:中1",
      "district:西屯區",
    ]);
  });

  it("同一圖徵出現兩次(fill 與 line 都命中)只算一次", () => {
    const hits = resolveClickHits([feat(ids.zones, { id: "中1" }), feat(ids.zones, { id: "中1" })], ids);
    expect(hits).toHaveLength(1);
  });

  it("民航局圖層缺席(airspace: null)時不會誤判", () => {
    const hits = resolveClickHits([feat("caa-airspace-fill", { name: "x" })], { ...ids, airspace: null });
    expect(hits).toEqual([]);
  });

  it("缺 id/name 的圖徵略過,不拋錯", () => {
    expect(resolveClickHits([feat(ids.zones, {}), feat(ids.markers, { id: 3 })], ids)).toEqual([]);
  });

  it("otherLegalHits:主選取以外、只留場域與民航局(行政區永遠命中,列了是噪音)", () => {
    const hits = resolveClickHits(
      [
        feat(ids.districts, { name: "西屯區" }),
        feat(ids.zones, { id: "中1" }),
        feat(ids.zones, { id: "中2" }),
        feat(ids.airspace, { name: "A" }),
      ],
      ids,
    );
    expect(otherLegalHits(hits).map((h) => h.id)).toEqual(["中1", "中2"]);
  });
});
