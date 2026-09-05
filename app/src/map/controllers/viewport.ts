// 相機位置的持久化與還原。moveend 在拖曳/縮放時會高頻觸發,防抖 200ms 再寫 localStorage。
import type { MapStateV2 } from "../mapState.ts";

export interface ViewportMap {
  on(type: "moveend", listener: () => void): unknown;
  getCenter(): { lng: number; lat: number };
  getZoom(): number;
  jumpTo(options: { center: [number, number]; zoom: number }): unknown;
}

export function createViewportPersistence(
  map: ViewportMap,
  deps: { persist(patch: Partial<MapStateV2>): void; debounceMs?: number },
): void {
  const delay = deps.debounceMs ?? 200;
  let timer: ReturnType<typeof setTimeout> | null = null;
  map.on("moveend", () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const center = map.getCenter();
      deps.persist({ center: [center.lng, center.lat], zoom: map.getZoom() });
    }, delay);
  });
}

/** 有儲存的相機就跳過去並回 true;否則回 false(呼叫端決定要不要飛預設視角)。 */
export function restoreCamera(map: ViewportMap, saved: Pick<MapStateV2, "center" | "zoom">): boolean {
  if (saved.center && saved.zoom != null) {
    map.jumpTo({ center: saved.center, zoom: saved.zoom });
    return true;
  }
  return false;
}
