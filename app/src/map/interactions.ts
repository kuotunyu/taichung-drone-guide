// 地圖互動:點行政區/風險標記/官方場域 → feature-state 高亮 + 呼叫外部回呼(同步側欄/風險檢查器/持久化)。
// 取代 legacy selectMapDistrict()/selectMapPoint() 與各自的事件委派(closest("[data-map-*]"))。
import type * as maplibregl from "maplibre-gl";
import type {
  CaaAirspaceFeature,
  DistrictFeature,
  OfficialZoneFeature,
  RiskPointFeature,
} from "../data/schema.ts";
import { CAA_AIRSPACE_SOURCE_ID } from "./layers/caaAirspace.ts";
import { DISTRICTS_FILL_LAYER_ID } from "./layers/districts.ts";
import { MARKERS_LAYER_ID } from "./layers/markers.ts";
import {
  OFFICIAL_ZONES_DOTS_LAYER_ID,
  OFFICIAL_ZONES_DOTS_SOURCE_ID,
  OFFICIAL_ZONES_FILL_LAYER_ID,
  OFFICIAL_ZONES_LARGE_FILL_LAYER_ID,
  OFFICIAL_ZONES_SOURCE_ID,
} from "./layers/officialZones.ts";
import { computeDistrictBounds, computeGeometryBounds } from "./views.ts";

export type DistrictSelectHandler = (name: string) => void;
export type MarkerSelectHandler = (id: string) => void;
export type ZoneSelectHandler = (id: string) => void;

interface DistrictSelectionController {
  select(name: string, options?: { fly?: boolean }): void;
  clear(): void;
}

/** 行政區/標記共用的 hover feature-state 綁定(mousemove 設 hover:true,mouseleave 清除)。 */
function bindHoverHighlight(map: maplibregl.Map, sourceId: string, layerId: string): void {
  let hoveredId: string | number | null = null;

  map.on("mousemove", layerId, (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    const id = feature.id;
    if (id === hoveredId) return;
    if (hoveredId !== null) map.setFeatureState({ source: sourceId, id: hoveredId }, { hover: false });
    hoveredId = id ?? null;
    if (hoveredId !== null) map.setFeatureState({ source: sourceId, id: hoveredId }, { hover: true });
    map.getCanvas().style.cursor = "pointer";
  });

  map.on("mouseleave", layerId, () => {
    if (hoveredId !== null) {
      map.setFeatureState({ source: sourceId, id: hoveredId }, { hover: false });
      hoveredId = null;
    }
    map.getCanvas().style.cursor = "";
  });
}

/** 建立可程式化呼叫的選取控制器(map click 與外部觸發——如 URL 還原、下拉選單——共用同一份邏輯)。 */
export function createDistrictSelection(
  map: maplibregl.Map,
  districts: DistrictFeature[],
): DistrictSelectionController {
  let selectedCode: string | null = null;

  function setFeatureState(code: string, state: Partial<{ hover: boolean; selected: boolean }>): void {
    map.setFeatureState({ source: "districts", id: code }, state);
  }

  return {
    select(name, options = { fly: true }) {
      const feature = districts.find((f) => f.properties.name === name);
      if (!feature) return;
      if (selectedCode) setFeatureState(selectedCode, { selected: false });
      selectedCode = feature.properties.code;
      setFeatureState(selectedCode, { selected: true });
      if (options.fly !== false) {
        const bounds = computeDistrictBounds(districts, name);
        if (bounds) map.fitBounds(bounds, { padding: 32, duration: 600 });
      }
    },
    clear() {
      if (selectedCode) setFeatureState(selectedCode, { selected: false });
      selectedCode = null;
    },
  };
}

export function bindDistrictClickAndHover(
  map: maplibregl.Map,
  selection: DistrictSelectionController,
  onSelect: DistrictSelectHandler,
): void {
  bindHoverHighlight(map, "districts", DISTRICTS_FILL_LAYER_ID);

  map.on("click", DISTRICTS_FILL_LAYER_ID, (event) => {
    const feature = event.features?.[0];
    const name = feature?.properties?.["name"] as string | undefined;
    if (!name) return;
    selection.select(name);
    onSelect(name);
  });
}

// ---- 風險標記(A6)----

