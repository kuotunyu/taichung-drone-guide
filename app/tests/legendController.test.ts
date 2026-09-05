import { describe, expect, it } from "vitest";
import { buildMapLegendGroups } from "../src/map/controllers/legend.ts";

const zones = {
  features: [
    { properties: { restriction: "prohibited" } },
    { properties: { restriction: "prohibited" } },
    { properties: { restriction: "event-restricted" } },
  ],
} as never;
const caa = { features: [{ properties: { color: "紅區" } }, { properties: { color: "黃區" } }] } as never;

describe("buildMapLegendGroups", () => {
  it("市府群組只列出有資料的分類並附筆數", () => {
    const [official] = buildMapLegendGroups(zones, caa);
    expect(official?.title).toContain("臺中市政府");
    expect(official?.items.map((i) => [i.label, i.count])).toEqual([
      ["禁止飛航", 2],
      ["演習/重大事件期間限制", 1],
    ]);
  });

  it("民航局群組:有圖層時列紅黃區筆數;缺席時只放一則「未載入」", () => {
    const withCaa = buildMapLegendGroups(zones, caa)[1];
    expect(withCaa?.items.map((i) => i.count)).toEqual([1, 1]);
    const without = buildMapLegendGroups(zones, null)[1];
    expect(without?.items).toEqual([
      { swatchClass: "swatch-caa-prohibited", label: "圖層未載入", count: null },
    ]);
  });

  it("教學標記群組沒有筆數(count 為 null)", () => {
    const markers = buildMapLegendGroups(zones, caa)[2];
    expect(markers?.items.every((i) => i.count === null)).toBe(true);
  });
});
