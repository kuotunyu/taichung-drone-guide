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
    // 背景分頁不會觸發 rAF。只等 rAF 的話,使用者用「在新分頁開啟」點進來時會一直卡在
    // 「資料載完、地圖沒掛」,切過去才開始掛(實測:隱藏分頁的標記停在 map:data-loaded)。
    // 加一道保險:可見分頁兩次 rAF 約 32 ms 就回來,走不到這條;隱藏分頁則照常完成初始化,
    // 只是「等第一幀」在那裡本來就沒有意義。
    const fallback = setTimeout(resolve, 200);
    raf(() =>
      raf(() => {
        clearTimeout(fallback);
        resolve();
      }),
    );
  });
}
