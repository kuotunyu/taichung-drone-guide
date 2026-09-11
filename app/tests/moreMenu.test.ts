// 計畫 23(A11 / T29):「⋯」<details> 的 Escape。jsdom 沒有版面,鎖的是 open 狀態與焦點。
import { beforeEach, describe, expect, it } from "vitest";
import { bindDetailsEscape } from "../src/map/controllers/moreMenu.ts";

describe("bindDetailsEscape", () => {
  let details: HTMLDetailsElement;
  let summary: HTMLElement;
  let inner: HTMLButtonElement;

  beforeEach(() => {
    document.body.innerHTML =
      '<details class="map-toolbar__more"><summary tabindex="0">⋯</summary>' +
      '<div class="map-toolbar__menu"><button id="inner" type="button">重設視角</button></div></details>';
    details = document.querySelector("details")!;
    summary = details.querySelector("summary")!;
    inner = document.getElementById("inner") as HTMLButtonElement;
    bindDetailsEscape(details);
  });

  it("開著時按 Escape:關閉、焦點回 summary、事件不再冒泡", () => {
    details.open = true;
    inner.focus();
    let reachedDocument = false;
    document.addEventListener("keydown", () => (reachedDocument = true), { once: true });
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    inner.dispatchEvent(event);
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(summary);
    expect(event.defaultPrevented).toBe(true);
    expect(reachedDocument).toBe(false);
  });

  it("沒開著時 Escape 不做事,也不擋別人(搜尋框的 Escape 要能清下拉)", () => {
    let reachedDocument = false;
    document.addEventListener("keydown", () => (reachedDocument = true), { once: true });
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    summary.dispatchEvent(event);
    expect(details.open).toBe(false);
    expect(event.defaultPrevented).toBe(false);
    expect(reachedDocument).toBe(true);
  });

  it("其他按鍵不動它", () => {
    details.open = true;
    inner.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(details.open).toBe(true);
  });
});
