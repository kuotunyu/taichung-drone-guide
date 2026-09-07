// 圖層開關:base.css 早就有 .map-layer-toggles 樣式,接手前卻沒有對應 markup,
// 三層填色永遠全開。偏好存 localStorage(mapState.visibleLayers),缺席的鍵視為開啟
// ——新增圖層時舊使用者不會莫名少一層(教學標記例外,預設關,見下面 toggles)。
import { buildLayerTogglesHtml } from "../panel.ts";
import { DISTRICTS_FILL_LAYER_ID, DISTRICTS_LABEL_LAYER_ID, DISTRICTS_LINE_LAYER_ID } from "../layers/districts.ts";
import { OFFICIAL_ZONE_LAYER_IDS } from "../layers/officialZones.ts";
import { CAA_AIRSPACE_FILL_LAYER_ID, CAA_AIRSPACE_LINE_LAYER_ID } from "../layers/caaAirspace.ts";
import { MARKERS_LAYER_ID } from "../layers/markers.ts";

export const LAYER_GROUPS = {
  districts: [DISTRICTS_FILL_LAYER_ID, DISTRICTS_LINE_LAYER_ID, DISTRICTS_LABEL_LAYER_ID],
  official: [...OFFICIAL_ZONE_LAYER_IDS],
  caa: [CAA_AIRSPACE_FILL_LAYER_ID, CAA_AIRSPACE_LINE_LAYER_ID],
  markers: [MARKERS_LAYER_ID],
} as const;

export type LayerGroupKey = keyof typeof LAYER_GROUPS;

export interface LayerVisibilityMap {
  getLayer(id: string): unknown;
  setLayoutProperty(id: string, name: "visibility", value: "visible" | "none"): unknown;
}

export interface LayerToggleDeps {
  container: HTMLElement;
  caaAvailable: boolean;
  saved: Record<string, boolean>;
  persist(next: Record<string, boolean>): void;
}

export function createLayerToggleController(map: LayerVisibilityMap, deps: LayerToggleDeps): void {
  const preferences: Record<string, boolean> = { ...deps.saved };

  function apply(key: LayerGroupKey, visible: boolean): void {
    for (const layerId of LAYER_GROUPS[key]) {
      if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", visible ? "visible" : "none");
    }
  }

  const toggles = [
    { key: "districts", label: "行政區界", checked: preferences["districts"] !== false },
    { key: "official", label: "市府公告禁限區", checked: preferences["official"] !== false },
    {
      key: "caa",
      label: "民航局空域",
      checked: deps.caaAvailable ? preferences["caa"] !== false : false,
      disabled: !deps.caaAvailable,
      hint: deps.caaAvailable ? undefined : "未載入",
    },
    // 教學標記預設關(規格 §6):它不是法律範圍,20 個手繪示意點與 514 處官方公告混在
    // 同一張圖上會讓人以為它們同等權威。已存的使用者偏好照舊(=== true 讀得到)。
    { key: "markers", label: "風險標記(教學)", checked: preferences["markers"] === true },
  ] as const;

  deps.container.innerHTML = buildLayerTogglesHtml([...toggles]);
  for (const toggle of toggles) apply(toggle.key, toggle.checked);

  deps.container.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement | null;
    const key = input?.getAttribute("data-map-layer") as LayerGroupKey | null;
    if (!input || !key || !(key in LAYER_GROUPS)) return;
    apply(key, input.checked);
    preferences[key] = input.checked;
    deps.persist({ ...preferences });
  });
}
