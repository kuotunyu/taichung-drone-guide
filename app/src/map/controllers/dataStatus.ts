// 資料狀態橫幅:版次 / 筆數 / 民航局圖層狀態 / 資料鮮度。
//
// 三個來源的缺席都要分別處理,而且都不能靜默:
//   - zonesManifest 可能還沒到(它與 initMap 是兩條非同步路徑)→ 先不顯示鮮度提示,
//     等 manifest 到達時由 refresh() 補繪。這是 P0-1 那個 race 的修法。
//   - caaCollection 可能載入失敗 → 橫幅必須明說「未載入」,不能讓使用者以為已涵蓋機場空域。
import { assessStaleness } from "../../data/manifest.ts";
import type { ZonesManifest } from "../../data/schema.ts";
import type { CaaAirspaceCollection, OfficialZoneCollection } from "../../data/schema.ts";
import { buildDataStatusHtml } from "../panel.ts";

export interface DataStatusDeps {
  element: HTMLElement;
  sheetNotice: HTMLElement;
  zones: OfficialZoneCollection["metadata"];
  caa: CaaAirspaceCollection | null;
  /** 每次繪製都重新取:manifest 可能在 initMap 之後才到 */
  getManifest(): ZonesManifest | null;
  now?(): Date;
}

export interface DataStatusController {
  refresh(): void;
  setBasemapDegraded(value: boolean): void;
}

export function createDataStatusController(deps: DataStatusDeps): DataStatusController {
  const now = deps.now ?? (() => new Date());
  const basemapNotice = "底圖暫時無法載入(可能是網路或 OpenFreeMap 服務問題);GPS 查詢與場域下拉不受影響,底圖恢復後會自動出現。";
  let basemapDegraded = false;

  function refresh(): void {
    const manifest = deps.getManifest();
    deps.element.innerHTML = buildDataStatusHtml({
      zones: deps.zones,
      staleness: manifest
        ? assessStaleness(manifest, now())
        : { status: "missing", overdue: false, message: "市府更新週期資料尚未載入，暫時無法提供更新提醒。" },
      caa: deps.caa
        ? {
            layerTitle: deps.caa.metadata.layerTitle,
            featureCount: deps.caa.metadata.featureCount,
            fetchedAt: deps.caa.metadata.fetchedAt,
          }
        : null,
    });
    if (basemapDegraded) {
      const notice = document.createElement("span");
      notice.className = "data-status-line";
      notice.dataset.basemapNotice = "";
      notice.textContent = basemapNotice;
      deps.element.append(notice);
    }
    deps.sheetNotice.textContent = basemapDegraded ? basemapNotice : "";
    deps.sheetNotice.hidden = !basemapDegraded;
  }

  function setBasemapDegraded(value: boolean): void {
    basemapDegraded = value;
    refresh();
  }

  refresh();
  return { refresh, setBasemapDegraded };
}
