// Bootstrap 與編排層。取代 legacy app.js 的 init()/bindEvents()/renderAll()——
// 業務邏輯已抽到 core/ 與 sections/ 的純函式,本檔只做「讀 DOM → 呼叫純函式 → 寫 DOM」
// 與事件綁定,不含任何計分/篩選/排序演算邏輯本身。
// 地圖(#taichung-map)自 Phase A5 起為 MapLibre GL 真實地圖(29 區界);Phase A6 加入
// 20 個風險標記(真實經緯度)+ 等級篩選 + 帶入檢查器工作流;Phase A7 加入官方 515 處圖層;
// Phase A8 加入 GPS「我能在這裡飛嗎」即時 point-in-polygon 判定。
// 計畫 18(2026-09-06)起 #taichung-map 是 header 底下視窗高度的工作台,側欄由 map/sheet.ts 管理。
// shell.ts 必須排在所有 import 的最前面:CSS 的三支與其順序在它裡面,晚一步引入
// 會讓 base.css 蓋掉 stage.css。
import { buildAllSources, mountShell, renderFooterSources } from "./shell.ts";

import { byId, downloadCsv, fillSelect, setHtml } from "./core/dom.ts";
import { calculateRisk } from "./core/rules.ts";
import { getOperationReminders } from "./core/operationReminders.ts";
import { unique } from "./core/utils.ts";
import { itemsForPhase } from "./core/checklistPhase.ts";
import { createInitialState, type AppState } from "./core/store.ts";
import {
  checklistItems,
  districts,
  droneRules,
  flightScenarios,
  metadata,
  purposes,
} from "./data/content.ts";
import { demoZones } from "./data/demoZones.ts";
import { createMapDataIndex } from "./map/dataIndex.ts";
import { queryPoint, type PointQueryResult } from "./core/pointQuery.ts";
import { buildPointQueryPanel } from "./map/queryPanel.ts";
import { wireFlightArea } from "./map/controllers/flightAreaView.ts";
import { createQueryGeometry } from "./map/layers/queryGeometry.ts";
import { wireZoneBrowser } from "./map/wiring/zoneBrowser.ts";
import { wireApplyToChecker, type PanelSource } from "./map/wiring/applyToChecker.ts";
import { createLayerGate, waitForStyle } from "./map/wiring/lifecycle.ts";
import { createSelectionCoordinator } from "./map/selectionCoordinator.ts";
import { buildMapLegendGroups } from "./map/controllers/legend.ts";
import { createLayerToggleController } from "./map/controllers/layerToggles.ts";
import { createViewControls } from "./map/controllers/viewControls.ts";
import { createTerrainController } from "./map/controllers/terrain.ts";
import { populateLandmarkSelect } from "./map/controllers/landmarkSelect.ts";
import { createViewportPersistence, restoreCamera } from "./map/controllers/viewport.ts";
import { createSearchController, installSearchStartupGuard } from "./map/controllers/search.ts";
import { createGpsController } from "./map/controllers/gps.ts";
import { createDataStatusController } from "./map/controllers/dataStatus.ts";
import { loadValidatedGeoJson } from "./data/loader.ts";
import { perfMark } from "./core/perf.ts";
import { afterFirstPaint } from "./core/frame.ts";
import {
  formatCompactMonth,
  formatMonthLabel,
  loadDataVersions,
  officialZonePhrase,
} from "./data/manifest.ts";
import {
  caaAirspaceCollectionSchema,
  districtCollectionSchema,
  officialZoneCollectionSchema,
  riskPointCollectionSchema,
  type CaaAirspaceCollection,
  type CaaManifest,
  type DistrictCollection,
  type OfficialZoneCollection,
  type RiskPointCollection,
  type ZonesManifest,
} from "./data/schema.ts";
// createMapEngine 動態載入(見 loadMapData):它是唯一實際引入 maplibre-gl 執行期程式碼的模組
// (其餘 map/* 檔案只以 `import type` 引用 maplibregl 型別,建置時會被消除),
// 動態載入讓 maplibre-gl(~1MB)獨立成一個 chunk,不拖慢首屏其餘 10 個 section 的載入。
import { DISTRICTS_FILL_LAYER_ID } from "./map/layers/districts.ts";
import { MARKERS_LAYER_ID, applyLevelFilter } from "./map/layers/markers.ts";
import {
  OFFICIAL_ZONE_LAYER_IDS,
  OFFICIAL_ZONES_DOTS_SOURCE_ID,
  ZONE_DETAIL_MINZOOM,
} from "./map/layers/officialZones.ts";
import { CAA_AIRSPACE_FILL_LAYER_ID } from "./map/layers/caaAirspace.ts";
import { currentMapTheme, paletteFor, type MapTheme } from "./map/palette.ts";
import {
  bindCaaAirspaceHover,
  bindDistrictHover,
  bindMarkerHover,
  bindOfficialZoneHover,
  createAirspaceSelection,
  createDistrictSelection,
  createMarkerSelection,
  createOfficialZoneSelection,
} from "./map/interactions.ts";
import { wireHitAccordion, wireMapClick } from "./map/wiring/mapClick.ts";
import { geometryHits, type ClickHit } from "./map/clickResolver.ts";
import { createPanelRenderers } from "./map/wiring/panelRenderers.ts";
import { addAllMapLayers } from "./map/wiring/mapLayers.ts";
import { computeViewBounds } from "./map/views.ts";
import { featureBbox } from "./core/geo.ts";
import { buildGpsPromptHtml, buildLegendHtml, buildSearchLocatedTitle, SEARCH_NEXT_STEP } from "./map/panel.ts";
import { createMapSheet, MOBILE_QUERY } from "./map/sheet.ts";
import { isNarrowViewport } from "./core/breakpoints.ts";
import { createToolbarLayout, TOOLBAR_COMPACT_QUERY } from "./map/controllers/toolbarLayout.ts";
import { bindDetailsEscape } from "./map/controllers/moreMenu.ts";
import { createPanelGroup, detailsPanel, type PanelGroupPanel } from "./map/controllers/panelGroup.ts";
import { SHEET_EMPTY_HTML } from "./map/hitList.ts";
import { loadMapState, saveMapState } from "./map/mapState.ts";

import { buildExtraKpiCards, buildKpiCards, computeKpiCards, heroOfficialState } from "./sections/kpis.ts";
import {
  applyRestoredNote,
  applyStaleMarks,
  buildInvalidRiskResult,
  buildRiskResult,
  isLocationStale,
  isRiskInputStale,
  readRiskFormDraft,
  readRiskInput,
  renderRiskSuggestions,
  SUGGESTIBLE_FIELDS,
  validateRiskFormValues,
  writeRiskFormDraft,
  type RiskFieldError,
} from "./sections/riskChecker.ts";
import { clearTaskDraft, loadTaskDraft, saveTaskDraft } from "./core/taskDraft.ts";
import {
  buildTopZonesList,
  buildZoneTableMoreHtml,
  buildZoneTableRows,
  computeZoneDashboardCharts,
  filterZones,
  topRiskZones,
} from "./sections/zoneAnalysis.ts";
import {
  buildScenarioCards,
  getScenarioRows,
  sortScenarioRows,
  type ScenarioSort,
} from "./sections/scenarios.ts";
// 資料表本體在 /tables,但「匯出目前篩選的場域 CSV」(場域分析區)要用同一份欄位定義
import { buildTableConfigs } from "./sections/dataTables.ts";
import { buildInsightCards, computeInsights } from "./sections/insights.ts";
import { renderBarChart, renderDonutChart } from "./charts/renderers.ts";

