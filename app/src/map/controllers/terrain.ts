// 3D 地形開關 + 圖磚失敗自動退回 2D。
// sourceId 是 MapLibre 在事件冒泡時附加的執行期欄位,型別定義沒有聲明,故以斷言讀取
// (見 node_modules/maplibre-gl/src/style/style.ts setEventedParent)。
import type * as maplibregl from "maplibre-gl";
import { TERRAIN_SOURCE_ID, disableTerrain, enableTerrain } from "../layers/terrain.ts";

export interface TerrainController {
  isEnabled(): boolean;
}

export function createTerrainController(map: maplibregl.Map, button: HTMLButtonElement): TerrainController {
  let enabled = false;

  function paint(): void {
    button.classList.toggle("active", enabled);
    button.setAttribute("aria-pressed", enabled ? "true" : "false");
  }

  button.addEventListener("click", () => {
    enabled = !enabled;
    if (enabled) enableTerrain(map);
    else disableTerrain(map);
    paint();
  });

  map.on("error", (event) => {
    const sourceId = (event as unknown as { sourceId?: string }).sourceId;
    if (sourceId === TERRAIN_SOURCE_ID && enabled) {
      console.warn("地形圖磚載入失敗,已自動退回 2D 視角。", (event as { error?: unknown }).error);
      enabled = false;
      disableTerrain(map);
      paint();
    }
  });

  paint();
  return { isEnabled: () => enabled };
}