interface MarkerSelectionController {
  select(id: string, options?: { fly?: boolean }): void;
  clear(): void;
}

/** 建立風險標記選取控制器:與行政區選取邏輯類似,但用 flyTo(單點)取代 fitBounds(多邊形範圍)。 */
export function createMarkerSelection(
  map: maplibregl.Map,
  points: RiskPointFeature[],
): MarkerSelectionController {
  let selectedId: string | null = null;

  function setFeatureState(id: string, state: Partial<{ hover: boolean; selected: boolean }>): void {
    map.setFeatureState({ source: "risk-points", id }, state);
  }

  return {
    select(id, options = { fly: true }) {
      const feature = points.find((f) => f.properties.id === id);
      if (!feature) return;
      if (selectedId) setFeatureState(selectedId, { selected: false });
      selectedId = id;
      setFeatureState(selectedId, { selected: true });
      if (options.fly !== false) {
        const [lon, lat] = feature.geometry.coordinates;
        map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 11), duration: 600 });
      }
    },
    clear() {
      if (selectedId) setFeatureState(selectedId, { selected: false });
      selectedId = null;
    },
  };
}

export function bindMarkerClickAndHover(
  map: maplibregl.Map,
  selection: MarkerSelectionController,
  onSelect: MarkerSelectHandler,
): void {
  bindHoverHighlight(map, "risk-points", MARKERS_LAYER_ID);

  map.on("click", MARKERS_LAYER_ID, (event) => {
    const feature = event.features?.[0];
    const id = feature?.properties?.["id"] as string | undefined;
    if (!id) return;
    selection.select(id, { fly: false }); // 點擊時不強制飛行,避免打斷使用者當下視角
    onSelect(id);
  });
}

// ---- 官方場域(A7)----

interface ZoneSelectionController {
  select(id: string, options?: { fly?: boolean }): void;
  clear(): void;
}

/** 官方場域選取控制器:幾何是面(小至公園、大至跨區高速公路走廊),故用 fitBounds(同行政區),
 * 不用 flyTo 單點(會讓大範圍場域看起來只飛到左上角頂點)。 */
export function createOfficialZoneSelection(
  map: maplibregl.Map,
  zones: OfficialZoneFeature[],
  /** 同一個場域在低 zoom 另有 centroid 點層(計畫 18):selected 要兩邊都設,否則點不會亮 */
  extraSources: string[] = [],
): ZoneSelectionController {
  let selectedId: string | null = null;
  const sources = [OFFICIAL_ZONES_SOURCE_ID, ...extraSources];

  function setFeatureState(id: string, state: Partial<{ hover: boolean; selected: boolean }>): void {
    for (const source of sources) map.setFeatureState({ source, id }, state);
  }

  return {
    select(id, options = { fly: true }) {
      const feature = zones.find((f) => f.properties.id === id);
      if (!feature) return;
      if (selectedId) setFeatureState(selectedId, { selected: false });
      selectedId = id;
      setFeatureState(selectedId, { selected: true });
      if (options.fly !== false) {
        const bounds = computeGeometryBounds(feature.geometry);
        if (bounds) map.fitBounds(bounds, { padding: 32, duration: 600 });
      }
    },
    clear() {
      if (selectedId) setFeatureState(selectedId, { selected: false });
      selectedId = null;
    },
  };
}

/**
 * 行政區/官方場域/風險標記三個面積互相重疊的圖層(整個台中都被行政區覆蓋,場域與標記
 * 疊在行政區之上,標記又常落在場域內——如清泉崗機場)。MapLibre 對每個 `on('click', layerId, …)`
 * 各自獨立判斷命中,同一次點擊可能三個都觸發。刻意依「標記(最具體)> 官方場域 > 行政區(最籠統)」
 * 優先序註冊——見 main.ts 的呼叫順序註解——讓最後註冊、最具體的 selection 覆寫面板內容,
 * 不做 queryRenderedFeatures 手動排序(對三層都各自獨立 clear() 對方已經足夠正確且更簡單)。
 */
