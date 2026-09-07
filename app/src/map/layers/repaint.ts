// 主題切換時重繪所有自訂圖層。MapLibre 的 paint 屬性不吃 CSS 變數,只能主動 set。
// 層 id 一律用各層模組匯出的常數——接手時 main.ts 用字串字面值,改名會靜默失效。
import type { MapPalette } from "../palette.ts";
import { DISTRICTS_FILL_LAYER_ID, DISTRICTS_LABEL_LAYER_ID, districtFillColorExpression } from "./districts.ts";
import {
  OFFICIAL_ZONES_DOTS_LAYER_ID,
  OFFICIAL_ZONES_FILL_LAYER_ID,
  OFFICIAL_ZONES_LARGE_FILL_LAYER_ID,
  OFFICIAL_ZONES_LARGE_LINE_LAYER_ID,
  OFFICIAL_ZONES_LINE_LAYER_ID,
  zoneColorExpression,
} from "./officialZones.ts";
import { MARKERS_LAYER_ID, markerColorExpression } from "./markers.ts";
import { GPS_MARKER_LAYER_ID } from "./gpsMarker.ts";
import { repaintCaaAirspaceLayers } from "./caaAirspace.ts";

/** 只需要這兩個方法;讓測試能用假物件。 */
export interface RepaintableMap {
  getLayer(id: string): unknown;
  setPaintProperty(layerId: string, name: string, value: unknown): unknown;
}

export function repaintAllLayers(map: RepaintableMap, palette: MapPalette): void {
  const set = (layerId: string, name: string, value: unknown): void => {
    if (map.getLayer(layerId)) map.setPaintProperty(layerId, name, value);
  };
  set(DISTRICTS_FILL_LAYER_ID, "fill-color", districtFillColorExpression(palette));
  set(DISTRICTS_LABEL_LAYER_ID, "text-color", palette.district.label);
  set(DISTRICTS_LABEL_LAYER_ID, "text-halo-color", palette.district.labelHalo);
  set(OFFICIAL_ZONES_FILL_LAYER_ID, "fill-color", zoneColorExpression(palette));
  set(OFFICIAL_ZONES_LINE_LAYER_ID, "line-color", zoneColorExpression(palette));
  set(OFFICIAL_ZONES_LARGE_FILL_LAYER_ID, "fill-color", zoneColorExpression(palette));
  set(OFFICIAL_ZONES_LARGE_LINE_LAYER_ID, "line-color", zoneColorExpression(palette));
  set(OFFICIAL_ZONES_DOTS_LAYER_ID, "circle-color", zoneColorExpression(palette));
  set(OFFICIAL_ZONES_DOTS_LAYER_ID, "circle-stroke-color", palette.marker.stroke);
  set(MARKERS_LAYER_ID, "circle-color", markerColorExpression(palette));
  set(MARKERS_LAYER_ID, "circle-stroke-color", palette.marker.stroke);
  set(GPS_MARKER_LAYER_ID, "circle-color", palette.gps.fill);
  set(GPS_MARKER_LAYER_ID, "circle-stroke-color", palette.gps.stroke);
  repaintCaaAirspaceLayers(map as never, palette);
}
