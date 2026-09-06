// 官方場域下拉的接線:填選項 + 把 change 轉成 onZone / onAirspace。
// 從 main.ts 的 mountMap 抽出來(計畫 14):那裡只該剩「把哪個 DOM 交給哪個 factory」。
// 這個下拉是鍵盤使用者選取官方場域的唯一路徑(接手時只有 canvas 點擊)。
import type { CaaAirspaceFeature, OfficialZoneFeature } from "../../data/schema.ts";
import { bindZoneSelect } from "../controllers/zoneSelect.ts";
import { buildZoneSelectOptionsHtml } from "../panel.ts";

export interface ZoneBrowserDeps {
  select: HTMLSelectElement;
  zones: OfficialZoneFeature[];
  airspace: CaaAirspaceFeature[];
  onZone(id: string): void;
  /** 收到整個 feature,呼叫端自己決定要不要 fitBounds */
  onAirspace(feature: CaaAirspaceFeature): void;
}

export function wireZoneBrowser(deps: ZoneBrowserDeps): void {
  deps.select.insertAdjacentHTML("beforeend", buildZoneSelectOptionsHtml(deps.zones, deps.airspace));
  const byName = new Map(deps.airspace.map((feature) => [feature.properties.name, feature]));
  bindZoneSelect(deps.select, {
    onZone: deps.onZone,
    onAirspace: (name) => {
      // 對不到就什麼都不做:寧可沒反應,也不要拿錯的 feature 去移動地圖。
      const feature = byName.get(name);
      if (feature) deps.onAirspace(feature);
    },
  });
}
