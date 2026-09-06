import { describe, expect, it, vi } from "vitest";
import { createLayerGate, waitForStyle } from "../src/map/wiring/lifecycle.ts";

describe("createLayerGate", () => {
  it("markReady 之前排隊、之後依序執行,再之後直接執行", () => {
    const gate = createLayerGate();
    const order: number[] = [];
    gate.whenReady(() => order.push(1));
    gate.whenReady(() => order.push(2));
    expect(order).toEqual([]);
    gate.markReady();
    expect(order).toEqual([1, 2]);
    gate.whenReady(() => order.push(3));
    expect(order).toEqual([1, 2, 3]);
  });

  it("markReady 只清空一次佇列,重複呼叫不會重跑舊動作", () => {
    const gate = createLayerGate();
    const task = vi.fn();
    gate.whenReady(task);
    gate.markReady();
    gate.markReady();
    expect(task).toHaveBeenCalledTimes(1);
  });
});

describe("waitForStyle", () => {
  it("style 已就緒:立刻 ready,不逾時", async () => {
    const map = { isStyleLoaded: () => true, once: vi.fn() };
    const { ready, timedOut } = waitForStyle(map, 50);
    await ready;
    expect(await timedOut).toBe(false);
    expect(map.once).not.toHaveBeenCalled();
  });

  it("style 之後才到:等 style.load,不逾時", async () => {
    let fire: (() => void) | null = null;
    const map = { isStyleLoaded: () => false, once: (_t: "style.load", h: () => void) => { fire = h; } };
    const { ready, timedOut } = waitForStyle(map, 1000);
    fire!();
    await ready;
    expect(await timedOut).toBe(false);
  });

  it("style 一直不來:逾時回 true,但 ready 仍然開著等它", async () => {
    let fire: (() => void) | null = null;
    const map = { isStyleLoaded: () => false, once: (_t: "style.load", h: () => void) => { fire = h; } };
    const { ready, timedOut } = waitForStyle(map, 10);
    expect(await timedOut).toBe(true);
    let resolved = false;
    void ready.then(() => { resolved = true; });
    expect(resolved).toBe(false);
    fire!();
    await ready;
    expect(resolved).toBe(true);
  });
});
