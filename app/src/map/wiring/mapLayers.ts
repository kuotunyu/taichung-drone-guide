// 把五個圖層加上去,並回傳「主題換了要重繪」的函式。從 main.ts 抽出(計畫 14)。
// 只有在底圖 style 就緒之後才能呼叫——MapLibre 的 addSource/addLayer 需要樣式已解析。
import type * as maplibregl from "maplibre-gl";
import type {
  CaaAirspaceCollection,
  DistrictCollection,
  OfficialZoneCollection,
  RiskPointCollection,
} from "../../data/schema.ts";
import { addCaaAirspaceLayers } from "../layers/caaAirspace.ts";
import { addDistrictsLayers } from "../layers/districts.ts";
import { addGpsMarkerLayer } from "../layers/gpsMarker.ts";
import { addMarkersLayer } from "../layers/markers.ts";
import { addOfficialZonesLayers } from "../layers/officialZones.ts";
import { repaintAllLayers } from "../layers/repaint.ts";
import { paletteFor, type MapTheme } from "../palette.ts";

export interface MapLayersDeps {
  districts: DistrictCollection;
  zones: OfficialZoneCollection;
  points: RiskPointCollection;
  /** 民航局圖層是加值資訊,取不到時其餘圖層照常運作 */
  caa: CaaAirspaceCollection | null;
}

/** 回傳的函式給主題切換用:MapLibre 的 paint 屬性不吃 CSS 變數,必須主動更新。 */
export function addAllMapLayers(
  map: maplibregl.Map,
  initialPalette: ReturnType<typeof paletteFor>,
  deps: MapLayersDeps,
): (theme: MapTheme) => void {
  let palette = initialPalette;
  addDistrictsLayers(map, deps.districts, palette);
  addOfficialZonesLayers(map, deps.zones, palette);
  if (deps.caa) addCaaAirspaceLayers(map, deps.caa, palette);
  addMarkersLayer(map, deps.points, palette);
  addGpsMarkerLayer(map, palette);
  return (theme) => {
    palette = paletteFor(theme);
    repaintAllLayers(map, palette);
  };
}
