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
    raf(() => raf(() => resolve()));
  });
}
