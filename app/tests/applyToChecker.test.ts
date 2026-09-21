import { describe, expect, it, vi } from "vitest";
import { bindApplyToChecker } from "../src/map/controllers/applyToChecker.ts";

const index = {
  district: vi.fn(),
  point: (id: string) => (id === "map-001" ? { id, title: "清泉崗", district: "清水區" } : undefined),
  zone: (id: string) => (id === "中1" ? { id, name: "歌劇院", district: "西屯區" } : undefined),
  airspace: vi.fn(),
} as never;

function mount() {
  document.body.innerHTML =
    '<div id="p"><button data-apply-map-district="西屯區">A</button>' +
    '<button data-apply-map-point="map-001">B</button>' +
    '<button data-apply-map-zone="中1">C</button>' +
    '<button data-apply-map-zone="中999">D</button>' +
    '<button data-apply-map-query>E</button></div>';
  const deps = {
    panel: document.getElementById("p")!,
    index,
    onDistrict: vi.fn(),
    onPoint: vi.fn(),
    onZone: vi.fn(),
    onQuery: vi.fn(),
  };
  bindApplyToChecker(deps);
  return deps;
}

describe("bindApplyToChecker", () => {
  it("三種按鈕各自分流,並把按鈕文字改成已帶入", () => {
    const deps = mount();
    const [a, b, c] = Array.from(document.querySelectorAll("button"));
    a!.click();
    expect(deps.onDistrict).toHaveBeenCalledWith("西屯區");
    expect(a!.textContent).toBe("已帶入檢查器");
    b!.click();
    expect(deps.onPoint).toHaveBeenCalledWith(expect.objectContaining({ id: "map-001" }));
    c!.click();
    expect(deps.onZone).toHaveBeenCalledWith(expect.objectContaining({ id: "中1" }));
  });

  it("查無的場域 id:不回呼、不改文字", () => {
    const deps = mount();
    const d = document.querySelectorAll("button")[3]!;
    d.click();
    expect(deps.onZone).not.toHaveBeenCalled();
    expect(d.textContent).toBe("D");
  });

  it("點位查詢按鈕只觸發一次完整查詢帶入", () => {
    const deps = mount();
    const query = document.querySelector<HTMLElement>("[data-apply-map-query]")!;
    query.click();
    expect(deps.onQuery).toHaveBeenCalledTimes(1);
    expect(query.textContent).toBe("已帶入檢查器");
    expect(deps.onZone).not.toHaveBeenCalled();
  });
});
