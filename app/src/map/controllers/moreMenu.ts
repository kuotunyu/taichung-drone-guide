// 「⋯」選單是原生 <details>:鍵盤與螢幕報讀最可靠,但它不會因 Escape 關閉(2026-09-11 正式站實測
// details.open 仍是 true)。02 文件 T29 / A11 要求 Escape 收合並把焦點還給觸發它的控制項。
// 只做 Escape,不做「點外面關閉」:搜尋下拉已有一個 document click 監聽(controllers/search.ts),
// 兩套會互相踩(規格 §7)。

export function bindDetailsEscape(details: HTMLDetailsElement): void {
  const summary = details.querySelector<HTMLElement>("summary");
  details.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !details.open) return;
    // 不讓 Escape 再往上冒泡:搜尋框的 Escape 清下拉、選單鈕的 Escape 關面板,各管各的
    event.preventDefault();
    event.stopPropagation();
    details.open = false;
    summary?.focus();
  });
}
