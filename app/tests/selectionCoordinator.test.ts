// 接手時「選一個就清另外兩個 + 面板 + localStorage」的規則分散在三個 on*Selected 與
// 視角/重設按鈕裡,還原優先序(標記 > 場域 > 行政區)是一串 if-else。這裡把它們釘住。
import { describe, expect, it, vi } from "vitest";
import { createSelectionCoordinator, type SelectionCoordinatorDeps } from "../src/map/selectionCoordinator.ts";

function layer() {
  return { select: vi.fn(), clear: vi.fn() };
}

function setup(overrides: Partial<SelectionCoordinatorDeps> = {}) {
  const layers = { district: layer(), point: layer(), zone: layer(), airspace: layer() };
  const setPanel = vi.fn();
  const persist = vi.fn();
  const onDistrictChosen = vi.fn();
  const coordinator = createSelectionCoordinator({
    layers,
    render: {
      district: (name) => (name === "西屯區" ? { kind: "content" as const, title: "西屯區", body: "<p>西屯</p>" } : null),
      point: (id) => (id === "map-001" ? { kind: "content" as const, title: "清泉崗", body: "<p>清泉崗標記</p>" } : null),
      zone: (id) => (id === "中1" ? { kind: "content" as const, title: "中1", body: "<p>歌劇院</p>" } : null),
      airspace: (name) => (name === "紅區A" ? { kind: "content" as const, title: "紅區A", body: "<p>紅區</p>" } : null),
      hits: (hits, district) => ({
        kind: "content" as const,
        title: hits[0]!.id,
        subtitle: district,
        body: `<ol>${hits.length}</ol>`,
      }),
      outside: () => ({
        kind: "content" as const,
        title: "不在臺中市範圍",
        subtitle: "超出本工具收錄範圍",
        body: "<p>市界外</p>",
      }),
      none: () => ({ kind: "empty" as const }),
    },
    setPanel,
    persist,
    onDistrictChosen,
    ...overrides,
  });
  return { coordinator, layers, setPanel, persist, onDistrictChosen };
}

describe("selectionCoordinator", () => {
  it("選行政區:清標記與場域、寫面板、標記為自訂視角、持久化", () => {
    const { coordinator, layers, setPanel, persist, onDistrictChosen } = setup();
    coordinator.selectDistrict("西屯區");
    expect(layers.point.clear).toHaveBeenCalled();
    expect(layers.zone.clear).toHaveBeenCalled();
    expect(layers.district.clear).not.toHaveBeenCalled();
    expect(setPanel).toHaveBeenCalledWith({ kind: "content", title: "西屯區", body: "<p>西屯</p>" });
    expect(onDistrictChosen).toHaveBeenCalledWith("西屯區");
    expect(persist).toHaveBeenCalledWith({
      selectedDistrict: "西屯區",
      selectedPointId: null,
      selectedZoneId: null,
      view: "custom",
    });
  });

  it("選標記與場域:各自清另外兩層並持久化正確欄位", () => {
    const { coordinator, layers, persist } = setup();
    coordinator.selectPoint("map-001");
    expect(layers.district.clear).toHaveBeenCalled();
    expect(layers.zone.clear).toHaveBeenCalled();
    expect(persist).toHaveBeenLastCalledWith({
      selectedPointId: "map-001",
      selectedDistrict: "",
      selectedZoneId: null,
    });
    coordinator.selectZone("中1");
    expect(persist).toHaveBeenLastCalledWith({
      selectedZoneId: "中1",
      selectedDistrict: "",
      selectedPointId: null,
    });
  });

  it("persist=false 時不寫 localStorage(還原時用)", () => {
    const { coordinator, persist } = setup();
    coordinator.selectZone("中1", false);
    expect(persist).not.toHaveBeenCalled();
  });

  it("查無的 id:不動面板、不持久化", () => {
    const { coordinator, setPanel, persist } = setup();
    coordinator.selectZone("中999");
    expect(setPanel).not.toHaveBeenCalled();
    expect(persist).not.toHaveBeenCalled();
  });

  it("民航局空域:清三層、寫面板,但不持久化(與接手時行為一致)", () => {
    const { coordinator, layers, setPanel, persist } = setup();
    coordinator.selectAirspace("紅區A");
    expect(layers.district.clear).toHaveBeenCalled();
    expect(layers.point.clear).toHaveBeenCalled();
    expect(layers.zone.clear).toHaveBeenCalled();
    expect(setPanel).toHaveBeenCalledWith({ kind: "content", title: "紅區A", body: "<p>紅區</p>" });
    expect(persist).not.toHaveBeenCalled();
  });

  it("clearAll:清三層 + 面板回 none,不持久化(由呼叫端決定要存什麼)", () => {
    const { coordinator, layers, setPanel, persist } = setup();
    coordinator.clearAll();
    expect(layers.district.clear).toHaveBeenCalled();
    expect(setPanel).toHaveBeenCalledWith({ kind: "empty" });
    expect(persist).not.toHaveBeenCalled();
  });

  it("restore 優先序:標記 > 場域 > 行政區 > none,且以 fly:false 選取、不持久化", () => {
    const a = setup();
    a.coordinator.restore({ selectedPointId: "map-001", selectedZoneId: "中1", selectedDistrict: "西屯區" });
    expect(a.layers.point.select).toHaveBeenCalledWith("map-001", { fly: false });
    expect(a.layers.zone.select).not.toHaveBeenCalled();
    expect(a.setPanel).toHaveBeenLastCalledWith({ kind: "content", title: "清泉崗", body: "<p>清泉崗標記</p>" });
    expect(a.persist).not.toHaveBeenCalled();

    const b = setup();
    b.coordinator.restore({ selectedPointId: null, selectedZoneId: "中1", selectedDistrict: "西屯區" });
    expect(b.layers.zone.select).toHaveBeenCalledWith("中1", { fly: false });
    expect(b.setPanel).toHaveBeenLastCalledWith({ kind: "content", title: "中1", body: "<p>歌劇院</p>" });

    const c = setup();
    c.coordinator.restore({ selectedPointId: null, selectedZoneId: null, selectedDistrict: "" });
    expect(c.setPanel).toHaveBeenLastCalledWith({ kind: "empty" });
  });
});