const state: AppState = createInitialState();

// 版次資料一律來自 public/data/*-manifest.json,不從 content.ts 讀寫死的數字。
// 尚未載入時所有依賴它的區塊顯示「載入中」,載入失敗則顯示明確錯誤——絕不退回舊數字,
// 那正是「畫面上兩個相距 40px 的數字互相打架」的來源。
let zonesManifest: ZonesManifest | null = null;
let caaManifest: CaaManifest | null = null;
let manifestError = false;
/** 由 mountMap 設定,讓主題切換時能重繪地圖圖層顏色(深色模式)。 */
let repaintMapLayers: ((theme: MapTheme) => void) | null = null;
/** 由 init 設定(mountShell 回傳)。計畫 25 Task 1:頁首選單要和地圖的兩個面板互斥。 */
let navMenuPanel: PanelGroupPanel | null = null;
/**
 * 計畫 22(A01):側欄目前顯示的是點座標查詢,還是選了某一個東西。「帶入風險檢查器」據此
 * 決定官方限制的精確度(見 map/wiring/applyToChecker.ts 的 PanelSource)。
 * 每一次側欄換內容都先重設成 selected(coordinator 的 setPanel),只有點地圖或 GPS 完成時
 * 才設成 point——任何新入口預設就是保守的「已選場域資訊」。
 */
let panelSource: PanelSource = { kind: "selected" };

/** 點座標查詢的命中 → PanelSource。只收幾何命中:低 zoom 點到的場域圖示(via: "icon")
 *  座標不在範圍內,不能算進「此查詢點命中」。教學標記不是官方公告,也不收。 */
function pointSource(point: [number, number], hits: ClickHit[], district: string | null): PanelSource {
  return {
    kind: "point",
    point,
    hits: hits
      .filter((hit) => (hit.kind === "zone" || hit.kind === "airspace") && hit.via === "geometry")
      .map((hit) => ({ kind: hit.kind as "zone" | "airspace", id: hit.id })),
    queriedAt: new Date().toISOString(),
    district,
  };
}

/** 由 mountMap 設定。manifest 可能晚於地圖到達,資料橫幅的鮮度提示必須能事後補繪。 */
let refreshMapDataStatus: (() => void) | null = null;
let searchStartupGuard: ReturnType<typeof installSearchStartupGuard> | null = null;

function officialZoneCountValue(): number {
  return zonesManifest ? zonesManifest.zoneCount : 0;
}

function officialZoneCountLabel(): string {
  if (zonesManifest) return `${formatCompactMonth(zonesManifest.effectiveAt)} 官方禁限區`;
  return manifestError ? "官方禁限區(版次載入失敗)" : "官方禁限區(載入中)";
}

function allSources() {
  return buildAllSources(zonesManifest, caaManifest);
}
/** 首頁那張表在手機只顯示前幾筆(計畫 26 Task 1);完整清單在 /tables 的「臺中風險場域」頁籤 */
const HOME_ZONE_TABLE_LIMIT = 8;
const scenarioRows = getScenarioRows(flightScenarios, demoZones);
const tableConfigs = buildTableConfigs(droneRules, demoZones, scenarioRows);

function init(): void {
  perfMark("init:start");
  searchStartupGuard = installSearchStartupGuard({
    form: byId<HTMLFormElement>("mapSearchForm"),
    input: byId<HTMLInputElement>("mapSearchInput"),
    results: byId("mapSearchResults"),
  });
  // 計畫 26 Task 1:跨過斷點時首頁那張表要換一種標記(卡片 ↔ 表格),與 /tables 同一套(規則 20)
  if (typeof window.matchMedia === "function") {
    window.matchMedia(MOBILE_QUERY).addEventListener?.("change", () => renderZoneAnalysisSection());
  }
  navMenuPanel = mountShell({ onThemeChange: (theme) => repaintMapLayers?.(theme) }).navMenu;
  populateFormOptions();
  renderStaticContent();
  bindEvents();
  // 計畫 22(A03):從 /rules 等頁面回來時還原當次任務。要在選項填好之後、第一次渲染之前。
  restoreTaskDraft();
  renderAll();
  perfMark("sections:sync-done");
  // manifest 是版次的唯一真相來源,但它是非同步的。先以「載入中」渲染一次,
  // 資料一到就重繪受影響的區塊,避免首屏空白,也避免顯示過期的寫死數字。
  loadDataVersions()
    .then((versions) => {
      zonesManifest = versions.zones;
      caaManifest = versions.caa;
      renderStaticContent();
      renderKpisSection();
      renderInsightsSection();
      refreshMapDataStatus?.();
    })
    .catch((error: unknown) => {
      manifestError = true;
      console.error("資料版次載入失敗", error);
      renderStaticContent();
      renderKpisSection();
    });
  // 資料立刻開始下載(網路等待不佔主執行緒),但掛 MapLibre + 加圖層(啟動路徑最重的
  // 一段主執行緒工作)要等瀏覽器先交出第一幀,否則使用者盯著白畫面等地圖。
  // 失敗也不應阻塞頁面其他部分。
  const mapData = loadMapData();
  // 先掛一個空 catch:若下載在第一幀之前就失敗,rejection 會先被視為 unhandled,
  // 觸發 console error(smoke E2E 斷言零 console error)。真正的錯誤處理在下面那條鏈。
  mapData.catch(() => {});
  afterFirstPaint()
    .then(() => mapData)
    .then((data) => mountMap(data))
    .catch((error: unknown) => {
      console.error("地圖初始化失敗", error);
      searchStartupGuard?.fail();
      setHtml("mapHitList", '<p class="notice">地圖載入失敗,請重新整理頁面。其他功能不受影響。</p>');
    });
}

function populateFormOptions(): void {
  fillSelect("districtInput", districts, false);
  fillSelect("purposeInput", purposes, false);
  fillSelect("zoneDistrictFilter", unique(demoZones, "district"), true);
  fillSelect("zoneTypeFilter", unique(demoZones, "zoneType"), true);
  fillSelect("zoneRiskFilter", ["低", "中", "高", "極高"], true);
}

// sourceCount / checklistCount / zoneCount 三個 id 計畫 18 起掛在 KPI 卡的 <strong> 上
// (地圖標題塊沒了),由 renderKpisSection 寫。免責聲明由 mountShell 寫一次(不隨 manifest 變)。
// 這裡只剩會隨 manifest 增加兩筆的頁尾來源清單。
function renderStaticContent(): void {
  renderFooterSources(allSources());
}

// 計畫 20:法規懶人包 / checklist / 測驗 / 資料表 已搬到 /rules /checklist /quiz /tables,
// 各自有 entry(src/pages/*.ts),首頁不再渲染它們。
function renderAll(): void {
  renderKpisSection();
  renderRiskResultSection();
  renderZoneAnalysisSection();
  renderScenariosSection();
  renderInsightsSection();
}

