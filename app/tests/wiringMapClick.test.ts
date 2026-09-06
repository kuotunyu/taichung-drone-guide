// 單一 click handler 的接線。行為(誰是主選取、其餘怎麼排)在 clickResolver 測;
// 這裡驗的是接線本身:只查存在的圖層、沒命中就不動、其餘命中會插進面板、
// 面板上的按鈕能切換主選取。
import { describe, expect, it, vi } from "vitest";
import { wireMapClick } from "../src/map/wiring/mapClick.ts";

const IDS = {
  markers: "risk-points-circle",
  airspace: "caa-airspace-fill",
  zones: ["official-zones-fill"],
  districts: "districts-fill",
};

// 計畫 18 Task 3 起 ClickHit 帶 severity / specificity,由 dataIndex 提供。
// 這裡兩個都給嚴重度 0,靠 specificity 分先後:場域 1 < 空域 2,所以場域排前面。
const META = {
  zoneMeta: () => ({ severity: 0 as const, specificity: 1, center: [0, 0] as [number, number] }),
  airspaceMeta: () => ({ severity: 0 as const, specificity: 2, center: [0, 0] as [number, number] }),
};

function setup(features: unknown[], existing: string[] = [IDS.markers, IDS.airspace, ...IDS.zones, IDS.districts]) {
  const panel = document.createElement("div");
  document.body.innerHTML = "";
  document.body.appendChild(panel);
  let clickHandler: ((e: { point: unknown }) => void) | null = null;
  // rest 參數:讓 mock.calls[0][1].layers 有型別,又不留下未使用的具名參數。
  const queryRenderedFeatures = vi.fn((...args: [unknown, { layers: string[] }]) => {
    void args;
    return features;
  });
  const map = {
    on: vi.fn((type: string, handler: (e: { point: unknown }) => void) => {
      if (type === "click") clickHandler = handler;
    }),
    getLayer: vi.fn((id: string) => (existing.includes(id) ? {} : undefined)),
    queryRenderedFeatures,
  };
  const applyHit = vi.fn();
  wireMapClick({
    map: map as never,
    panel,
    layerIds: IDS,
    meta: META,
    applyHit,
    hitLabel: (hit) => `標籤:${hit.id}`,
  });
  return { panel, map, applyHit, queryRenderedFeatures, click: () => clickHandler!({ point: { x: 1, y: 2 } }) };
}

const feat = (layer: string, properties: Record<string, unknown>) => ({ layer: { id: layer }, properties });

describe("wireMapClick", () => {
  it("只把「真的存在」的圖層交給 queryRenderedFeatures(民航局圖層可能沒載入)", () => {
    const { click, queryRenderedFeatures } = setup([], [IDS.zones[0]!, IDS.districts]);
    click();
    expect(queryRenderedFeatures.mock.calls[0]?.[1]?.layers).toEqual([IDS.zones[0], IDS.districts]);
  });

  it("沒有任何命中就什麼都不做", () => {
    const { click, applyHit, panel } = setup([]);
    click();
    expect(applyHit).not.toHaveBeenCalled();
    expect(panel.innerHTML).toBe("");
  });

  it("只命中一項:套用主選取,不插「此點另有」", () => {
    const { click, applyHit, panel } = setup([feat(IDS.districts, { name: "西屯區" })]);
    click();
    expect(applyHit).toHaveBeenCalledWith(expect.objectContaining({ kind: "district", id: "西屯區" }));
    expect(panel.innerHTML).not.toContain("此點另有");
  });

  // 計畫 18 Task 3 起排序是「嚴重度 → bbox 面積小者優先」,不再是「民航局永遠贏」。
  // 這裡兩者同嚴重度,場域 specificity 1 < 空域 2,所以主選取變成場域。
  it("命中兩個法律範圍:主選取是面積小的那個,另一個列進「此點另有」", () => {
    const { click, applyHit, panel } = setup([
      feat(IDS.zones[0]!, { id: "臺鐵-臺中" }),
      feat(IDS.airspace, { name: "清泉崗紅區" }),
      feat(IDS.districts, { name: "清水區" }),
    ]);
    click();
    expect(applyHit).toHaveBeenCalledWith(expect.objectContaining({ kind: "zone", id: "臺鐵-臺中" }));
    expect(panel.innerHTML).toContain("此點另有 1 項");
    expect(panel.innerHTML).toContain("標籤:清泉崗紅區");
    // 行政區不列進清單(它每次都會命中,列了只是噪音)
    expect(panel.innerHTML).not.toContain("清水區");
  });

  it("面板上的按鈕用事件委派切換主選取", () => {
    const { click, applyHit, panel } = setup([
      feat(IDS.zones[0]!, { id: "臺鐵-臺中" }),
      feat(IDS.airspace, { name: "清泉崗紅區" }),
    ]);
    click();
    applyHit.mockClear();
    panel.querySelector<HTMLElement>("[data-map-hit]")!.click();
    expect(applyHit).toHaveBeenCalledWith(expect.objectContaining({ kind: "airspace", id: "清泉崗紅區" }));
  });

  it("點面板上非按鈕的地方不會誤觸", () => {
    const { click, applyHit, panel } = setup([feat(IDS.zones[0]!, { id: "中1" })]);
    click();
    applyHit.mockClear();
    panel.click();
    expect(applyHit).not.toHaveBeenCalled();
  });
});
