// 地圖 localStorage 持久化。legacy 用 SVG viewBox 像素座標存視角(taichung-drone-map,
// 無版本欄位);MapLibre 用真實經緯度 center/zoom,兩者不可轉換,故採 PROJECT_RECOVERY_PLAN
// (已歸檔為 docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md)
// §3.3 的版本升級策略:偵測到舊格式(無 v 欄位)一律丟棄 viewport、退回預設視角,
// 不嘗試猜測映射(寧可明確重置,不要用錯誤假設產生誤導性視角)。
import { getStorage, setStorage } from "../core/utils.ts";
import type { ViewKey } from "./views.ts";

const STORAGE_KEY = "taichung-drone-map";
const CURRENT_VERSION = 2;

export interface MapStateV2 {
  v: 2;
  /** 最近一次點擊的預設視角;手動平移/縮放後變為 "custom"。 */
  view: ViewKey | "custom";
  selectedDistrict: string;
  /** 手動調整過相機時記錄實際位置;未調整過則為 null(以 view 對應 bounds 為準)。 */
  center: [number, number] | null;
  zoom: number | null;
  /** A6:目前選取的風險標記 id(map-001 等);未選取為 null。 */
  selectedPointId: string | null;
  /** A6:風險標記等級篩選(all/極高/高/中)。 */
  queryLevel: string;
  /** A7:目前選取的官方場域 id(中1 等);未選取為 null。 */
  selectedZoneId: string | null;
  /**
   * 圖層顯示偏好(districts / official / caa / markers)。
   * 缺席的鍵一律視為開啟——新增圖層時舊使用者不會莫名少一層。
   */
  visibleLayers: Record<string, boolean>;
  /** 計畫 18:圖層浮窗是否展開。optional,缺席 = 收合;不升版。 */
  layersOpen?: boolean;
}

function defaultState(): MapStateV2 {
  return {
    v: 2,
    view: "all",
    selectedDistrict: "",
    center: null,
    zoom: null,
    selectedPointId: null,
    queryLevel: "all",
    selectedZoneId: null,
    visibleLayers: {},
  };
}

export function loadMapState(): MapStateV2 {
  const raw = getStorage<Partial<MapStateV2> | Record<string, unknown> | null>(STORAGE_KEY, null);
  if (raw && (raw as { v?: number }).v === CURRENT_VERSION) {
    return { ...defaultState(), ...raw } as MapStateV2;
  }
  // 無 v 欄位(legacy 舊格式)或全新使用者:回退預設值,不嘗試轉換 legacy viewport。
  return defaultState();
}

export function saveMapState(state: MapStateV2): void {
  setStorage(STORAGE_KEY, state);
}
