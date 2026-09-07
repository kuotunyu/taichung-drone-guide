// 單一 click handler 的接線。排序規則在 clickResolver 測;這裡驗接線:只查存在的圖層、
// 沒命中就不動、命中交給 onHits(法律範圍與標記 + 行政區名)、清單的手風琴。
import { describe, expect, it, vi } from "vitest";
import { wireHitAccordion, wireMapClick } from "../src/map/wiring/mapClick.ts";

const IDS = {
  markers: "risk-points-circle",
  airspace: "caa-airspace-fill",
  // 兩個場域圖層:Task 8 起低 zoom 會改畫點,任一命中都算場域,兩個都要送進 query
  zones: ["official-zones-fill", "official-zones-dots"],
  districts: "districts-fill",
};

// 計畫 18 Task 3 起 ClickHit 帶 severity / specificity,由 dataIndex 提供。
// 這裡兩個都給嚴重度 0,靠 specificity 分先後:場域 1 < 空域 2,所以場域排前面。
const META = {
  zoneMeta: (id: string) =>
    id === "缺" ? null : { severity: 0 as const, specificity: 1, center: [0, 0] as [number, number] },
  airspaceMeta: () => ({ severity: 0 as const, specificity: 2, center: [0, 0] as [number, number] }),
};

const feat = (layer: string, properties: Record<string, unknown>) => ({ layer: { id: layer }, properties });

function setup(features: unknown[], existing: string[] = [IDS.markers, IDS.airspace, ...IDS.zones, IDS.districts]) {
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
  const onHits = vi.fn();
  wireMapClick({ map: map as never, layerIds: IDS, meta: META, onHits });
  return { onHits, queryRenderedFeatures, click: () => clickHandler!({ point: { x: 1, y: 2 } }) };
}

describe("wireMapClick", () => {
  it("只把「真的存在」的圖層交給 queryRenderedFeatures,場域的多個圖層都要在", () => {
    const { click, queryRenderedFeatures } = setup([], [IDS.zones[0]!, IDS.districts]);
    click();
    expect(queryRenderedFeatures.mock.calls[0]?.[1]?.layers).toEqual([IDS.zones[0], IDS.districts]);
  });

  it("沒有任何命中就不回呼", () => {
    const { click, onHits } = setup([]);
    click();
    expect(onHits).not.toHaveBeenCalled();
  });

  it("只命中行政區:hits 是空陣列、district 帶名字", () => {
    const { click, onHits } = setup([feat(IDS.districts, { name: "霧峰區" })]);
    click();
    expect(onHits).toHaveBeenCalledWith([], "霧峰區");
  });

  it("命中場域 + 空域 + 行政區:hits 已排序且不含行政區,district 另外給", () => {
    const { click, onHits } = setup([
      feat(IDS.districts, { name: "清水區" }),
      feat(IDS.airspace, { name: "清泉崗紅區" }),
      feat(IDS.zones[0]!, { id: "臺鐵-臺中" }),
    ]);
    click();
    const [hits, district] = onHits.mock.calls[0]!;
    expect(hits.map((h: { kind: string; id: string }) => `${h.kind}:${h.id}`)).toEqual([
      "zone:臺鐵-臺中",
      "airspace:清泉崗紅區",
    ]);
    expect(district).toBe("清水區");
  });
});

describe("wireHitAccordion", () => {
  function mount() {
    document.body.innerHTML = `
      <div id="c"><ol>
        <li><details class="hit" open data-hit="zone:中1"><summary>A</summary><div><details class="hit__source"><summary>官方原文</summary><p>x</p></details></div></details></li>
        <li><details class="hit" data-hit="airspace:紅區"><summary>B</summary><div>b</div></details></li>
      </ol></div>`;
    const onOpen = vi.fn();
    wireHitAccordion(document.getElementById("c")!, onOpen);
    const details = Array.from(document.querySelectorAll<HTMLDetailsElement>("details.hit"));
    return { onOpen, details };
  }

  it("點第二項的 summary:第一項收起、回呼第二項", () => {
    const { onOpen, details } = mount();
    details[1]!.querySelector("summary")!.click();
    expect(onOpen).toHaveBeenCalledWith("airspace", "紅區");
    expect(details[0]!.open).toBe(false);
  });

  it("點已展開項目的 summary(要收起)不回呼", () => {
    const { onOpen, details } = mount();
    details[0]!.querySelector("summary")!.click();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("點「官方原文」那個內層 details 不會觸發手風琴", () => {
    const { onOpen, details } = mount();
    details[0]!.querySelector(".hit__source summary")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onOpen).not.toHaveBeenCalled();
    expect(details[0]!.open).toBe(true);
  });
});
