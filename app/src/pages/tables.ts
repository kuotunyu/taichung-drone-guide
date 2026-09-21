// 資料表(/tables)的 entry。計畫 20 把這一塊從 main.ts 的單頁 bootstrap 拆出來,
// 邏輯原樣搬移,沒有改寫。<script type="module"> 預設是 defer,執行時 DOM 已解析完成,
// 所以不需要再等 DOMContentLoaded。
import { loadFooterSources, mountShell } from "../shell.ts";
import { isNarrowViewport, MOBILE_QUERY } from "../core/breakpoints.ts";
import { byId, downloadCsv, setHtml, setText } from "../core/dom.ts";
import { createInitialState, type AppState } from "../core/store.ts";
import { droneRules, flightScenarios } from "../data/content.ts";
import { demoZones } from "../data/demoZones.ts";
import { getScenarioRows } from "../sections/scenarios.ts";
import {
  buildPageInfoText,
  buildTableExport,
  buildSortOptionsHtml,
  buildTableBody,
  buildTableConfigs,
  buildTableHead,
  computeTablePage,
  SORT_DIR_LABEL,
} from "../sections/dataTables.ts";

const state: AppState = createInitialState();
const scenarioRows = getScenarioRows(flightScenarios, demoZones);
const tableConfigs = buildTableConfigs(droneRules, demoZones, scenarioRows);

mountShell();
loadFooterSources();

function renderTable(): void {
  const config = tableConfigs[state.activeTable];
  const tableState = state.table[state.activeTable];
  const page = computeTablePage(config, tableState);
  tableState.page = page.page;
  setText("tableNotice", config.notice);

  setHtml("dataTableHead", buildTableHead(config.columns, tableState));
  // ≤820:表格是卡片,只露 primary 三欄、其餘收進「其他 N 欄」(計畫 24 Task 1)。
  // 桌機仍是完整表格——同一份 columns、同一份排序搜尋分頁,只有標記分兩種。
  setHtml("dataTableBody", buildTableBody(page.rows, config.columns, isNarrowViewport() ? { primary: config.primary } : {}));
  // 手機卡片模式的排序控制(計畫 24 Task 1):與表頭同一份 columns、同一份 state
  setHtml("tableSort", buildSortOptionsHtml(config.columns, tableState.sortKey));
  const dirButton = byId<HTMLButtonElement>("tableSortDir");
  dirButton.textContent = SORT_DIR_LABEL[tableState.sortDir];
  // 可見文字就是名稱的一部分(WCAG 2.5.3 Label in Name),前面再補「目前排序方向」
  dirButton.setAttribute("aria-label", `排序方向:${SORT_DIR_LABEL[tableState.sortDir]}(點擊切換)`);
  setText("pageInfo", buildPageInfoText(page));
  byId<HTMLButtonElement>("prevPage").disabled = page.page <= 1;
  byId<HTMLButtonElement>("nextPage").disabled = page.page >= page.totalPages;
}

// WAI-ARIA Tabs pattern。接手時只綁 click,但 markup 宣告了 role=tablist——
// 宣告了 tablist 語意就必須實作它的鍵盤契約(方向鍵移動 + roving tabindex),
// 否則對螢幕報讀使用者比完全不加 role 更糟。
const tabButtons = Array.from(document.querySelectorAll<HTMLElement>("[data-table-tab]"));

function activateTab(button: HTMLElement, focus: boolean): void {
  const key = button.getAttribute("data-table-tab") as AppState["activeTable"];
  state.activeTable = key;
  tabButtons.forEach((tab) => {
    const active = tab === button;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
    tab.setAttribute("tabindex", active ? "0" : "-1");
  });
  byId("dataTablePanel").setAttribute("aria-labelledby", button.id);
  byId<HTMLInputElement>("tableSearch").value = state.table[state.activeTable].search;
  renderTable();
  if (focus) button.focus();
}

tabButtons.forEach((button, position) => {
  button.addEventListener("click", () => activateTab(button, false));
  button.addEventListener("keydown", (event) => {
    const last = tabButtons.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = position === last ? 0 : position + 1;
    else if (event.key === "ArrowLeft") next = position === 0 ? last : position - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;
    event.preventDefault();
    // 自動啟用模式:方向鍵同時移動焦點與切換分頁(內容切換成本低,符合 WAI-ARIA 建議)
    activateTab(tabButtons[next]!, true);
  });
});

byId("tableSearch").addEventListener("input", (event) => {
  const tableState = state.table[state.activeTable];
  tableState.search = (event.target as HTMLInputElement).value;
  tableState.page = 1;
  renderTable();
});

byId("dataTableHead").addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>("[data-sort-key]");
  if (!button) return;
  const key = button.getAttribute("data-sort-key");
  if (!key) return;
  const tableState = state.table[state.activeTable];
  if (tableState.sortKey === key) {
    tableState.sortDir = tableState.sortDir === "asc" ? "desc" : "asc";
  } else {
    tableState.sortKey = key;
    tableState.sortDir = "asc";
  }
  renderTable();
});

byId("tableSort").addEventListener("change", (event) => {
  const tableState = state.table[state.activeTable];
  tableState.sortKey = (event.target as HTMLSelectElement).value;
  tableState.page = 1;
  renderTable();
});

byId("tableSortDir").addEventListener("click", () => {
  const tableState = state.table[state.activeTable];
  tableState.sortDir = tableState.sortDir === "asc" ? "desc" : "asc";
  tableState.page = 1;
  renderTable();
});

byId("prevPage").addEventListener("click", () => {
  state.table[state.activeTable].page -= 1;
  renderTable();
});

byId("nextPage").addEventListener("click", () => {
  state.table[state.activeTable].page += 1;
  renderTable();
});

byId("exportTable").addEventListener("click", () => {
  const config = tableConfigs[state.activeTable];
  const tableState = state.table[state.activeTable];
  const exported = buildTableExport(state.activeTable, config, tableState);
  downloadCsv(exported.filename, exported.rows, exported.columns);
});

renderTable();

// 轉向或拉寬視窗跨過斷點時要換一種標記(卡片 ↔ 表格)。jsdom 沒有 matchMedia,守一下。
if (typeof window.matchMedia === "function") {
  window.matchMedia(MOBILE_QUERY).addEventListener?.("change", () => renderTable());
}
