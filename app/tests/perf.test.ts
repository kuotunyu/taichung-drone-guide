import { afterEach, describe, expect, it, vi } from "vitest";
import { perfMark, perfMeasure } from "../src/core/perf.ts";

describe("perf 標記包裝", () => {
  afterEach(() => {
    performance.clearMarks();
    performance.clearMeasures();
  });

  it("標記加上 app: 前綴", () => {
    perfMark("init:start");
    expect(performance.getEntriesByName("app:init:start", "mark")).toHaveLength(1);
  });

  it("measure 以兩個標記為端點;缺標記時不拋錯", () => {
    perfMark("a");
    perfMark("b");
    perfMeasure("a-to-b", "a", "b");
    expect(performance.getEntriesByName("app:a-to-b", "measure")).toHaveLength(1);
    expect(() => perfMeasure("x", "nope", "b")).not.toThrow();
  });

  it("沒有 performance 物件時靜默", () => {
    const original = globalThis.performance;
    vi.stubGlobal("performance", undefined);
    expect(() => perfMark("x")).not.toThrow();
    vi.stubGlobal("performance", original);
  });
});
