// 手機版斷點的唯一來源(計畫 24 Task 1)。
//
// 計畫 23 起 `map/sheet.ts` 的 MOBILE_QUERY 與 `shell.ts` 的 NAV_MENU_QUERY 是同一個字串,
// 靠 tests/shell.test.ts 的一條相等斷言守著(規則 19)。計畫 24 讓 /tables 也要依斷點換版面,
// 第三份複製就該停下來收成一個常數——兩邊仍然 re-export 原本的名字,呼叫端與既有測試不動。
//
// 值與 CSS 的 `@media (max-width: 820px)` 一致;改這裡要一起改 base.css / stage.css 的所有 820。
export const MOBILE_QUERY = "(max-width: 820px)";

/** jsdom 沒有 matchMedia;所有呼叫端都要能在測試環境下安全地拿到 false。 */
export function isNarrowViewport(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(MOBILE_QUERY).matches;
}
