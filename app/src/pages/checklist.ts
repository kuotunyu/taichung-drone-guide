// 飛行前 checklist(/checklist)的 entry。計畫 20 把這一塊從 main.ts 的單頁 bootstrap
// 拆出來,邏輯原樣搬移,沒有改寫。<script type="module"> 預設是 defer,執行時 DOM 已解析
// 完成,所以不需要再等 DOMContentLoaded。
import { loadFooterSources, mountShell } from "../shell.ts";
import { byId, downloadCsv, setHtml, setText } from "../core/dom.ts";
import { clearChecklist, createInitialState, saveChecklist, type AppState } from "../core/store.ts";
import { isPreviousDay } from "../core/checklistSession.ts";
import { checklistItems } from "../data/content.ts";
import {
  CHECKLIST_EXPORT_COLUMNS,
  buildChecklistExportRows,
  buildChecklistGroups,
  computeChecklistSummary,
} from "../sections/checklist.ts";
import { renderGauge } from "../charts/renderers.ts";
import { itemsForPhase } from "../core/checklistPhase.ts";

// 勾選狀態存在 localStorage,首頁的自動洞察區讀的是同一把鑰匙,兩頁自然同步。
const state: AppState = createInitialState();

mountShell();
loadFooterSources();

function renderChecklist(): void {
  setHtml("checklistGroups", buildChecklistGroups(checklistItems, state.checkedItems));
}

function renderSummary(): void {
  const preflightItems = itemsForPhase(checklistItems, "preflight");
  const inflightItems = itemsForPhase(checklistItems, "inflight");
  const postflightItems = itemsForPhase(checklistItems, "postflight");
  const summary = computeChecklistSummary(preflightItems, state.checkedItems);
  const inflight = computeChecklistSummary(inflightItems, state.checkedItems);
  const postflight = computeChecklistSummary(postflightItems, state.checkedItems);
  const total = computeChecklistSummary(checklistItems, state.checkedItems);
  const checkedCount = (items: typeof checklistItems) => items.filter((item) => state.checkedItems.has(item.id)).length;
  const required = preflightItems.filter((item) => item.required);
  const requiredChecked = checkedCount(required);
  setText("checklistPercentText", summary.percentText);
  setText(
    "checklistWarning",
    requiredChecked === required.length
      ? `起飛前必要 ${requiredChecked}/${required.length} 已完成; 全項 ${checkedCount(preflightItems)}/${preflightItems.length}。`
      : `起飛前必要 ${requiredChecked}/${required.length}; 全項 ${checkedCount(preflightItems)}/${preflightItems.length}。`,
  );
  setText("checklistInflightProgress", `飛行中 ${inflight.percent}% (${checkedCount(inflightItems)}/${inflightItems.length})`);
  setText("checklistPostflightProgress", `飛行後 ${postflight.percent}% (${checkedCount(postflightItems)}/${postflightItems.length})`);
  setText("checklistTotalProgress", `總任務進度 ${total.percent}% (${checkedCount(checklistItems)}/${checklistItems.length})`);
  renderGauge("checklistGauge", summary.percent, "完成率");
  if (!state.checklistMeta) {
    setText(
      "checklistSessionTime",
      state.checklistTimeUnknown && state.checkedItems.size > 0
        ? "已恢復先前勾選,未記錄檢查時間"
        : "尚未開始檢查",
    );
    return;
  }
  const started = new Date(state.checklistMeta.startedAt).toLocaleString("zh-TW");
  const updated = new Date(state.checklistMeta.updatedAt).toLocaleString("zh-TW");
  const previousDay = isPreviousDay(state.checklistMeta.startedAt) ? " 這是先前日期的檢查紀錄." : "";
  setText("checklistSessionTime", `開始: ${started}; 更新: ${updated}.${previousDay}`);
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
  (byId("resetChecklistConfirm") as HTMLElement).hidden = false;
  byId("cancelResetChecklist").focus();
});

byId("cancelResetChecklist").addEventListener("click", () => {
  (byId("resetChecklistConfirm") as HTMLElement).hidden = true;
  byId("resetChecklist").focus();
});

byId("confirmResetChecklist").addEventListener("click", () => {
  clearChecklist(state);
  (byId("resetChecklistConfirm") as HTMLElement).hidden = true;
  renderChecklist();
  renderSummary();
  byId("resetChecklist").focus();
});

byId("exportChecklist").addEventListener("click", () => {
  downloadCsv(
    "taichung-drone-checklist.csv",
    buildChecklistExportRows(checklistItems, state.checkedItems, state.checklistMeta),
    CHECKLIST_EXPORT_COLUMNS,
  );
});

renderChecklist();
renderSummary();
