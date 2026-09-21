// 工具列在窄螢幕的重排(規格 §8)。
//
// 工具列是浮在地圖上的單列,寬度不夠時放不下兩個下拉與四顆等級篩選鈕。計畫 18 Task 4
// 的過渡做法是 CSS `display: none` 把它們藏掉——但那不是「收起來」,是「刪掉」:
// #mapZoneSelect 正是當初為了 WCAG 2.1.1 補的、514 處官方場域唯一的鍵盤 / 清單入口
// (地圖 canvas 本身鍵盤到不了),手機使用者會完全沒有辦法瀏覽場域清單。
//
// 所以改成真的搬家:窄螢幕時把它們移進「⋯」選單,寬螢幕時搬回工具列。CSS 做不到
// 重新掛節點,只能用 JS;但邏輯只有「往哪掛」,沒有狀態。
export interface ToolbarLayoutDeps {
  /** 寬螢幕時的歸位錨點:這些元素一律插在它前面 */
  anchor: Element;
  /** 窄螢幕時的歸位錨點:這些元素一律插在它前面(視角按鈕群之前) */
  menuAnchor: Element;
  /** 要搬的元素,依畫面上該有的順序 */
  items: readonly Element[];
}

/** 只控制地圖工具列收納；手機抽屜與導覽仍共用 820px 的 MOBILE_QUERY。 */
export const TOOLBAR_COMPACT_QUERY = "(max-width: 1366px)";

/** 立即套用一次,並在斷點變化時重排。回傳目前是否為窄螢幕(給測試與呼叫端確認)。 */
export function createToolbarLayout(
  mql: { matches: boolean; addEventListener?(type: "change", handler: () => void): void },
  deps: ToolbarLayoutDeps,
): { apply(): void } {
  function apply(): void {
    const target = mql.matches ? deps.menuAnchor : deps.anchor;
    // 依序插在錨點前面:重複呼叫是冪等的(已經在對的位置就等於原地不動)
    for (const item of deps.items) target.parentElement?.insertBefore(item, target);
  }
  apply();
  mql.addEventListener?.("change", apply);
  return { apply };
}
