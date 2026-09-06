// 風險等級的排序不是字典序:低 < 中 < 高 < 極高。這是 legacy app.js 原樣移植過來的
// 規則,zoneAnalysis / chartsSection / insights 三處共用,排錯會讓圖表的等級軸顛倒。
import { describe, expect, it } from "vitest";
import { riskEntrySort, riskRank, valueDesc } from "../src/core/sortHelpers.ts";

const entry = (label: string, value = 0) => ({ label, value });

describe("riskEntrySort", () => {
  it("依風險由低到高排,不是字典序", () => {
    const input = [entry("極高"), entry("低"), entry("高"), entry("中")];
    expect([...input].sort(riskEntrySort).map((e) => e.label)).toEqual(["低", "中", "高", "極高"]);
  });

  it("不在 riskRank 裡的標籤視為 0,排在最前面", () => {
    expect([entry("低"), entry("未知")].sort(riskEntrySort).map((e) => e.label)).toEqual(["未知", "低"]);
  });
});

describe("valueDesc", () => {
  it("依 value 遞減;同值時以繁中筆畫序穩定排列", () => {
    const input = [entry("甲", 1), entry("乙", 5), entry("丙", 5)];
    const sorted = [...input].sort(valueDesc);
    expect(sorted[0]!.value).toBe(5);
    expect(sorted[2]!.label).toBe("甲");
  });

  it("非數字的 value 當 0", () => {
    const sorted = [entry("x", Number.NaN), entry("y", 3)].sort(valueDesc);
    expect(sorted[0]!.label).toBe("y");
  });
});

describe("riskRank", () => {
  it("四個等級都在,而且是遞增的", () => {
    expect([riskRank["低"], riskRank["中"], riskRank["高"], riskRank["極高"]]).toEqual([1, 2, 3, 4]);
  });
});
