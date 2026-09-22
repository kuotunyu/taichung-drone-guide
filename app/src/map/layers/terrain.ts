// 3D 地形(Phase A11)。legacy 完全沒有這個功能——SVG 地圖沒有「地形」的概念。
// 用 AWS 公開託管的 Terrarium 高程圖磚(免金鑰、無用量限制,Tilezen/Joerd 專案產出),
// 只在使用者主動切換時才載入,不影響預設 2D 體驗與首屏效能。
import type * as maplibregl from "maplibre-gl";

export const TERRAIN_SOURCE_ID = "terrain-dem";

const TERRARIUM_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export function addTerrainSource(map: maplibregl.Map): void {
  map.addSource(TERRAIN_SOURCE_ID, {
    type: "raster-dem",
    tiles: [TERRARIUM_TILES],
    tileSize: 256,
    encoding: "terrarium",
    maxzoom: 15,
    attribution:
      'Terrain © <a href="https://github.com/tilezen/joerd/blob/master/docs/data-sources.md" target="_blank" rel="noopener">Tilezen Joerd</a>',
  });
}

/** 開啟地形 + 天空 + 傾斜視角(和平山區等丘陵地形才看得出起伏)。 */
export function enableTerrain(map: maplibregl.Map): void {
  // source 改成按下 3D 才註冊:沒開 3D 就不該有地形 source,啟動路徑也少一個 source。
  // 重複按不會重複註冊。
  if (!map.getSource(TERRAIN_SOURCE_ID)) addTerrainSource(map);
  map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: 1.5 });
  map.setSky({
    "sky-color": "#88c6fc",
    "sky-horizon-blend": 0.5,
    "horizon-color": "#ffffff",
    "horizon-fog-blend": 0.5,
    "fog-color": "#dce8e8",
    "fog-ground-blend": 0.5,
  });
  if (map.getPitch() < 45) {
    map.easeTo({ pitch: 60, duration: 600 });
  }
}

/** 關閉地形,退回平面視角(圖磚無法取得時的優雅退化路徑,見 main.ts 的 error 監聽)。 */
export function disableTerrain(map: maplibregl.Map): void {
  map.setTerrain(null);
  if (map.getPitch() > 0) {
    map.easeTo({ pitch: 0, duration: 600 });
  }
}