// ---- KPI ----
// 三個 id 掛在對應的 KPI 卡上(計畫 18:地圖標題塊的五個數字方塊併進來):
// 部署驗證第 11 項讀 #zoneCount、smoke 讀 #checklistCount 與 #heroRiskScore。
// computeKpiCards 的順序:0 法規提醒 / 1 官方禁限區 / 2 檢查項目 / 3 高風險情境 /
// 4 需官方查詢情境 / 5 輸入條件提示分數。
const KPI_CARD_IDS: Record<number, string> = { 1: "zoneCount", 2: "checklistCount", 5: "heroRiskScore" };

function renderKpisSection(): void {
  const cards = computeKpiCards({
    rulesCount: droneRules.length,
    officialZoneCount: officialZoneCountValue(),
    officialZoneLabel: officialZoneCountLabel(),
    checklistCount: itemsForPhase(checklistItems, "preflight").length,
    scenarios: scenarioRows,
    lastRisk: state.lastRisk,
    riskStale: state.riskStale,
  });
  setHtml(
    "kpiGrid",
    buildKpiCards(cards, KPI_CARD_IDS) +
      buildExtraKpiCards({
        sourceCount: allSources().length,
        officialState: heroOfficialState(state.lastRisk, state.officialContext, state.locationStale),
      }),
  );
}

// ---- 風險檢查器 ----
function renderRiskResultSection(): void {
  const reminders = state.lastRiskInput ? getOperationReminders(state.lastRiskInput) : [];
  setHtml("riskResult", buildRiskResult(state.lastRisk, state.officialContext, reminders));
  // 整個重畫會洗掉過期標記與「已恢復」;照目前的狀態補回去,任何重畫的入口都不會讓它們悄悄消失
  applyResultNotices();
}

/**
 * 計畫 22(A08):比較表單與「算出目前結果的那份表單值」、表單的行政區與「帶入時那一區」,
 * 更新 state 上的兩個旗標。回傳旗標有沒有變(變了才需要重畫 KPI 與洞察)。
 */
function updateStaleFlags(): boolean {
  const risk = isRiskInputStale(state.lastRisk ? state.lastRiskInput : null, readRiskInput());
  const location = isLocationStale(state.officialContext, byId<HTMLSelectElement>("districtInput").value);
  const changed = risk !== state.riskStale || location !== state.locationStale;
  state.riskStale = risk;
  state.locationStale = location;
  return changed;
}

/** 結果區上那幾行依狀態而定的提示:過期標記(Task 3)與「已恢復本次任務」(Task 4) */
function applyResultNotices(): void {
  const result = byId("riskResult");
  applyStaleMarks(result, { risk: state.riskStale, location: state.locationStale });
  applyRestoredNote(result, state.restoredDraftAt);
}

// ---- 計畫 22(A03):當次任務跨頁保存 ----

/** 每次重算與每次表單變動之後存一次。存的是**表單上看到的值**與**算出目前結果的那份值**。 */
function saveCurrentTaskDraft(): void {
  saveTaskDraft({
    schemaVersion: 1,
    savedAt: new Date().toISOString(),
    form: readRiskFormDraft(),
    computedFrom: state.lastRisk ? state.lastRiskInput : null,
    officialContext: state.officialContext,
    suggestion: state.suggestion,
  });
}

/**
 * 首頁載入時有草稿就還原:表單、官方限制、建議,以及「算出上一次結果的那份值」。
 *
 * 結果是用 computedFrom **重算**的(不存分數本身——規則換版後拿到的是依現行規則的分數),
 * 而不是用目前的表單重算:使用者離開前改了重量但沒送出,回來時要看到的是「條件已變更」
 * 與上一次的分數,不是一個他沒按過的新分數。之後的過期比較(Task 3)照常運作。
 */
function restoreTaskDraft(): void {
  const draft = loadTaskDraft();
  if (!draft) return;
  if (!writeRiskFormDraft(draft.form)) {
    clearTaskDraft();
    return;
  }
  state.officialContext = draft.officialContext;
  state.suggestion = draft.suggestion;
  renderRiskSuggestions(draft.suggestion);
  if (draft.computedFrom) {
    state.lastRisk = calculateRisk(draft.computedFrom, demoZones);
    state.lastRiskInput = { ...draft.computedFrom };
  }
  state.restoredDraftAt = draft.savedAt;
  updateStaleFlags();
}

// 計畫 21(U03):欄位錯誤的呈現。判定本身是純函式(validateRiskFormValues),
// 這裡只做「寫 DOM」:aria-invalid + 關聯的錯誤文字 + 焦點移到第一個錯誤欄位。
const RISK_FIELDS = ["weightInput", "altitudeInput"] as const;

function clearRiskFieldErrors(): void {
  RISK_FIELDS.forEach((field) => {
    byId(field).removeAttribute("aria-invalid");
    const message = byId(`${field}Error`);
    message.textContent = "";
    message.hidden = true;
  });
}

function showRiskFieldErrors(errors: RiskFieldError[], focusFirstError: boolean): void {
  clearRiskFieldErrors();
  errors.forEach(({ field, message }) => {
    byId(field).setAttribute("aria-invalid", "true");
    const element = byId(`${field}Error`);
    element.textContent = message;
    element.hidden = false;
  });
  // 焦點移到第一個錯誤欄位:表單在視窗外時,只把訊息寫進 DOM 使用者不會知道發生什麼事。
  // 從地圖「帶入」進來時不搶焦點——那條路的焦點要去結果區(見 wireApplyToChecker)。
  if (focusFirstError) byId(errors[0]!.field).focus();
}

/**
 * 驗證 → 算分 → 重繪。表單送出與「帶入風險檢查器」共用同一條路。
 *
 * 計畫 21 Task 4 才發現的洞:Task 3 只把驗證加在 submit,而帶入走的是 onChanged,
 * 它直接呼叫 calculateRisk——使用者把重量清空之後再從地圖帶入場域,照樣會算出
 * 0 分。兩條路都必須先過同一個驗證。
 */
function recomputeRisk(options: { focusFirstError: boolean }): boolean {
  const validation = validateRiskFormValues({
    weight: byId<HTMLInputElement>("weightInput").value,
    altitude: byId<HTMLInputElement>("altitudeInput").value,
  });
  if (!validation.ok) {
    // 未知不是低風險:清掉上一次的分數,KPI 與結果一起回到「尚未評估」。
    // 官方限制不受影響——它是公告事實,與使用者填了什麼無關(U02)。
    showRiskFieldErrors(validation.errors, options.focusFirstError);
    state.lastRisk = null;
    state.lastRiskInput = null;
  } else {
    clearRiskFieldErrors();
    const input = readRiskInput();
    state.lastRisk = calculateRisk(input, demoZones);
    state.lastRiskInput = { ...input };
  }
  // 重新計算過,就不再是「剛還原的那份」
  state.restoredDraftAt = null;
  // 計畫 22(A08):先把過期旗標算好再畫——畫的時候就照新狀態標,不會先插一個舊標記又拿掉。
  // 分數剛從目前的表單算出來,所以結果不過期;地點過期**不因重算而消失**(重算分數不會讓
  // 舊地點變成新地點),重畫之後照樣補上。
  updateStaleFlags();
  if (validation.ok) {
    renderRiskResultSection();
  } else {
    setHtml("riskResult", buildInvalidRiskResult(state.officialContext));
    applyResultNotices();
  }
  renderKpisSection();
  renderInsightsSection();
  saveCurrentTaskDraft();
  return validation.ok;
}