describe("showHits(計畫 18:一次點擊列出全部命中)", () => {
  const zoneFirst = [
    { kind: "zone" as const, id: "中509", severity: 0 as const, specificity: 0.2 },
    { kind: "airspace" as const, id: "黃區", severity: 3 as const, specificity: 480 },
  ];
  it("清三層 + 高亮第一項(不飛)+ 寫面板(標題 = 第一項、副標 = 行政區)+ 持久化第一項", () => {
    const { coordinator, layers, setPanel, persist } = setup();
    coordinator.showHits(zoneFirst, "西屯區");
    expect(layers.district.clear).toHaveBeenCalled();
    expect(layers.airspace.clear).toHaveBeenCalled();
    expect(layers.zone.select).toHaveBeenCalledWith("中509", { fly: false });
    expect(layers.airspace.select).not.toHaveBeenCalled();
    expect(setPanel).toHaveBeenCalledWith({ kind: "content", title: "中509", subtitle: "西屯區", body: "<ol>2</ol>" });
    expect(persist).toHaveBeenCalledWith({ selectedDistrict: "", selectedPointId: null, selectedZoneId: "中509" });
  });
  it("第一項是民航局空域:高亮空域層、不持久化任何選取(空域不進 localStorage)", () => {
    const { coordinator, layers, persist } = setup();
    coordinator.showHits([zoneFirst[1]!, zoneFirst[0]!], null);
    expect(layers.airspace.select).toHaveBeenCalledWith("黃區", { fly: false });
    expect(persist).toHaveBeenCalledWith({ selectedDistrict: "", selectedPointId: null, selectedZoneId: null });
  });
  it("空陣列什麼都不做", () => {
    const { coordinator, setPanel } = setup();
    coordinator.showHits([], "西屯區");
    expect(setPanel).not.toHaveBeenCalled();
  });

  // 計畫 25 Task 2(02 文件 W02):點市界外不是「還沒查」,也不該殘留上一次的選取
  it("showOutside:四個圖層的選取都清掉、面板換成市界外內容、持久化把選取清空", () => {
    const { coordinator, layers, setPanel, persist } = setup();
    coordinator.selectZone("中1");
    setPanel.mockClear();
    persist.mockClear();
    coordinator.showOutside();
    expect(layers.district.clear).toHaveBeenCalled();
    expect(layers.point.clear).toHaveBeenCalled();
    expect(layers.zone.clear).toHaveBeenCalled();
    expect(layers.airspace.clear).toHaveBeenCalled();
    expect(setPanel).toHaveBeenCalledWith({
      kind: "content",
      title: "不在臺中市範圍",
      subtitle: "超出本工具收錄範圍",
      body: "<p>市界外</p>",
    });
    expect(persist).toHaveBeenCalledWith({ selectedDistrict: "", selectedPointId: null, selectedZoneId: null });
  });
});
