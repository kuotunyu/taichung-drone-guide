// 啟動路徑的效能標記。存在的理由:docs/MAINTENANCE.md 維護規則 13——效能工作先量再改。
// 這裡只是 performance.mark/measure 的安全包裝:測試環境或舊瀏覽器沒有 performance
// 時靜默,標記統一加 app: 前綴讓 scripts/perf-trace.mjs 好撈。
const PREFIX = "app:";

function hasPerformance(): boolean {
  return typeof performance !== "undefined" && typeof performance.mark === "function";
}

export function perfMark(name: string): void {
  if (!hasPerformance()) return;
  performance.mark(PREFIX + name);
}

export function perfMeasure(name: string, startMark: string, endMark: string): void {
  if (!hasPerformance()) return;
  try {
    performance.measure(PREFIX + name, PREFIX + startMark, PREFIX + endMark);
  } catch {
    // 端點標記不存在(例如某條路徑提早失敗)——量不到就算了,不能讓量測把程式弄壞
  }
}