/**
 * 把人帶到結果區並把焦點交給它(tabindex="-1")。兩個入口共用(規則 20):
 * 地圖「帶入風險檢查器」(計畫 21,所有寬度)與表單送出(計畫 23,只在表單與結果上下疊時)。
 * 頁首是 sticky 的,停點靠 stage.css 的 html scroll-padding-top(頁首下 8px)。
 */
/**
 * 計畫 27 Task 3(review 第二輪 Q01):抽屜是舞台內的 position: absolute,舞台在 sticky 頁首下方的一般流裡——
 * 視窗只要捲動過,舞台(連同全開抽屜的 head 與兩顆控制鈕)就滑到頁首底下。診斷(390×844,每種方式新頁面):
 * 座標點擊 / locator.click / 鍵盤都正常;自動化的 scrollIntoView 置中(scrollY 57 → 抽屜 top −1)、
 * **使用者先捲 30px**(抽屜 top 26 < 頁首底 56)、先捲 60px(兩顆鈕的中心都命中頁首)都被蓋住。
 * 修法是進 full 的當下把舞台對齊到頁首下方,不做整頁 scroll lock(iOS 的 body 鎖捲動副作用多,沒重現的不修)。
 * 用行內 style 暫時關掉 html 的 scroll-behavior: smooth——這一下要瞬間到位,不然會跟抽屜的高度過場疊在一起。
 */
function alignStageUnderHeader(): void {
  const stage = document.getElementById("taichung-map");
  const header = document.querySelector<HTMLElement>(".site-header");
  if (!stage || !header) return;
  const target = Math.max(0, Math.round(stage.getBoundingClientRect().top + window.scrollY - header.getBoundingClientRect().height));
  if (Math.abs(window.scrollY - target) <= 1) return;
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  window.scrollTo(0, target);
  root.style.scrollBehavior = previous;
}

function revealRiskResult(): void {
  const result = byId("riskResult");
  result.scrollIntoView({ block: "start" });
  result.focus({ preventScroll: true });
}

/** .panel-grid 在 ≤1180 由三欄 / 兩欄變一欄(base.css):表單在上、結果在下,送出後結果在視窗外 */
const RISK_STACKED_QUERY = "(max-width: 1180px)";

// ---- 臺中風險場域分析 ----
function currentZoneFilter() {
  return {
    district: byId<HTMLSelectElement>("zoneDistrictFilter").value,
    zoneType: byId<HTMLSelectElement>("zoneTypeFilter").value,
    riskLevel: byId<HTMLSelectElement>("zoneRiskFilter").value,
  };
}

function renderZoneAnalysisSection(): void {
  const zones = filterZones(demoZones, currentZoneFilter());
  state.filteredZones = zones;
  setHtml("topZones", buildTopZonesList(topRiskZones(zones)));
  // 計畫 26 Task 1(R2-P3-15):手機把表格排成卡片,而且只顯示前 8 筆——42 筆全部攤開是 9,700px。
  // 完整的查詢 / 排序 / 分頁在 /tables 的「臺中風險場域」頁籤(計畫 20 拆頁的分工),連結寫在下方。
  // 匯出鈕不受影響:它匯出的是 state.filteredZones 全部。
  const narrow = isNarrowViewport();
  setHtml("zoneTableBody", buildZoneTableRows(zones, narrow ? { cards: true, limit: HOME_ZONE_TABLE_LIMIT } : {}));
  setHtml(
    "zoneTableMore",
    narrow ? buildZoneTableMoreHtml(Math.min(HOME_ZONE_TABLE_LIMIT, zones.length), zones.length) : "",
  );
  const charts = computeZoneDashboardCharts(zones);
  renderBarChart("zoneTypeChart", charts.zoneType, { limit: 10 });
  renderBarChart("districtChart", charts.district, { limit: 10 });
  renderDonutChart("officialCheckChart", charts.officialCheck);
}

// ---- checklist ----
// ---- 情境範例分析 ----
function renderScenariosSection(): void {
  const sort = byId<HTMLSelectElement>("scenarioSort").value as ScenarioSort;
  setHtml("scenarioCards", buildScenarioCards(sortScenarioRows(scenarioRows, sort)));
}

// ---- 安全知識測驗 ----
// ---- 自動洞察 ----
function renderInsightsSection(): void {
  const insights = computeInsights({
    zones: demoZones,
    scenarios: scenarioRows,
    checklistItems,
    checkedIds: state.checkedItems,
    droneRules,
    officialData: {
      monthLabel: zonesManifest ? formatMonthLabel(zonesManifest.effectiveAt) : "最新",
      zoneCount: officialZoneCountValue(),
    },
    lastRisk: state.lastRisk,
    riskStale: state.riskStale,
  });
  setHtml("insightList", buildInsightCards(insights));
}

// ---- 地圖(A5:MapLibre 底圖 + 29 區界;A6:20 個風險標記 + 篩選 + 帶入檢查器;
// A7:官方 515 處圖層;A8:GPS 即時判定)----

type MapEngineModule = typeof import("./map/engine.ts");

interface MapData {
  createMapEngine: MapEngineModule["createMapEngine"];
  createQueryMarker: MapEngineModule["createQueryMarker"];
  districtCollection: DistrictCollection;
  pointCollection: RiskPointCollection;
  zoneCollection: OfficialZoneCollection;
  caaCollection: CaaAirspaceCollection | null;
}

/** 只做網路與驗證,不碰 DOM、不碰 MapLibre。可以在首屏之前就開始。 */
async function loadMapData(): Promise<MapData> {
  const [{ createMapEngine, createQueryMarker }, districtCollection, pointCollection, zoneCollection] = await Promise.all([
    import("./map/engine.ts"),
    loadValidatedGeoJson("./data/districts.geojson", districtCollectionSchema),
    loadValidatedGeoJson("./data/risk-points.geojson", riskPointCollectionSchema),
    loadValidatedGeoJson("./data/no-fly-zones.geojson", officialZoneCollectionSchema),
  ]);
  // 民航局圖層是加值資訊:取不到時地圖與市府圖層照常運作,但 UI 必須明說沒比對到它,
  // 不能讓「沒命中」被讀成「已確認安全」。
  let caaCollection: CaaAirspaceCollection | null = null;
  try {
    caaCollection = await loadValidatedGeoJson("./data/caa-airspace.geojson", caaAirspaceCollectionSchema);
  } catch (error) {
    console.warn("民航局空域圖層載入失敗,本次僅比對市府公告範圍", error);
  }
  perfMark("map:data-loaded");
  return { createMapEngine, createQueryMarker, districtCollection, pointCollection, zoneCollection, caaCollection };
}

