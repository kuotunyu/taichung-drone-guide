// 地圖上「選取」的協調規則:行政區 / 風險標記 / 官方場域 / 民航局空域四者互斥,
// 選一個就清其他,面板顯示對應內容,並決定 localStorage 要記什麼。
// 還原優先序與點擊優先序一致(標記 > 場域 > 行政區),理由見 interactions.ts
// bindOfficialZoneClickAndHover 的註解。
//
// 接手時這些規則散在三個 on*Selected、視角/重設按鈕、搜尋、以及還原用的 if-else 鏈裡,
// 「選一個要清哪兩個」重複寫了五次,任何一處漏改就會留下不一致的選取狀態。
import type { ClickHit } from "./clickResolver.ts";
import type { MapStateV2 } from "./mapState.ts";

export interface SelectionLayer {
  select(id: string, options?: { fly: boolean }): void;
  clear(): void;
}

/** 面板內容:標題進側欄 head、body 進側欄 body;empty 代表回到「尚未選取」的預設狀態。
 *  計畫 18 起面板不再是「一整段 innerHTML」——那會把 head / foot 一起清掉(規格 §13.2)。 */
export type PanelContent =
  | { kind: "empty" }
  | { kind: "content"; title: string; subtitle?: string | null; body: string };

export interface SelectionRenderers {
  /** 回 null 代表查無此 id,協調器不動面板、不持久化 */
  district(name: string): PanelContent | null;
  point(id: string): PanelContent | null;
  zone(id: string): PanelContent | null;
  airspace(name: string): PanelContent | null;
  /** 一次點擊的全部命中(已排序、不含行政區);回 null 代表全部查不到 */
  hits(hits: ClickHit[], district: string | null): PanelContent | null;
  /** 點在臺中市界外:不是「還沒查」,要說清楚超出收錄範圍(計畫 25,02 文件 W02) */
  outside(): PanelContent;
  none(): PanelContent;
}

export interface SelectionCoordinatorDeps {
  layers: {
    district: SelectionLayer;
    point: SelectionLayer;
    zone: SelectionLayer;
    /** 民航局空域圖層沒載入時整個不存在(規則 5) */
    airspace?: SelectionLayer;
  };
  render: SelectionRenderers;
  setPanel(content: PanelContent): void;
  persist(patch: Partial<MapStateV2>): void;
  /** 選行政區的額外副作用(視角標為自訂、同步風險檢查器的行政區欄位) */
  onDistrictChosen?(name: string): void;
}

export interface SelectionCoordinator {
  selectDistrict(name: string, persist?: boolean): void;
  selectPoint(id: string, persist?: boolean): void;
  selectZone(id: string, persist?: boolean): void;
  selectAirspace(name: string): void;
  showHits(hits: ClickHit[], district: string | null): void;
  /** 點在市界外:清掉舊選取,面板換成「超出收錄範圍」(手機會因此自動半開) */
  showOutside(): void;
  clearAll(): void;
  restore(saved: Pick<MapStateV2, "selectedPointId" | "selectedZoneId" | "selectedDistrict">): void;
}

export function createSelectionCoordinator(deps: SelectionCoordinatorDeps): SelectionCoordinator {
  const { layers, render, setPanel, persist } = deps;

  function selectDistrict(name: string, shouldPersist = true): void {
    layers.point.clear();
    layers.zone.clear();
    layers.airspace?.clear();
    const html = render.district(name);
    if (html === null) return;
    setPanel(html);
    deps.onDistrictChosen?.(name);
    if (shouldPersist) {
      persist({ selectedDistrict: name, selectedPointId: null, selectedZoneId: null, view: "custom" });
    }
  }

  function selectPoint(id: string, shouldPersist = true): void {
    layers.district.clear();
    layers.zone.clear();
    layers.airspace?.clear();
    const html = render.point(id);
    if (html === null) return;
    setPanel(html);
    if (shouldPersist) persist({ selectedPointId: id, selectedDistrict: "", selectedZoneId: null });
  }

  function selectZone(id: string, shouldPersist = true): void {
    layers.district.clear();
    layers.point.clear();
    layers.airspace?.clear();
    const html = render.zone(id);
    if (html === null) return;
    setPanel(html);
    if (shouldPersist) persist({ selectedZoneId: id, selectedDistrict: "", selectedPointId: null });
  }

  // 民航局空域不進 localStorage:它不是市府公告清單的一員,mapState 也沒有對應欄位。
  // 重新整理後回到無選取狀態,與接手時的行為一致。
  function selectAirspace(name: string): void {
    const html = render.airspace(name);
    if (html === null) return;
    layers.district.clear();
    layers.point.clear();
    layers.zone.clear();
    layers.airspace?.select(name, { fly: false });
    setPanel(html);
  }

  /** 一次點擊的全部命中(已排序、不含行政區):高亮第一項、面板整個列出來。 */
  function showHits(hits: ClickHit[], district: string | null): void {
    const first = hits[0];
    if (!first) return;
    const content = render.hits(hits, district);
    if (content === null) return;
    layers.district.clear();
    layers.point.clear();
    layers.zone.clear();
    layers.airspace?.clear();
    if (first.kind === "zone") layers.zone.select(first.id, { fly: false });
    else if (first.kind === "marker") layers.point.select(first.id, { fly: false });
    else if (first.kind === "airspace") layers.airspace?.select(first.id, { fly: false });
    setPanel(content);
    // 民航局空域不進 localStorage(mapState 沒有欄位),第一項是它就只清舊選取
    persist({
      selectedDistrict: "",
      selectedPointId: first.kind === "marker" ? first.id : null,
      selectedZoneId: first.kind === "zone" ? first.id : null,
    });
  }

  function showOutside(): void {
    layers.district.clear();
    layers.point.clear();
    layers.zone.clear();
    layers.airspace?.clear();
    setPanel(render.outside());
    // 市界外不是一個可以記住的選取;殘留舊 id 會讓重新整理後跑出無關的舊面板
    persist({ selectedDistrict: "", selectedPointId: null, selectedZoneId: null });
  }

  function clearAll(): void {
    layers.district.clear();
    layers.point.clear();
    layers.zone.clear();
    layers.airspace?.clear();
    setPanel(render.none());
  }

  function restore(
    saved: Pick<MapStateV2, "selectedPointId" | "selectedZoneId" | "selectedDistrict">,
  ): void {
    if (saved.selectedPointId) {
      layers.point.select(saved.selectedPointId, { fly: false });
      selectPoint(saved.selectedPointId, false);
    } else if (saved.selectedZoneId) {
      layers.zone.select(saved.selectedZoneId, { fly: false });
      selectZone(saved.selectedZoneId, false);
    } else if (saved.selectedDistrict) {
      layers.district.select(saved.selectedDistrict, { fly: false });
      selectDistrict(saved.selectedDistrict, false);
    } else {
      setPanel(render.none());
    }
  }

  return { selectDistrict, selectPoint, selectZone, selectAirspace, showHits, showOutside, clearAll, restore };
}
