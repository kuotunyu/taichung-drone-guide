// GPS「我能在這裡飛嗎」:兩顆按鈕(目前定位 / 點擊地圖)+ 雙來源判定 + 結果卡。
// 用語規則見 panel.ts:絕不輸出「可以飛」「合法」等准駁用語。
import { findMatchingAirspace, findMatchingZones } from "../../core/geo.ts";
import type { CaaAirspaceCollection, OfficialZoneCollection } from "../../data/schema.ts";
import { geolocationErrorMessage, getCurrentPosition } from "../geolocate.ts";
import { buildGpsErrorHtml, buildGpsPromptHtml, buildGpsResultHtml } from "../panel.ts";

export interface GpsMap {
  flyTo(options: { center: [number, number]; zoom: number; duration: number }): unknown;
  /** 底圖 style 沒就緒時 flyTo 沒有意義(也可能拋錯);判定本身不需要它。
   *  回傳型別跟著 MapLibre 走(它宣告成 boolean | void),取用時當真假值判斷。 */
  isStyleLoaded(): boolean | void;
  getZoom(): number;
  getCanvas(): HTMLCanvasElement;
  once(type: "click", listener: (event: { lngLat: { lng: number; lat: number } }) => void): unknown;
}

export interface GpsControllerDeps {
  locateButton: HTMLButtonElement;
  clickModeButton: HTMLButtonElement;
  resultElement: HTMLElement;
  zoneFeatures: OfficialZoneCollection["features"];
  caaFeatures: CaaAirspaceCollection["features"] | null;
  zoneSourceUrl: string;
  officialMapUrl: string;
  /** 函式而非字串:manifest 可能晚到,每次取用都要看當下的值 */
  zoneCountPhrase(): string;
  setMarker(point: [number, number]): void;
}

const CLICK_MODE_IDLE = "改用點擊地圖查詢";
const CLICK_MODE_ARMED = "請點擊地圖任一位置…";

export function createGpsController(map: GpsMap, deps: GpsControllerDeps): { run(point: [number, number]): void } {
  const hasCaa = deps.caaFeatures !== null;
  deps.resultElement.innerHTML = buildGpsPromptHtml(deps.zoneCountPhrase(), hasCaa);

  function run(point: [number, number]): void {
    deps.setMarker(point);
    // 底圖掛掉時仍要出判定結果,只是不飛過去(R2-P2-4)。
    if (map.isStyleLoaded()) map.flyTo({ center: point, zoom: Math.max(map.getZoom(), 13), duration: 600 });
    // 兩份資料分開比對、分開呈現:市府範圍罰則 3 萬–15 萬,民航局範圍 30 萬–150 萬,
    // 混在一起講會讓使用者低估機場周邊的風險。
    const zoneMatches = findMatchingZones(point, deps.zoneFeatures).map((f) => f.properties);
    const caaMatches = deps.caaFeatures
      ? findMatchingAirspace(point, deps.caaFeatures).map((f) => f.properties)
      : [];
    deps.resultElement.innerHTML = buildGpsResultHtml({
      point,
      zoneMatches,
      caaMatches,
      hasCaaLayer: hasCaa,
      zoneSourceUrl: deps.zoneSourceUrl,
      officialMapUrl: deps.officialMapUrl,
      zoneCountPhrase: deps.zoneCountPhrase(),
    });
  }

  deps.locateButton.addEventListener("click", () => {
    getCurrentPosition()
      .then((position) => run([position.lon, position.lat]))
      .catch((error: unknown) => {
        // 拒絕定位權限/逾時/不支援皆在此收斂,絕不讓 geolocation 的錯誤變成未處理的 rejection。
        deps.resultElement.innerHTML = buildGpsErrorHtml(geolocationErrorMessage(error));
      });
  });

  let armed = false;
  deps.clickModeButton.addEventListener("click", () => {
    if (armed) return;
    armed = true;
    deps.clickModeButton.textContent = CLICK_MODE_ARMED;
    map.getCanvas().style.cursor = "crosshair";
    map.once("click", (event) => {
      armed = false;
      deps.clickModeButton.textContent = CLICK_MODE_IDLE;
      map.getCanvas().style.cursor = "";
      run([event.lngLat.lng, event.lngLat.lat]);
    });
  });

  return { run };
}
