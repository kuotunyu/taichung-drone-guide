// 飛行前 checklist(/checklist)的 entry。計畫 20 把這一塊從 main.ts 的單頁 bootstrap
// 拆出來,邏輯原樣搬移,沒有改寫。<script type="module"> 預設是 defer,執行時 DOM 已解析
// 完成,所以不需要再等 DOMContentLoaded。
import { loadFooterSources, mountShell } from "../shell.ts";
import { byId, downloadCsv, setHtml, setText } from "../core/dom.ts";
import { createInitialState, saveChecklist, type AppState } from "../core/store.ts";
import { checklistItems } from "../data/content.ts";
import {
  CHECKLIST_EXPORT_COLUMNS,
  buildChecklistExportRows,
  buildChecklistGroups,
  computeChecklistSummary,
} from "../sections/checklist.ts";
import { renderGauge } from "../charts/renderers.ts";

// 勾選狀態存在 localStorage,首頁的自動洞察區讀的是同一把鑰匙,兩頁自然同步。
const state: AppState = createInitialState();

mountShell();
loadFooterSources();

function renderChecklist(): void {
  setHtml("checklistGroups", buildChecklistGroups(checklistItems, state.checkedItems));
}

function renderSummary(): void {
  const summary = computeChecklistSummary(checklistItems, state.checkedItems);
  setText("checklistPercentText", summary.percentText);
  setText("checklistWarning", summary.warningText);
  renderGauge("checklistGauge", summary.percent, "完成率");
}

byId("checklistGroups").addEventListener("change", (event) => {
  const target = event.target as HTMLElement;
  if (!target.matches('input[type="checkbox"][data-check-id]')) return;
  const id = target.getAttribute("data-check-id");
  if (!id) return;
  if ((target as HTMLInputElement).checked) state.checkedItems.add(id);
  else state.checkedItems.delete(id);
  saveChecklist(state);
  renderSummary();
});

byId("resetChecklist").addEventListener("click", () => {
  state.checkedItems = new Set();
  saveChecklist(state);
  renderChecklist();
  renderSummary();
});

byId("exportChecklist").addEventListener("click", () => {
  downloadCsv(
    "taichung-drone-checklist.csv",
    buildChecklistExportRows(checklistItems, state.checkedItems),
    CHECKLIST_EXPORT_COLUMNS,
  );
});

renderChecklist();
renderSummary();