export function bindOfficialZoneClickAndHover(
  map: maplibregl.Map,
  selection: ZoneSelectionController,
  onSelect: ZoneSelectHandler,
): void {
  bindHoverHighlight(map, OFFICIAL_ZONES_SOURCE_ID, OFFICIAL_ZONES_FILL_LAYER_ID);

  map.on("click", OFFICIAL_ZONES_FILL_LAYER_ID, (event) => {
    const feature = event.features?.[0];
    const id = feature?.properties?.["id"] as string | undefined;
    if (!id) return;
    selection.select(id, { fly: false }); // 點擊時不強制飛行,理由同風險標記
    onSelect(id);
  });
}

// ---- 民航局空域的選取(計畫 18)----
// 清單第一項或使用者展開的那一項要在地圖上高亮;民航局層之前沒有 selection controller,
// feature-state selected 從來沒被設過(caaAirspace.ts 的 paint 一直有讀它)。

interface AirspaceSelectionController {
  select(name: string, options?: { fly?: boolean }): void;
  clear(): void;
}

export function createAirspaceSelection(
  map: maplibregl.Map,
  features: CaaAirspaceFeature[],
): AirspaceSelectionController {
  let selectedName: string | null = null;

  function setFeatureState(name: string, state: Partial<{ selected: boolean }>): void {
    map.setFeatureState({ source: CAA_AIRSPACE_SOURCE_ID, id: name }, state);
  }

  return {
    select(name, options = { fly: true }) {
      const feature = features.find((f) => f.properties.name === name);
      if (!feature) return;
      if (selectedName) setFeatureState(selectedName, { selected: false });
      selectedName = name;
      setFeatureState(name, { selected: true });
      if (options.fly !== false) {
        const bounds = computeGeometryBounds(feature.geometry);
        if (bounds) map.fitBounds(bounds, { padding: 32, duration: 600 });
      }
    },
    clear() {
      if (selectedName) setFeatureState(selectedName, { selected: false });
      selectedName = null;
    },
  };
}

// ---- 民航局空域圖層 ----
// 計畫 18 起清單會高亮空域(見上面的 createAirspaceSelection);這裡只剩 hover 與
// 計畫 12 之前的 click 契約。
// 註冊順序刻意最後:它與市府圖層在清泉崗一帶重疊,罰則高一個量級,應由它覆寫面板內容。

export function bindCaaAirspaceClick(
  map: maplibregl.Map,
  layerId: string,
  onSelect: (name: string) => void,
): void {
  map.on("click", layerId, (event) => {
    const name = event.features?.[0]?.properties?.["name"] as string | undefined;
    if (name) onSelect(name);
  });
  map.on("mouseenter", layerId, () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", layerId, () => {
    map.getCanvas().style.cursor = "";
  });
}

// ---- 只綁 hover 的版本 ----
// 計畫 12 起 click 改由 main.ts 的單一 resolver 處理(一次點擊要看到全部命中,
// 不能被註冊順序吃掉);hover 高亮仍是 per-layer,這裡匯出給它用。
// 上面的 bind*ClickAndHover 保留不動:單元測試還在驗它們的行為契約。
export function bindDistrictHover(map: maplibregl.Map): void {
  bindHoverHighlight(map, "districts", DISTRICTS_FILL_LAYER_ID);
}

export function bindMarkerHover(map: maplibregl.Map): void {
  bindHoverHighlight(map, "risk-points", MARKERS_LAYER_ID);
}

export function bindOfficialZoneHover(map: maplibregl.Map): void {
  // 三個可命中的層各綁一次(計畫 18):zoom >= 12 的 fill、低 zoom 的大場域 fill、
  // 低 zoom 的 centroid 點。少綁一個就會有「某些縮放層級 hover 沒反應」的死角。
  bindHoverHighlight(map, OFFICIAL_ZONES_SOURCE_ID, OFFICIAL_ZONES_FILL_LAYER_ID);
  bindHoverHighlight(map, OFFICIAL_ZONES_SOURCE_ID, OFFICIAL_ZONES_LARGE_FILL_LAYER_ID);
  bindHoverHighlight(map, OFFICIAL_ZONES_DOTS_SOURCE_ID, OFFICIAL_ZONES_DOTS_LAYER_ID);
}

export function bindCaaAirspaceHover(map: maplibregl.Map, layerId: string): void {
  map.on("mouseenter", layerId, () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", layerId, () => {
    map.getCanvas().style.cursor = "";
  });
}
