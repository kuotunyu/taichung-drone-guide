import { describe, expect, it } from "vitest";
import {
  badgeClass,
  boolText,
  buildCsv,
  clamp,
  countBy,
  escapeHtml,
  numberText,
  paginate,
  searchRows,
  sortRows,
  sumBy,
  toEntries,
  unique,
} from "../src/core/utils.ts";

describe("clamp", () => {
  it("夾在範圍內;非數值回傳下限(legacy 行為)", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(clamp("abc", 0, 10)).toBe(0);
    expect(clamp(NaN, 3, 10)).toBe(3);
    expect(clamp("7", 0, 10)).toBe(7);
  });
});

describe("escapeHtml", () => {
  it("轉義五種字元,null/undefined 轉空字串", () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#039;&lt;/a&gt;",
    );
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
    expect(escapeHtml(0)).toBe("0");
  });
});

describe("searchRows", () => {
  const rows = [
    { name: "清泉崗機場", district: "沙鹿區" },
    { name: "逢甲商圈", district: "西屯區" },
  ];

  it("空關鍵字回傳複本;比對不分大小寫、跨欄位", () => {
    const all = searchRows(rows, "", ["name"]);
    expect(all).toEqual(rows);
    expect(all).not.toBe(rows);
    expect(searchRows(rows, "西屯", ["name", "district"])).toEqual([rows[1]]);
    expect(searchRows(rows, "沒有這個", ["name", "district"])).toEqual([]);
  });
});

describe("sortRows", () => {
  const rows = [{ n: 10, t: "乙" }, { n: 2, t: "甲" }, { n: 33, t: "丙" }];

  it("無欄位回傳複本;數值排序;desc 反向;原陣列不變", () => {
    expect(sortRows(rows, null)).toEqual(rows);
    expect(sortRows(rows, "n").map((r) => r.n)).toEqual([2, 10, 33]);
    expect(sortRows(rows, "n", "desc").map((r) => r.n)).toEqual([33, 10, 2]);
    expect(rows.map((r) => r.n)).toEqual([10, 2, 33]);
  });

  it("字串含數字時用 numeric 比較(zh-Hant locale)", () => {
    const mixed = [{ v: "第10名" }, { v: "第2名" }];
    expect(sortRows(mixed, "v").map((r) => r.v)).toEqual(["第2名", "第10名"]);
  });
});

describe("paginate", () => {
  const rows = Array.from({ length: 25 }, (_, i) => i + 1);

  it("每頁筆數、總頁數、頁碼夾擠", () => {
    const p1 = paginate(rows, 1, 10);
    expect(p1.rows).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(p1.totalPages).toBe(3);
    const p3 = paginate(rows, 3, 10);
    expect(p3.rows).toEqual([21, 22, 23, 24, 25]);
    expect(paginate(rows, 99, 10).page).toBe(3);
    expect(paginate(rows, 0, 10).page).toBe(1);
  });

  it("空集合仍回 1 頁;pageSize 無效時預設 10", () => {
    const empty = paginate([], 1, 10);
    expect(empty.totalPages).toBe(1);
    expect(empty.rows).toEqual([]);
    expect(paginate(rows, 1, 0).pageSize).toBe(10);
    expect(paginate(rows, 1, "x").pageSize).toBe(10);
  });
});

describe("countBy / sumBy / toEntries", () => {
  const rows = [
    { level: "高", score: 50 },
    { level: "高", score: 30 },
    { level: "", score: "not-a-number" },
    { level: null, score: 20 },
  ];

  it("countBy 空值歸入未分類;sumBy 忽略非數值;toEntries 保留鍵順序", () => {
    expect(countBy(rows, "level")).toEqual({ 高: 2, 未分類: 2 });
    expect(sumBy(rows, "score")).toBe(100);
    expect(toEntries({ a: 1, b: 2 })).toEqual([
      { label: "a", value: 1 },
      { label: "b", value: 2 },
    ]);
  });
});

describe("buildCsv", () => {
  it("含 BOM、雙引號跳脫、物件欄位定義(label/key)", () => {
    const csv = buildCsv(
      [{ name: '含"引號"', score: 9 }],
      [{ key: "name", label: "名稱" }, { key: "score" }],
    );
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).split("\n");
    expect(lines[0]).toBe('"名稱","score"');
    expect(lines[1]).toBe('"含""引號""","9"');
  });

  it("未給欄位時以第一列鍵推導;字串欄位直接當 key", () => {
    const csv = buildCsv([{ a: 1, b: 2 }]);
    expect(csv.slice(1).split("\n")[0]).toBe('"a","b"');
    const csv2 = buildCsv([{ a: 1 }], ["a"]);
    expect(csv2.slice(1).split("\n")[1]).toBe('"1"');
  });
});

describe("badgeClass / boolText / numberText / unique", () => {
  it("badgeClass 等級對應;預設 low", () => {
    expect(badgeClass("極高")).toBe("badge danger");
    expect(badgeClass("高")).toBe("badge high");
    expect(badgeClass("中")).toBe("badge medium");
    expect(badgeClass("低")).toBe("badge low");
    expect(badgeClass(undefined)).toBe("badge low");
  });

  it("boolText / numberText(千分位與 fallback)", () => {
    expect(boolText(true)).toBe("是");
    expect(boolText(0)).toBe("否");
    expect(numberText(43737)).toBe("43,737");
    expect(numberText(120, " 公尺")).toBe("120 公尺");
    expect(numberText("abc")).toBe("-");
  });

  it("unique 去重、排除空值、zh-Hant numeric 排序", () => {
    const rows = [{ d: "西屯區" }, { d: "北區" }, { d: "西屯區" }, { d: "" }, { d: null }];
    expect(unique(rows, "d")).toEqual(["北區", "西屯區"]);
  });
});
