// GPS 定位查詢:工具列的定位鈕 + 雙來源判定 + 結果寫進側欄的 #gpsResult。
// 「改用點擊地圖」那顆鈕在計畫 18 刪掉了——點地圖本來就是查詢(規格 §5.3)。
// 用語規則見 panel.ts:絕不輸出「可以飛」「合法」等准駁用語。
import { queryPoint, type PointQueryResult } from "../../core/pointQuery.ts";
import type { CaaAirspaceCollection, DistrictCollection, OfficialZoneCollection } from "../../data/schema.ts";
import { geolocationErrorMessage, getCurrentPosition } from "../geolocate.ts";
import { buildGpsErrorHtml, buildGpsPromptHtml, buildGpsResultHtml } from "../panel.ts";

export interface GpsMap {
  flyTo(options: { center: [number, number]; zoom: number; duration: number }): unknown;
  /** 底圖 style 沒就緒時 flyTo 沒有意義(也可能拋錯);判定本身不需要它。
   *  回傳型別跟著 MapLibre 走(它宣告成 boolean | void),取用時當真假值判斷。 */
  isStyleLoaded(): boolean | void;
  getZoom(): number;
}

export interface GpsControllerDeps {
  locateButton: HTMLButtonElement;
  resultElement: HTMLElement;
  zoneFeatures: OfficialZoneCollection["features"];
  caaFeatures: CaaAirspaceCollection["features"] | null;
  /** 計畫 21 起判定走 core/pointQuery.ts 的共用入口,它一併算行政區;GPS 結果目前不顯示
   *  行政區,但三條查詢路徑(點擊 / GPS / 搜尋)必須餵同一份資料、走同一個函式。 */
  districtFeatures: DistrictCollection["features"];
  zoneSourceUrl: string;
  officialMapUrl: string;
  /** 函式而非字串:manifest 可能晚到,每次取用都要看當下的值 */
  zoneCountPhrase(): string;
  setMarker(point: [number, number]): void;
  /** 按下定位鈕的當下(定位還沒回來)呼叫:手機抽屜要立刻寫「定位中…」並半開,使用者才知道那一下有反應(計畫 23) */
  onLocateStart?(): void;
  /** 寫結果或錯誤之前呼叫:側欄要清掉點擊清單、把標題換成「定位查詢」 */
  beforeRender?(): void;
  /** 寫完之後呼叫:結果的高度只有寫進 DOM 才算得出來,側欄的捲動提示要重算。
   *  少了這個,GPS 結果超出可視範圍時不會出現「下面還有」的漸層——正是使用者
   *  2026-09-06 抱怨的「太下面的字根本看不到」。 */
  afterRender?(): void;
  /** 判定完成後呼叫(錯誤時不呼叫)。計畫 22(A01):GPS 結果清單也有「帶入」鈕,
   *  帶入時要知道這是哪一個座標的查詢、命中了哪些——點地圖之外的第二個點座標入口。 */
  onResult?(point: [number, number], query: PointQueryResult): void;
  renderResult?(point: [number, number], query: PointQueryResult): string;
}

export function createGpsController(map: GpsMap, deps: GpsControllerDeps): { run(point: [number, number]): void; cancel(): void } {
  const hasCaa = deps.caaFeatures !== null;
  let requestId = 0;
  const cancel = (): void => { requestId += 1; };
  deps.resultElement.innerHTML = buildGpsPromptHtml(deps.zoneCountPhrase(), hasCaa);

  function run(point: [number, number]): void {
    cancel();
    deps.setMarker(point);
    // 底圖掛掉時仍要出判定結果,只是不飛過去(R2-P2-4)。
    if (map.isStyleLoaded()) map.flyTo({ center: point, zoom: Math.max(map.getZoom(), 13), duration: 600 });
    // 兩份資料分開比對、分開呈現:市府範圍罰則 3 萬–15 萬,民航局範圍 30 萬–150 萬,
    // 混在一起講會讓使用者低估機場周邊的風險。
    // 傳 feature 不是 properties:清單項要 bbox 面積當排序依據(規格 §5.1)
    const query = queryPoint(point, {
      zones: deps.zoneFeatures,
      airspace: deps.caaFeatures,
      districts: deps.districtFeatures,
    });
    deps.beforeRender?.();
    deps.resultElement.innerHTML = deps.renderResult?.(point, query) ?? buildGpsResultHtml({
      point,
      district: query.district?.properties.name ?? null,
      zoneMatches: query.zones,
      caaMatches: query.airspace,
      hasCaaLayer: hasCaa,
      zoneSourceUrl: deps.zoneSourceUrl,
      officialMapUrl: deps.officialMapUrl,
      zoneCountPhrase: deps.zoneCountPhrase(),
    });
    deps.afterRender?.();
    deps.onResult?.(point, query);
  }

  deps.locateButton.addEventListener("click", () => {
    deps.onLocateStart?.();
    const request = ++requestId;
    getCurrentPosition()
      .then((position) => { if (request === requestId) run([position.lon, position.lat]); })
      .catch((error: unknown) => {
        if (request !== requestId) return;
        // 拒絕定位權限/逾時/不支援皆在此收斂,絕不讓 geolocation 的錯誤變成未處理的 rejection。
        deps.beforeRender?.();
        deps.resultElement.innerHTML = buildGpsErrorHtml(geolocationErrorMessage(error));
        deps.afterRender?.();
      });
  });

  return { run, cancel };
}