/** 掛 MapLibre、加圖層、接線。這是啟動路徑最重的一段,呼叫端要把它排在第一幀之後。 */
async function mountMap(data: MapData): Promise<void> {
  const { createMapEngine, createQueryMarker, districtCollection, pointCollection, zoneCollection, caaCollection } = data;

  // 函式而非 const:manifest 可能在 mountMap 之後才到,每次取用都要看當下的值
  function zoneCountPhrase(): string {
    return zonesManifest
      ? officialZonePhrase(zonesManifest)
      : `臺中市政府公告的 ${zoneCollection.metadata.zoneCount} 處禁限飛區`;
  }

  const dataStatus = createDataStatusController({
    element: byId("mapDataStatus"),
    sheetNotice: byId("mapSheetNotice"),
    zones: zoneCollection.metadata,
    caa: caaCollection,
    getManifest: () => zonesManifest,
  });
  refreshMapDataStatus = () => dataStatus.refresh();

  // 計畫 23 Task 4:窄版(≤820)的署名處理在建圖時定案(engine.ts MapEngineOptions),與工具列同一個 query
  const map = createMapEngine("map", { narrow: window.matchMedia(MOBILE_QUERY).matches });
  const queryGeometry = createQueryGeometry((element, point) => createQueryMarker(map, element, point));
  let cancelArea = (): void => {};
  let cancelGps = (): void => {};
  let cancelSearch = (): void => {};
  const cancelPendingQueries = (): void => { cancelGps(); cancelSearch(); };
  map.on("remove", () => { cancelPendingQueries(); queryGeometry.clear(); });
  let mapPointerDown = false;

  // ---- 側欄(規格 §4.2)----
  // 所有寫面板的路徑都走它,不再有 setHtml("mapDetailPanel") 整個換 innerHTML——
  // 那會把 head 與 foot 一起清掉(計畫 17 把圖例搬出面板就是同一個原因)。
  const sheet = createMapSheet(
    {
      root: byId("mapDetailPanel"),
      body: byId("mapSheetBody"),
      title: byId("mapSheetTitle"),
      subtitle: byId("mapSheetSubtitle"),
      hitList: byId("mapHitList"),
      gps: byId("gpsResult"),
      toggle: byId<HTMLButtonElement>("mapSheetToggle"),
      size: byId<HTMLButtonElement>("mapSheetSize"),
    },
    {
      emptyHtml: SHEET_EMPTY_HTML,
      gpsPromptHtml: () => buildGpsPromptHtml(zoneCountPhrase(), caaCollection !== null),
      // 抽屜換狀態或長到位:地圖的 padding 跟著抽屜上緣走,fitBounds / flyTo 才不會把目標藏在抽屜後面(計畫 23)
      onLayoutChange: (state) => {
        applySheetPadding();
        if (state === "full") alignStageUnderHeader();
      },
    },
  );
  byId<HTMLAnchorElement>("mapOfficialLink").href = metadata.officialSnapshot.officialMapUrl;
  // 側欄浮在地圖上:讓 fitBounds / flyTo 以沒被蓋住的區域為中心,不然選到的場域會躲在側欄後面
  const applySheetPadding = (): void => {
    if (mapPointerDown || map.isMoving()) return;
    const next = sheet.measurePadding();
    const current = map.getPadding();
    if (next.top !== current.top || next.right !== current.right || next.bottom !== current.bottom || next.left !== current.left) {
      map.setPadding(next, { sheetLayout: true });
    }
  };
  applySheetPadding();
  window.addEventListener("resize", applySheetPadding);
  map.on("moveend", applySheetPadding);
  map.getCanvas().addEventListener("pointerdown", () => { mapPointerDown = true; }, { passive: true });
  const releaseMapPointer = (): void => {
    if (!mapPointerDown) return;
    mapPointerDown = false;
    requestAnimationFrame(applySheetPadding);
  };
  window.addEventListener("pointerup", releaseMapPointer, { passive: true });
  window.addEventListener("pointercancel", releaseMapPointer, { passive: true });

  const savedMapState = loadMapState();

  const palette = paletteFor(currentMapTheme());

  // ---- A 段:不需要底圖 style 就能做的接線 ----
  // 底圖(OpenFreeMap)不可達時 style.load 永遠不來。接手時整個 mountMap 都排在它後面,
  // 於是 GPS 判定、場域下拉、搜尋這些根本不需要底圖的功能也一起不初始化,使用者看到
  // 「地圖載入失敗」就以為整個工具壞了(docs/ROADMAP.md R2-P2-4)。這一段只用資料與 DOM。
  //
  // 圖層還沒加時呼叫 setFeatureState / setFilter 會拋錯,所以這類動作先排隊,
  // B 段完成後補做:面板文字立刻出現,地圖上的高亮晚一點到。
  const layerGate = createLayerGate();
  const whenLayersReady = layerGate.whenReady;

  const districtSelection = createDistrictSelection(map, districtCollection.features);
  const pointSelection = createMarkerSelection(map, pointCollection.features);
  const zoneSelection = createOfficialZoneSelection(map, zoneCollection.features, [
    OFFICIAL_ZONES_DOTS_SOURCE_ID,
  ]);
  const airspaceSelection = createAirspaceSelection(map, caaCollection?.features ?? []);

  const index = createMapDataIndex(
    districtCollection.features,
    pointCollection.features,
    zoneCollection.features,
    caaCollection?.features ?? null,
  );

  function setDistrictSelectValue(name: string): void {
    const districtSelect = document.getElementById("districtInput") as HTMLSelectElement | null;
    if (districtSelect) districtSelect.value = name;
  }

  // ---- 視角 / 等級篩選 / 重設 ----
  let viewNavigation: AbortController | null = null;
  const cancelViewNavigation = (): void => {
    viewNavigation?.abort();
    viewNavigation = null;
  };
  const supersedeViewNavigation = (): void => {
    cancelViewNavigation();
    map.stop();
  };
  map.on("movestart", (event) => {
    if (!("sheetLayout" in event && event.sheetLayout === true)) cancelViewNavigation();
  });
  for (const event of ["pointerdown", "wheel", "keydown"] as const) {
    map.getCanvas().addEventListener(event, cancelViewNavigation, { passive: true });
  }
  // onViewChosen 在點擊時才求值,此時同一作用域的 coordinator 已初始化
  const viewControls = createViewControls({
    viewContainer: byId("mapViewFilter"),
    levelContainer: byId("mapLevelFilter"),
    resetButton: byId("mapResetView"),
    fitView: (view) => {
      const bounds = computeViewBounds(districtCollection.features, view);
      cancelViewNavigation();
      if (!bounds) return;
      map.stop();
      const request = new AbortController();
      viewNavigation = request;
      void sheet.whenLayoutSettled(request.signal).then((ready) => {
        if (!ready || viewNavigation !== request) return;
        viewNavigation = null;
        applySheetPadding();
        map.fitBounds(bounds, { padding: 24, duration: 600 });
      });
    },
    applyLevel: (level) => whenLayersReady(() => applyLevelFilter(map, level)),
    onViewChosen: () => coordinator.clearAll(),
    persist: (patch) => saveMapState({ ...loadMapState(), ...patch }),
  });

  const coordinator = createSelectionCoordinator({
    layers: {
      district: {
        select: (id, o) => whenLayersReady(() => districtSelection.select(id, o)),
        clear: () => whenLayersReady(() => districtSelection.clear()),
      },
      point: {
        select: (id, o) => whenLayersReady(() => pointSelection.select(id, o)),
        clear: () => whenLayersReady(() => pointSelection.clear()),
      },
      zone: {
        select: (id, o) => whenLayersReady(() => zoneSelection.select(id, o)),
        clear: () => whenLayersReady(() => zoneSelection.clear()),
      },
      airspace: {
        select: (id, o) => whenLayersReady(() => airspaceSelection.select(id, o)),
        clear: () => whenLayersReady(() => airspaceSelection.clear()),
      },
    },
    render: createPanelRenderers({
      index,
      demoZones,
      filterZones,
      zoneSourceUrl: zoneCollection.metadata.sourceUrl,
      officialMapUrl: metadata.officialSnapshot.officialMapUrl,
      hasCaaLayer: caaCollection !== null,
    }),
    setPanel: (content) => {
      cancelArea();
      cancelPendingQueries();
      queryGeometry.clear();
      // 側欄每換一次內容都先回到保守的 selected;點座標查詢會在 showHits 之後自己設回 point
      panelSource = { kind: "selected" };
      if (content.kind === "empty") sheet.reset();
      else {
        sheet.setTitle(content.title, content.subtitle ?? null);
        sheet.showHits(content.body);
        // 四條查詢路徑(點擊 / 下拉 / 搜尋 / 帶入)的共同出口:手機查到結果就自動半開(規則 20)
        sheet.reveal();
      }
    },
    persist: (patch) => saveMapState({ ...loadMapState(), ...patch }),
    onDistrictChosen: (name) => {
      viewControls.markCustom();
      setDistrictSelectValue(name);
    },
  });

  const pointQueryOptions = {
    zoneSourceUrl: zoneCollection.metadata.sourceUrl,
    officialMapUrl: metadata.officialSnapshot.officialMapUrl,
  };
  const queryAt = (point: [number, number]): PointQueryResult => queryPoint(point, {
    zones: zoneCollection.features, airspace: caaCollection?.features ?? null, districts: districtCollection.features,
  });
  function renderPoint(point: [number, number], query = queryAt(point), sourceNote = ""): void {
    coordinator.clearAll();
    const district = query.district?.properties.name ?? null;
    queryGeometry.setPoint(point);
    sheet.setTitle("查詢位置", district);
    sheet.showHits(buildPointQueryPanel(point, query, pointQueryOptions) + (sourceNote ? `<p class="muted">${sourceNote}</p>` : ""));
    sheet.reveal();
    panelSource = pointSource(point, geometryHits(query, index), district);
    saveMapState({ ...loadMapState(), selectedDistrict: "", selectedPointId: null, selectedZoneId: null });
  }
  const flightArea = wireFlightArea({
    map, data: { zones: zoneCollection.features, airspace: caaCollection?.features ?? null, districts: districtCollection.features },
    options: pointQueryOptions,
    createMarker: (element, point) => createQueryMarker(map, element, point),
    start: () => { cancelPendingQueries(); supersedeViewNavigation(); coordinator.clearAll(); panelSource = { kind: "selected" }; },
    resetPoint: () => { cancelPendingQueries(); supersedeViewNavigation(); coordinator.clearAll(); },
    fit: feature => {
      supersedeViewNavigation();
      if (sheet.getState() === "full") sheet.setState("half");
      const request = new AbortController();
      viewNavigation = request;
      void sheet.whenLayoutSettled(request.signal).then(ready => {
        if (!ready || viewNavigation !== request) return;
        viewNavigation = null;
        applySheetPadding();
        const padding = sheet.measurePadding();
        const canvasTop = map.getCanvas().getBoundingClientRect().top;
        const toolsBottom = byId("areaMode").parentElement!.getBoundingClientRect().bottom;
        const [w, s, e, n] = featureBbox(feature);
        map.fitBounds([[w, s], [e, n]], {
          // MapLibre adds fit padding to the persistent sheet padding already applied above.
          padding: { top: Math.max(0, toolsBottom - canvasTop - padding.top) + 24, right: 24, bottom: 24, left: 24 },
          duration: 450, maxZoom: 17,
        });
      });
    },
    show: (html, status) => { supersedeViewNavigation(); panelSource = { kind: "selected" }; sheet.setTitle("預計飛行範圍", status); sheet.showHits(html); sheet.reveal(); },
  });
  cancelArea = () => { if (flightArea.isActive()) flightArea.leave(); };
  // ---- 地標下拉選單 ----
  populateLandmarkSelect(byId<HTMLSelectElement>("mapPointSelect"), pointCollection.features, (id) => {
    supersedeViewNavigation();
    whenLayersReady(() => pointSelection.select(id));
    coordinator.selectPoint(id);
  });

  // ---- 官方場域下拉(514 處 + 民航局 4 處)----
  const selectOfficialZone = (id: string): void => {
    supersedeViewNavigation();
    whenLayersReady(() => zoneSelection.select(id, { fly: true }));
    coordinator.selectZone(id);
  };
  wireZoneBrowser({
    select: byId<HTMLSelectElement>("mapZoneSelect"),
    zones: zoneCollection.features,
    airspace: caaCollection?.features ?? [],
    onZone: selectOfficialZone,
    onAirspace: (feature) => {
      supersedeViewNavigation();
      const [minLon, minLat, maxLon, maxLat] = featureBbox(feature);
      map.fitBounds(
        [
          [minLon, minLat],
          [maxLon, maxLat],
        ],
        { padding: 48, duration: 600 },
      );
      coordinator.selectAirspace(feature.properties.name);
    },
  });

  // ---- 地點搜尋(A10:本地 29 區+10 地標優先,找不到才 fallback Nominatim)----
  searchStartupGuard?.ready();
  searchStartupGuard = null;
  const searchController = createSearchController({
    form: byId<HTMLFormElement>("mapSearchForm"),
    input: byId<HTMLInputElement>("mapSearchInput"),
    results: byId("mapSearchResults"),
    districtFeatures: districtCollection.features,
    officialZones: zoneCollection.features,
    onSearchStart: () => { if (flightArea.isActive()) coordinator.clearAll(); cancelGps(); supersedeViewNavigation(); queryGeometry.clear(); },
    onResult: (result) => {
      if (result.source === "official-zone" && result.zoneId) {
        selectOfficialZone(result.zoneId);
        return;
      }
      viewControls.markCustom();
      if (result.source !== "district") {
        renderPoint([result.lon, result.lat], undefined, "搜尋來源為概略座標，並非測量位置；請在地圖上確認實際起降點。");
        if (map.isStyleLoaded()) map.flyTo({ center: [result.lon, result.lat], zoom: Math.max(map.getZoom(), 13), duration: 600 });
        return;
      }
      coordinator.clearAll();
      if (map.isStyleLoaded() && result.bounds) map.fitBounds(result.bounds, { padding: 32, duration: 600 });
      // 計畫 25 Task 2(02 文件 W05):搜尋只移動地圖。把「已移到哪裡 + 下一步」寫進抽屜 head,
      // peek 只露 head 一行,使用者不用展開就看得到,也不會蓋住剛移過去的地圖(所以不 reveal)。
      sheet.setTitle(buildSearchLocatedTitle(result.name), SEARCH_NEXT_STEP);
      sheet.showHits('<p>請點選地圖上的預計起降位置查看限制。</p><p class="muted">行政區僅供導航，區內各點適用範圍可能不同。</p>');
      // 搜尋不算選取行政區/場域/標記三者之一,必須明確清掉舊的 selected*Id,
      // 否則會殘留上一次選取的紀錄,重新整理後跑出跟搜尋結果無關的舊面板。
      saveMapState({
        ...loadMapState(),
        view: "custom",
        selectedDistrict: "",
        selectedPointId: null,
        selectedZoneId: null,
      });
    },
  });
  cancelSearch = () => searchController.cancel();
  map.on("remove", () => searchController.destroy());

  // ---- 帶入風險檢查器(行政區 + 風險標記 + 官方場域共用面板,依 data-attribute 分流)----
  wireApplyToChecker({
    panel: byId("mapDetailPanel"),
    index,
    setDistrictSelectValue,
    zoneSourceUrl: zoneCollection.metadata.sourceUrl,
    officialMapUrl: metadata.officialSnapshot.officialMapUrl,
    getPanelSource: () => panelSource,
    setOfficialContext: (context) => {
      state.officialContext = context;
    },
    setSuggestions: (suggestion) => {
      state.suggestion = suggestion;
      renderRiskSuggestions(suggestion);
    },
    onChanged: () => {
      // 不搶欄位焦點:這條路的焦點要落在結果區
      recomputeRisk({ focusFirstError: false });
      // 使用者 2026-09-08 回報「按鈕變成已帶入,但畫面留在地圖」——帶入之後要把人
      // 帶到結果,否則他不知道剛才那一下做了什麼。
      revealRiskResult();
    },
  });

  // ---- GPS「我能在這裡飛嗎」(A8)----
  const gpsController = createGpsController(map, {
    locateButton: byId<HTMLButtonElement>("gpsLocateButton"),
    resultElement: byId("gpsResult"),
    zoneFeatures: zoneCollection.features,
    caaFeatures: caaCollection?.features ?? null,
    districtFeatures: districtCollection.features,
    zoneSourceUrl: zoneCollection.metadata.sourceUrl,
    officialMapUrl: metadata.officialSnapshot.officialMapUrl,
    zoneCountPhrase,
    setMarker: (point) => queryGeometry.setPoint(point),
    renderResult: (point, query) => buildPointQueryPanel(point, query, pointQueryOptions),
    // 按下去的當下就有回應:手機抽屜寫「定位中…」並半開;結果或錯誤到了會把它換掉(計畫 23)
    onLocateStart: () => {
      cancelPendingQueries();
      coordinator.clearAll();
      supersedeViewNavigation();
      panelSource = { kind: "selected" };
      sheet.showGps();
      byId("gpsResult").innerHTML = '<p class="muted">定位中…</p>';
      sheet.reveal();
    },
    beforeRender: () => {
      panelSource = { kind: "selected" };
      sheet.showGps();
      sheet.reveal();
    },
    afterRender: () => sheet.updateScrollHints(),
    // GPS 結果清單也有「帶入」鈕:那是點座標查詢的第二個入口(規則 20)
    onResult: (point, query) => {
      sheet.setTitle("查詢位置", query.district?.properties.name ?? null);
      panelSource = pointSource(point, geometryHits(query, index), query.district?.properties.name ?? null);
    },
  });
  cancelGps = () => gpsController.cancel();

  // ---- 窄螢幕把官方瀏覽下拉搬進「⋯」；教學工具永久留在具名次要入口 ----
  // 這是只依賴 DOM 的 A 段接線:底圖永久無法載入時,場域下拉與 GPS 仍必須可觸及。
  // 不是 display: none:#mapZoneSelect 是 514 處官方場域唯一的鍵盤 / 清單入口,
  // 藏掉等於手機使用者完全沒有辦法瀏覽場域(WCAG 2.1.1,見 toolbarLayout.ts 註解)。
  if (typeof window.matchMedia === "function") {
    createToolbarLayout(window.matchMedia(TOOLBAR_COMPACT_QUERY), {
      anchor: document.querySelector(".map-toolbar__more")!,
      menuAnchor: byId("mapViewFilter"),
      items: [byId("mapZoneSelect")],
    });
  }
  // 計畫 23(A11 / T29):原生 <details> 不會因 Escape 關閉;關了焦點回 summary
  const moreMenu = document.querySelector<HTMLDetailsElement>(".map-toolbar__more")!;
  bindDetailsEscape(moreMenu);

  createViewportPersistence(map, {
    persist: (patch) => saveMapState({ ...loadMapState(), ...patch }),
  });

  // ---- 還原上次狀態 ----
  const hasSavedCamera = restoreCamera(map, savedMapState);
  viewControls.restore(savedMapState, { fitDefault: !hasSavedCamera });
  coordinator.restore(savedMapState);
  // 重載還原上次選取不是「剛查到結果」:restore 走同一個 setPanel 會自動半開,壓回 peek(計畫 23)
  sheet.setState("peek");

  // ---- B 段:需要底圖 style 與圖層 ----
  // 等 'style.load'(樣式解析完成)而非 'load'(額外等待初始視窗圖磚實際渲染完畢)——
  // 加自訂 source/layer 只需要樣式就緒,不需要等圖磚畫完。
  const STYLE_TIMEOUT_MS = 8000;
  const style = waitForStyle(map, STYLE_TIMEOUT_MS);
  if (await style.timedOut) {
    // 第 6 節規則 5:不能靜默。底圖不是資料——GPS 判定與場域面板都還能用,要講清楚,
    // 不能讓使用者以為整個工具壞了,也不能讓空白地圖被讀成「這裡沒有限制」。
    dataStatus.setBasemapDegraded(true);
    await style.ready; // 真的到了再補 B 段;永遠不到就停在這裡,A 段已經可用
    dataStatus.setBasemapDegraded(false);
  }
  perfMark("map:style-loaded");
  repaintMapLayers = addAllMapLayers(map, palette, {
    districts: districtCollection,
    zones: zoneCollection,
    points: pointCollection,
    caa: caaCollection,
  });
  perfMark("map:layers-added");

  // 圖層就緒:把 A 段排隊的高亮/篩選補做完。
  layerGate.markReady();

  // hover 高亮仍是 per-layer;click 改成**一個** handler 看全部命中。
  // 舊做法是三個 per-layer click handler 靠註冊順序「最後贏」,同一點落在兩個法律範圍
  // 只看得到一個——實測交付資料有 586 對重疊、其中 250 對是市府場域 × 民航局空域,
  // 罰則差一個量級,被吃掉的可能正好是重的那個(R2-P2-3)。
  bindDistrictHover(map);
  bindOfficialZoneHover(map);
  bindMarkerHover(map);
  if (caaCollection) bindCaaAirspaceHover(map, CAA_AIRSPACE_FILL_LAYER_ID);

  const clickLayerIds = {
    markers: MARKERS_LAYER_ID,
    airspace: caaCollection ? CAA_AIRSPACE_FILL_LAYER_ID : null,
    // 陣列:市府場域有五個圖層(polygon / 大場域 / 低 zoom 的點),任一命中都算場域
    zones: [...OFFICIAL_ZONE_LAYER_IDS],
    districts: DISTRICTS_FILL_LAYER_ID,
  };

  wireMapClick({
    map,
    layerIds: clickLayerIds,
    meta: index,
    consumeClick: point => flightArea.consumeClick(point),
    // 計畫 21:法律範圍的命中由幾何決定,與 GPS 同一個入口;圖層開關只影響繪製
    queryPoint: (lngLat) =>
      queryPoint(lngLat, {
        zones: zoneCollection.features,
        airspace: caaCollection?.features ?? null,
        districts: districtCollection.features,
      }),
    onHits: (hits, district, lngLat) => {
      supersedeViewNavigation();
      const query = queryAt(lngLat);
      // Actual coordinate hits take precedence over nearby teaching markers or zoomed-out icons.
      if (query.zones.length || query.airspace.length || hits.length === 0) {
        renderPoint(lngLat, query);
        return;
      }
      // 點到低 zoom 的小場域(那時它只是一個點):拉近到看得到 polygon 的層級(規格 §6)
      const first = hits[0]!;
      if (first.kind === "zone" && map.getZoom() < ZONE_DETAIL_MINZOOM) {
        const meta = index.zoneMeta(first.id);
        if (meta) map.flyTo({ center: meta.center, zoom: ZONE_DETAIL_MINZOOM + 1, duration: 600 });
      }
      coordinator.showHits(hits, district);
    },
    // 計畫 25 Task 2(02 文件 W02):市界外不再靜靜地什麼都不做;手機會因此自動半開
    onOutside: (point) => { supersedeViewNavigation(); renderPoint(point); },
  });

  // 展開清單裡的另一項時,地圖上的高亮跟著走(規格 §5.2 最後一條)
  wireHitAccordion(byId("mapDetailPanel"), (kind, id) => {
    whenLayersReady(() => {
      districtSelection.clear();
      pointSelection.clear();
      zoneSelection.clear();
      airspaceSelection.clear();
      if (kind === "zone") zoneSelection.select(id, { fly: false });
      else if (kind === "airspace") airspaceSelection.select(id, { fly: false });
      else pointSelection.select(id, { fly: false });
    });
  });

  // Explicit geometry navigation works from either point results or selected-feature details.
  byId("mapDetailPanel").addEventListener("click", (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-view-map-zone], [data-view-map-airspace], [data-view-map-point]");
    if (!target) return;
    if (flightArea.viewAnnouncement(target)) return;
    const zoneId = target.dataset.viewMapZone;
    const airspaceName = target.dataset.viewMapAirspace;
    const pointId = target.dataset.viewMapPoint;
    if (zoneId) selectOfficialZone(zoneId);
    else if (airspaceName) {
      const feature = caaCollection?.features.find(f => f.properties.name === airspaceName);
      if (!feature) return;
      supersedeViewNavigation();
      coordinator.selectAirspace(airspaceName);
      const [minLon, minLat, maxLon, maxLat] = featureBbox(feature);
      if (map.isStyleLoaded()) map.fitBounds([[minLon, minLat], [maxLon, maxLat]], { padding: 48, duration: 600 });
    } else if (pointId) {
      supersedeViewNavigation();
      whenLayersReady(() => pointSelection.select(pointId));
      coordinator.selectPoint(pointId);
    }
  });

  if (import.meta.env.DEV) {
    // 只給 E2E 用:把經緯度換成 canvas 像素要 map.project()。production build 不會有這行。
    (window as unknown as { __taichungMap?: unknown }).__taichungMap = map;
  }

  // ---- 圖例與圖層開關 ----
  // ---- 圖層浮窗的開合(規格 §7):預設收合,狀態進 mapState ----
  const layersPopover = byId<HTMLDetailsElement>("mapLayersPopover");
  // 計畫 25 Task 1(02 文件 W03):「各面板皆有可見的關閉方式及 Escape 支援」——圖層面板之前只有 ⋯ 有
  bindDetailsEscape(layersPopover);
  layersPopover.open = loadMapState().layersOpen === true;
  layersPopover.addEventListener("toggle", () => {
    saveMapState({ ...loadMapState(), layersOpen: layersPopover.open });
  });
  // 計畫 25 Task 1(02 文件 W03):三個浮動面板同時最多開一個;點面板外的地圖只關面板,
  // 不連帶換掉查詢點(第二次點才查詢)。頁首選單自己的 Escape 與點外側行為不變。
  createPanelGroup([
    ...(navMenuPanel ? [navMenuPanel] : []),
    detailsPanel(moreMenu),
    detailsPanel(layersPopover),
  ]);

  setHtml("mapLegend", buildLegendHtml(buildMapLegendGroups(zoneCollection, caaCollection)));
  createLayerToggleController(map, {
    container: byId("mapLayerToggles"),
    caaAvailable: caaCollection !== null,
    saved: loadMapState().visibleLayers ?? {},
    persist: (visibleLayers) => saveMapState({ ...loadMapState(), visibleLayers }),
  });

  // ---- 3D 地形(A11)----
  createTerrainController(map, byId<HTMLButtonElement>("mapTerrainToggle"));

  perfMark("map:ready");
}

