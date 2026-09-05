// 接手時 findZone 是 Array.find 掃 512 個圖徵,每次點擊、還原、帶入檢查器都跑一次。
import { describe, expect, it } from "vitest";
import { createMapDataIndex } from "../src/map/dataIndex.ts";

const districts = [
  {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [] },
    properties: { name: "西屯區", code: "66000010", group: "urban" },
  },
] as never;
const points = [
  {
    type: "Feature",
    geometry: { type: "Point", coordinates: [0, 0] },
    properties: {
      id: "map-001",
      title: "清泉崗",
      district: "清水區",
      category: "機場",
      level: "極高",
      reason: "",
    },
  },
] as never;
const zones = [
  {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [] },
    properties: { id: "中1", name: "臺中國家歌劇院", seqs: [12] },
  },
] as never;
const airspace = [
  {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [] },
    properties: { name: "臺中清泉崗機場禁止施放範圍", color: "紅區" },
  },
] as never;

describe("createMapDataIndex", () => {
  it("四種資料都能以鍵直接查到", () => {
    const index = createMapDataIndex(districts, points, zones, airspace);
    expect(index.district("西屯區")?.group).toBe("urban");
    expect(index.point("map-001")?.title).toBe("清泉崗");
    expect(index.zone("中1")?.name).toBe("臺中國家歌劇院");
    expect(index.airspace("臺中清泉崗機場禁止施放範圍")?.color).toBe("紅區");
  });

  it("查不到回 undefined,不拋錯", () => {
    const index = createMapDataIndex(districts, points, zones, airspace);
    expect(index.zone("中999")).toBeUndefined();
    expect(index.district("外星區")).toBeUndefined();
  });

  it("民航局圖層缺席時 airspace() 一律 undefined", () => {
    const index = createMapDataIndex(districts, points, zones, null);
    expect(index.airspace("臺中清泉崗機場禁止施放範圍")).toBeUndefined();
  });
});
