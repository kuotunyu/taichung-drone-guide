// 「等瀏覽器交出第一幀」。第一個 rAF 回呼在下一幀的繪製前執行,第二個才保證前一幀
// 已經真的畫出去了——所以要等兩次。用途:把 MapLibre 掛載這種數百毫秒級的主執行緒
// 工作推到首屏之後(docs/ROADMAP.md R2-P1-1)。測試環境沒有 rAF 時退回 setTimeout。
export function afterFirstPaint(): Promise<void> {
  return new Promise((resolve) => {
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : null;
    if (!raf) {
      setTimeout(resolve, 0);
      return;
    }
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      resolve();
    };
    // 隱藏分頁不會觸發 rAF。只等 rAF 的話,使用者用「在新分頁開啟」點進來會一直卡在
    // 「資料載完、地圖沒掛」(實測:隱藏分頁的標記停在 map:data-loaded、#map 沒有子節點)。
    //
    // 但保險**只在一開始就隱藏時**才裝。可見分頁維持純 rAF 等待:行動版 CPU 節流下
    // 兩次 rAF 可能超過 200 ms,若無條件裝計時器,保險會先放行而抵銷「等第一幀」的效益
    // ——線上實測這樣做讓行動版 LCP 多了約 1.2 秒、分數從 56 掉到 51。
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      setTimeout(finish, 200);
    }
    raf(() => raf(finish));
  });
}