// ---- 事件綁定 ----
function bindEvents(): void {
  byId("riskForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const ok = recomputeRisk({ focusFirstError: true });
    // 計畫 23(規則 20):帶入那條路一直會捲到結果,送出這條路不會——表單與結果上下疊(≤1180)時,
    // 使用者按了「產生風險檢查結果」看不到任何變化(2026-09-11 正式站 375 實測)。桌機並排不捲:
    // scrollIntoView 會把同一列的表單一起捲走。驗證失敗時焦點留在第一個錯誤欄位(計畫 21 契約),不捲。
    if (ok && window.matchMedia?.(RISK_STACKED_QUERY).matches) revealRiskResult();
  });

  // 計畫 22(A03):使用者自己勾或取消一個「建議確認」的格子,就是確認過了——那一格的標記拿掉。
  SUGGESTIBLE_FIELDS.forEach((field) => {
    byId(field).addEventListener("change", () => {
      if (!state.suggestion?.fields.includes(field)) return;
      const fields = state.suggestion.fields.filter((f) => f !== field);
      state.suggestion = fields.length ? { ...state.suggestion, fields } : null;
      renderRiskSuggestions(state.suggestion);
    });
  });

  // 計畫 22(A08):表單任何一格改了,就比對結果與官方限制是否還對應目前的表單。
  // 改前(計畫 21)手動改行政區會**直接清掉**帶入的官方限制——02 文件要求保留並標
  // 「地點已變更,請重新選點查詢」,舊公告帶失效提示,而不是讓它消失。
  // 帶入走的是程式設值(setDistrictSelectValue、清勾選框),不會觸發這兩個事件;
  // 帶入之後一定重算,重算會拿新的表單值當基準。
  const onRiskFormEdited = (): void => {
    const changed = updateStaleFlags();
    // 使用者接著動了表單:「已恢復本次任務」已經說完它要說的
    state.restoredDraftAt = null;
    // applyStaleMarks 只在標記真的要變時才動 DOM(#riskResult 是 aria-live,不能每打一個字就重插)
    applyResultNotices();
    // 還沒送出的修改也要存:離開再回來時,表單要是使用者離開前看到的樣子(計畫 22 Task 4)
    saveCurrentTaskDraft();
    if (!changed) return;
    renderKpisSection();
    renderInsightsSection();
  };
  byId("riskForm").addEventListener("input", onRiskFormEdited);
  byId("riskForm").addEventListener("change", onRiskFormEdited);

  ["zoneDistrictFilter", "zoneTypeFilter", "zoneRiskFilter"].forEach((id) => {
    byId(id).addEventListener("change", renderZoneAnalysisSection);
  });

  byId("exportFilteredZones").addEventListener("click", () => {
    downloadCsv("taichung-filtered-risk-zones.csv", state.filteredZones, tableConfigs.zones.columns);
  });

  byId("scenarioSort").addEventListener("change", renderScenariosSection);
}

document.addEventListener("DOMContentLoaded", init);
