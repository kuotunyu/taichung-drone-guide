// Bootstrap 與編排層。取代 legacy app.js 的 init()/bindEvents()/renderAll()——
// 業務邏輯已抽到 core/ 與 sections/ 的純函式,本檔只做「讀 DOM → 呼叫純函式 → 寫 DOM」
// 與事件綁定,不含任何計分/篩選/排序演算邏輯本身。
// 地圖(#taichung-map)自 Phase A5 起為 MapLibre GL 真實地圖(29 區界);Phase A6 加入
// 20 個風險標記(真實經緯度)+ 等級篩選 + 帶入檢查器工作流;Phase A7 加入官方 515 處圖層;
// Phase A8 加入 GPS「我能在這裡飛嗎」即時 point-in-polygon 判定。
import "./styles/tokens.css";
import "./styles/base.css";

import { byId, downloadCsv, fillSelect, setHtml, setText } from "./core/dom.ts";
import { calculateRisk } from "./core/rules.ts";
import { unique } from "./core/utils.ts";
import { createInitialState, saveChecklist, saveTheme, loadTheme, type AppState } from "./core/store.ts";
import {
  checklistItems,
  districts,
  droneRules,
  droneTypes,
  flightScenarios,
  metadata,
  purposes,
  quizQuestions,
} from "./data/content.ts";
import { demoZones } from "./data/demoZones.ts";
import { createMapDataIndex } from "./map/dataIndex.ts";
import { createSelectionCoordinator } from "./map/selectionCoordinator.ts";
import { buildMapLegendGroups } from "./map/controllers/legend.ts";
import { createLayerToggleController } from "./map/controllers/layerToggles.ts";
import { createViewControls } from "./map/controllers/viewControls.ts";
import { createTerrainController } from "./map/controllers/terrain.ts";
import { populateLandmarkSelect } from "./map/controllers/landmarkSelect.ts";
import { bindZoneSelect } from "./map/controllers/zoneSelect.ts";
import { createViewportPersistence, restoreCamera } from "./map/controllers/viewport.ts";
import { createSearchController } from "./map/controllers/search.ts";
import { bindApplyToChecker } from "./map/controllers/applyToChecker.ts";
import { createGpsController } from "./map/controllers/gps.ts";
import { createDataStatusController } from "./map/controllers/dataStatus.ts";
import { loadValidatedGeoJson } from "./data/loader.ts";
import { perfMark } from "./core/perf.ts";
import { afterFirstPaint } from "./core/frame.ts";
import {
  buildCaaSourceRef,
  buildOfficialSourceRef,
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
import { DISTRICTS_FILL_LAYER_ID, addDistrictsLayers } from "./map/layers/districts.ts";
import { addGpsMarkerLayer, setGpsMarkerPoint } from "./map/layers/gpsMarker.ts";
import { MARKERS_LAYER_ID, addMarkersLayer, applyLevelFilter } from "./map/layers/markers.ts";
import { OFFICIAL_ZONES_FILL_LAYER_ID, addOfficialZonesLayers } from "./map/layers/officialZones.ts";
import {
  CAA_AIRSPACE_FILL_LAYER_ID,
  addCaaAirspaceLayers,
} from "./map/layers/caaAirspace.ts";
import { repaintAllLayers } from "./map/layers/repaint.ts";
import { currentMapTheme, paletteFor, type MapTheme } from "./map/palette.ts";
import { createMapEnlargeController } from "./map/enlarge.ts";
import {
  bindCaaAirspaceHover,
  bindDistrictHover,
  bindMarkerHover,
  bindOfficialZoneHover,
  createDistrictSelection,
  createMarkerSelection,
  createOfficialZoneSelection,
} from "./map/interactions.ts";
import { otherLegalHits, resolveClickHits, type ClickHit } from "./map/clickResolver.ts";
import { computeViewBounds } from "./map/views.ts";
import { featureBbox } from "./core/geo.ts";
import {
  buildDistrictPanel,
  buildCaaAirspacePanel,
  buildLegendHtml,
  buildNoSelectionPanel,
  buildOfficialZonePanel,
  buildOtherHitsHtml,
  buildRiskPointPanel,
  buildZoneSelectOptionsHtml,
} from "./map/panel.ts";
import { loadMapState, saveMapState } from "./map/mapState.ts";

import { buildKpiCards, computeKpiCards, heroOfficialState, heroRiskScore } from "./sections/kpis.ts";
import {
  buildRiskResult,
  getPrimaryDistrict,
  inferRiskFlagsFromText,
  readRiskInput,
} from "./sections/riskChecker.ts";
import { buildRuleCards } from "./sections/ruleCards.ts";
import {
  buildTopZonesList,
  buildZoneTableRows,
  computeZoneDashboardCharts,
  filterZones,
  topRiskZones,
} from "./sections/zoneAnalysis.ts";
import {
  CHECKLIST_EXPORT_COLUMNS,
  buildChecklistExportRows,
  buildChecklistGroups,
  computeChecklistSummary,
} from "./sections/checklist.ts";
import {
  buildScenarioCards,
  getScenarioRows,
  sortScenarioRows,
  type ScenarioSort,
} from "./sections/scenarios.ts";
import { QUIZ_EMPTY_RESULT_HTML, buildQuizForm, buildQuizResult, gradeQuiz } from "./sections/quiz.ts";
import {
  buildPageInfoText,
  buildTableBody,
  buildTableConfigs,
  buildTableHead,
  computeSearchedSortedRows,
  computeTablePage,
  exportFilename,
} from "./sections/dataTables.ts";
import { buildInsightCards, computeInsights } from "./sections/insights.ts";
import { computeStaticContent } from "./sections/staticContent.ts";
import {
  renderBarChart,
  renderDonutChart,
  renderGauge,
  renderWeightChart,
} from "./charts/renderers.ts";

const state: AppState = createInitialState();

// 版次資料一律來自 public/data/*-manifest.json,不從 content.ts 讀寫死的數字。
// 尚未載入時所有依賴它的區塊顯示「載入中」,載入失敗則顯示明確錯誤——絕不退回舊數字,
// 那正是「畫面上兩個相距 40px 的數字互相打架」的來源。
let zonesManifest: ZonesManifest | null = null;
let caaManifest: CaaManifest | null = null;
let manifestError = false;
/** 由 mountMap 設定,讓主題切換時能重繪地圖圖層顏色(深色模式)。 */
let repaintMapLayers: ((theme: MapTheme) => void) | null = null;
/** 由 mountMap 設定。manifest 可能晚於地圖到達,資料橫幅的鮮度提示必須能事後補繪。 */
let refreshMapDataStatus: (() => void) | null = null;

function officialZoneCountValue(): number {
  return zonesManifest ? zonesManifest.zoneCount : 0;
}

function officialZoneCountLabel(): string {
  if (zonesManifest) return `${formatCompactMonth(zonesManifest.effectiveAt)} 官方禁限區`;
  return manifestError ? "官方禁限區(版次載入失敗)" : "官方禁限區(載入中)";
}

function allSources() {
  const official = zonesManifest ? [buildOfficialSourceRef(zonesManifest)] : [];
  const caa = buildCaaSourceRef(caaManifest);
  return [...metadata.sources, ...official, ...(caa ? [caa] : [])];
}
const scenarioRows = getScenarioRows(flightScenarios, demoZones);
const tableConfigs = buildTableConfigs(droneRules, demoZones, scenarioRows);

function init(): void {
  perfMark("init:start");
  applyTheme(loadTheme());
  populateFormOptions();
  renderStaticContent();
  bindEvents();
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
      setHtml("mapDetailPanel", '<p class="notice">地圖載入失敗,請重新整理頁面。其他功能不受影響。</p>');
    });
}

function applyTheme(theme: "light" | "dark"): void {
  document.documentElement.setAttribute("data-theme", theme);
  const nextLabel = theme === "dark" ? "淺色模式" : "深色模式";
  const label = document.getElementById("themeLabel");
  if (label) label.textContent = nextLabel;
  // aria-label 必須包含可見文字(WCAG 2.5.3 Label in Name),故隨可見文字同步更新,
  // 不能只在 HTML 寫死一個不隨狀態變化的固定敘述。
  const button = document.getElementById("themeToggle");
  if (button) button.setAttribute("aria-label", `切換為${nextLabel}`);
  // 地圖圖層顏色寫在 MapLibre paint 屬性裡,不吃 CSS 變數,必須主動重繪;
  // 舊版沒有這一步,深色模式下 29 個區名維持近黑色幾乎看不見。
  repaintMapLayers?.(theme);
}

function populateFormOptions(): void {
  fillSelect("districtInput", districts, false);
  fillSelect("purposeInput", purposes, false);
  fillSelect("zoneDistrictFilter", unique(demoZones, "district"), true);
  fillSelect("zoneTypeFilter", unique(demoZones, "zoneType"), true);
  fillSelect("zoneRiskFilter", ["低", "中", "高", "極高"], true);
}

function renderStaticContent(): void {
  const values = computeStaticContent(allSources(), checklistItems, officialZoneCountValue());
  setText("sourceCount", values.sourceCount);
  setText("checklistCount", values.checklistCount);
  setText("zoneCount", values.zoneCount);
  setHtml("sourceList", values.sourceListHtml);
  // 免責聲明原本在 index.html 與 content.ts 各寫一份,改一邊另一邊會靜默走樣
  setText("footerDisclaimer", metadata.disclaimer);
}

function renderAll(): void {
  renderKpisSection();
  renderRiskResultSection();
  renderRuleCardsSection();
  renderZoneAnalysisSection();
  renderChecklistSection();
  renderChecklistSummarySection();
  renderScenariosSection();
  renderQuizSection();
  renderWeightChartSection();
  renderDataTableSection();
  renderInsightsSection();
}

// ---- KPI ----
function renderKpisSection(): void {
  const cards = computeKpiCards({
    rulesCount: droneRules.length,
    officialZoneCount: officialZoneCountValue(),
    officialZoneLabel: officialZoneCountLabel(),
    checklistCount: checklistItems.length,
    scenarios: scenarioRows,
    lastRisk: state.lastRisk,
  });
  setHtml("kpiGrid", buildKpiCards(cards));
  setText("heroRiskScore", heroRiskScore(state.lastRisk));
  setText("heroOfficialState", heroOfficialState(state.lastRisk));
}

// ---- 風險檢查器 ----
function renderRiskResultSection(): void {
  setHtml("riskResult", buildRiskResult(state.lastRisk));
}

// ---- 法規懶人包 ----
function renderRuleCardsSection(): void {
  setHtml("ruleCards", buildRuleCards(droneRules));
}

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
  setHtml("zoneTableBody", buildZoneTableRows(zones));
  const charts = computeZoneDashboardCharts(zones);
  renderBarChart("zoneTypeChart", charts.zoneType, { limit: 10 });
  renderBarChart("districtChart", charts.district, { limit: 10 });
  renderDonutChart("officialCheckChart", charts.officialCheck);
}

// ---- checklist ----
function renderChecklistSection(): void {
  setHtml("checklistGroups", buildChecklistGroups(checklistItems, state.checkedItems));
}

function renderChecklistSummarySection(): void {
  const summary = computeChecklistSummary(checklistItems, state.checkedItems);
  setText("checklistPercentText", summary.percentText);
  setText("checklistWarning", summary.warningText);
  renderGauge("checklistGauge", summary.percent, "完成率");
}

// ---- 情境範例分析 ----
function renderScenariosSection(): void {
  const sort = byId<HTMLSelectElement>("scenarioSort").value as ScenarioSort;
  setHtml("scenarioCards", buildScenarioCards(sortScenarioRows(scenarioRows, sort)));
}

// ---- 安全知識測驗 ----
function renderQuizSection(): void {
  setHtml("quizForm", buildQuizForm(quizQuestions));
}

function submitQuiz(event: SubmitEvent): void {
  event.preventDefault();
  const answers: Record<string, number> = {};
  quizQuestions.forEach((question) => {
    const selected = document.querySelector<HTMLInputElement>(`input[name="${question.id}"]:checked`);
    if (selected) answers[question.id] = Number(selected.value);
  });
  setHtml("quizResult", buildQuizResult(gradeQuiz(quizQuestions, answers)));
}

// ---- 重量級距圖(法規區)----
// 原 #charts 區塊 5 張圖中唯一不重複的一張:另外 4 張與 §5 場域分析 / §6 checklist /
// §7 情境是同一份 demo 資料的重畫(zoneAnalysis.ts:60 與 chartsSection.ts:21 是同一個計算)。
function renderWeightChartSection(): void {
  renderWeightChart("chartWeights", droneTypes);
}

// ---- 資料表 ----
function renderDataTableSection(): void {
  const config = tableConfigs[state.activeTable];
  const tableState = state.table[state.activeTable];
  const page = computeTablePage(config, tableState);
  tableState.page = page.page;

  setHtml("dataTableHead", buildTableHead(config.columns, tableState));
  setHtml("dataTableBody", buildTableBody(page.rows, config.columns));
  setText("pageInfo", buildPageInfoText(page));
  byId<HTMLButtonElement>("prevPage").disabled = page.page <= 1;
  byId<HTMLButtonElement>("nextPage").disabled = page.page >= page.totalPages;
}

function exportCurrentTable(): void {
  const config = tableConfigs[state.activeTable];
  const tableState = state.table[state.activeTable];
  const rows = computeSearchedSortedRows(config, tableState);
  downloadCsv(exportFilename(state.activeTable), rows, config.columns);
}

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
  });
  setHtml("insightList", buildInsightCards(insights));
}

// ---- 地圖(A5:MapLibre 底圖 + 29 區界;A6:20 個風險標記 + 篩選 + 帶入檢查器;
// A7:官方 515 處圖層;A8:GPS 即時判定)----

type MapEngineModule = typeof import("./map/engine.ts");

interface MapData {
  createMapEngine: MapEngineModule["createMapEngine"];
  districtCollection: DistrictCollection;
  pointCollection: RiskPointCollection;
  zoneCollection: OfficialZoneCollection;
  caaCollection: CaaAirspaceCollection | null;
}

/** 只做網路與驗證,不碰 DOM、不碰 MapLibre。可以在首屏之前就開始。 */
async function loadMapData(): Promise<MapData> {
  const [{ createMapEngine }, districtCollection, pointCollection, zoneCollection] = await Promise.all([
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
  return { createMapEngine, districtCollection, pointCollection, zoneCollection, caaCollection };
}

/** 掛 MapLibre、加圖層、接線。這是啟動路徑最重的一段,呼叫端要把它排在第一幀之後。 */
async function mountMap(data: MapData): Promise<void> {
  const { createMapEngine, districtCollection, pointCollection, zoneCollection, caaCollection } = data;

  // 函式而非 const:manifest 可能在 mountMap 之後才到,每次取用都要看當下的值
  function zoneCountPhrase(): string {
    return zonesManifest
      ? officialZonePhrase(zonesManifest)
      : `臺中市政府公告的 ${zoneCollection.metadata.zoneCount} 處禁限飛區`;
  }

  const dataStatus = createDataStatusController({
    element: byId("mapDataStatus"),
    zones: zoneCollection.metadata,
    caa: caaCollection,
    getManifest: () => zonesManifest,
  });
  refreshMapDataStatus = () => dataStatus.refresh();

  const map = createMapEngine("map");
  const savedMapState = loadMapState();

  let palette = paletteFor(currentMapTheme());

  // ---- A 段:不需要底圖 style 就能做的接線 ----
  // 底圖(OpenFreeMap)不可達時 style.load 永遠不來。接手時整個 mountMap 都排在它後面,
  // 於是 GPS 判定、場域下拉、搜尋這些根本不需要底圖的功能也一起不初始化,使用者看到
  // 「地圖載入失敗」就以為整個工具壞了(docs/ROADMAP.md R2-P2-4)。這一段只用資料與 DOM。
  //
  // 圖層還沒加時呼叫 setFeatureState / setFilter 會拋錯,所以這類動作先排隊,
  // B 段完成後補做:面板文字立刻出現,地圖上的高亮晚一點到。
  let layersReady = false;
  const pendingAfterLayers: (() => void)[] = [];
  function whenLayersReady(action: () => void): void {
    if (layersReady) action();
    else pendingAfterLayers.push(action);
  }

  const districtSelection = createDistrictSelection(map, districtCollection.features);
  const pointSelection = createMarkerSelection(map, pointCollection.features);
  const zoneSelection = createOfficialZoneSelection(map, zoneCollection.features);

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
  // onViewChosen 在點擊時才求值,此時同一作用域的 coordinator 已初始化
  const viewControls = createViewControls({
    viewContainer: byId("mapViewFilter"),
    levelContainer: byId("mapLevelFilter"),
    resetButton: byId("mapResetView"),
    fitView: (view) => {
      const bounds = computeViewBounds(districtCollection.features, view);
      if (bounds) map.fitBounds(bounds, { padding: 24, duration: 600 });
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
    },
    render: {
      district: (name) => {
        const district = index.district(name);
        if (!district) return null;
        const relatedZones = filterZones(demoZones, { district: name, zoneType: "", riskLevel: "" });
        return buildDistrictPanel(name, district.group, relatedZones);
      },
      point: (id) => {
        const point = index.point(id);
        return point ? buildRiskPointPanel(point) : null;
      },
      zone: (id) => {
        const zone = index.zone(id);
        return zone
          ? buildOfficialZonePanel(
              zone,
              zoneCollection.metadata.sourceUrl,
              metadata.officialSnapshot.officialMapUrl,
              zoneCountPhrase(),
            )
          : null;
      },
      airspace: (name) => {
        const airspace = index.airspace(name);
        return airspace ? buildCaaAirspacePanel(airspace, metadata.officialSnapshot.officialMapUrl) : null;
      },
      none: buildNoSelectionPanel,
    },
    setPanel: (html) => setHtml("mapDetailPanel", html),
    persist: (patch) => saveMapState({ ...loadMapState(), ...patch }),
    onDistrictChosen: (name) => {
      viewControls.markCustom();
      setDistrictSelectValue(name);
    },
  });




  // ---- 放大檢視(燈箱式)----
  // 狀態機/aria 對話框語意/Escape/Tab 焦點循環全在 map/enlarge.ts(可於 jsdom 單元
  // 測試,設計史與行為說明見該檔檔頭);這裡只負責接上真實元素與 MapLibre 的 resize。
  createMapEnlargeController(
    { board: byId("mapBoard"), toggle: byId<HTMLButtonElement>("mapEnlargeToggle") },
    { onResize: () => map.resize() },
  );

  // ---- 地標下拉選單 ----
  populateLandmarkSelect(byId<HTMLSelectElement>("mapPointSelect"), pointCollection.features, (id) => {
    whenLayersReady(() => pointSelection.select(id));
    coordinator.selectPoint(id);
  });

  // ---- 官方場域下拉(514 處 + 民航局 4 處)----
  // 鍵盤使用者選取官方場域的唯一路徑:接手時只有 canvas 點擊,沒有任何鍵盤入口。
  const zoneSelect = byId<HTMLSelectElement>("mapZoneSelect");
  zoneSelect.insertAdjacentHTML(
    "beforeend",
    buildZoneSelectOptionsHtml(zoneCollection.features, caaCollection?.features ?? []),
  );
  bindZoneSelect(zoneSelect, {
    onZone: (id) => {
      whenLayersReady(() => zoneSelection.select(id, { fly: true }));
      coordinator.selectZone(id);
    },
    onAirspace: (name) => {
      // 民航局只有 4 筆,線性 find 可接受(市府 514 處走 dataIndex 的 Map)。
      const feature = caaCollection?.features.find((f) => f.properties.name === name);
      if (!feature) return;
      const [minLon, minLat, maxLon, maxLat] = featureBbox(feature);
      map.fitBounds(
        [
          [minLon, minLat],
          [maxLon, maxLat],
        ],
        { padding: 48, duration: 600 },
      );
      coordinator.selectAirspace(name);
    },
  });

  // ---- 地點搜尋(A10:本地 29 區+10 地標優先,找不到才 fallback Nominatim)----
  createSearchController({
    form: byId<HTMLFormElement>("mapSearchForm"),
    input: byId<HTMLInputElement>("mapSearchInput"),
    results: byId("mapSearchResults"),
    districtFeatures: districtCollection.features,
    onResult: (result) => {
      coordinator.clearAll();
      if (result.bounds) {
        map.fitBounds(result.bounds, { padding: 32, duration: 600 });
      } else {
        map.flyTo({ center: [result.lon, result.lat], zoom: Math.max(map.getZoom(), 13), duration: 600 });
      }
      viewControls.markCustom();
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

  // ---- 帶入風險檢查器(行政區 + 風險標記 + 官方場域共用面板,依 data-attribute 分流)----
  function applyInferredFlags(inferenceText: string): void {
    const nightInput = document.getElementById("nightInput") as HTMLInputElement;
    const flags = inferRiskFlagsFromText(inferenceText, nightInput.checked);
    (document.getElementById("airportInput") as HTMLInputElement).checked = flags.nearAirport;
    (document.getElementById("crowdInput") as HTMLInputElement).checked = flags.nearCrowd;
    (document.getElementById("roadInput") as HTMLInputElement).checked = flags.nearRoad;
    (document.getElementById("buildingInput") as HTMLInputElement).checked = flags.nearBuilding;
    nightInput.checked = flags.isNight;
    state.lastRisk = calculateRisk(readRiskInput(), demoZones);
    renderRiskResultSection();
    renderKpisSection();
    renderInsightsSection();
  }

  bindApplyToChecker({
    panel: byId("mapDetailPanel"),
    index,
    onDistrict: (name) => {
      setDistrictSelectValue(name);
      state.lastRisk = calculateRisk(readRiskInput(), demoZones);
      renderRiskResultSection();
      renderKpisSection();
      renderInsightsSection();
    },
    onPoint: (point) => {
      const primaryDistrict = getPrimaryDistrict(point.district);
      if (primaryDistrict) setDistrictSelectValue(primaryDistrict);
      applyInferredFlags([point.title, point.district, point.category, point.reason].join(" "));
    },
    onZone: (zone) => {
      if (zone.district) setDistrictSelectValue(zone.district);
      applyInferredFlags([zone.name, zone.district, zone.restrictionText].join(" "));
    },
  });

  // ---- GPS「我能在這裡飛嗎」(A8)----
  createGpsController(map, {
    locateButton: byId<HTMLButtonElement>("gpsLocateButton"),
    clickModeButton: byId<HTMLButtonElement>("gpsClickModeButton"),
    resultElement: byId("gpsResult"),
    zoneFeatures: zoneCollection.features,
    caaFeatures: caaCollection?.features ?? null,
    zoneSourceUrl: zoneCollection.metadata.sourceUrl,
    officialMapUrl: metadata.officialSnapshot.officialMapUrl,
    zoneCountPhrase,
    setMarker: (point) => setGpsMarkerPoint(map, point),
  });

  createViewportPersistence(map, {
    persist: (patch) => saveMapState({ ...loadMapState(), ...patch }),
  });

  // ---- 還原上次狀態 ----
  const hasSavedCamera = restoreCamera(map, savedMapState);
  viewControls.restore(savedMapState, { fitDefault: !hasSavedCamera });
  coordinator.restore(savedMapState);

  // ---- B 段:需要底圖 style 與圖層 ----
  // 等 'style.load'(樣式解析完成)而非 'load'(額外等待初始視窗圖磚實際渲染完畢)——
  // 加自訂 source/layer 只需要樣式就緒,不需要等圖磚畫完。
  const STYLE_TIMEOUT_MS = 8000;
  const styleReady = new Promise<void>((resolve) => {
    if (map.isStyleLoaded()) resolve();
    else map.once("style.load", () => resolve());
  });
  const timedOut = await Promise.race([
    styleReady.then(() => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(true), STYLE_TIMEOUT_MS)),
  ]);
  if (timedOut) {
    // 第 6 節規則 5:不能靜默。底圖不是資料——GPS 判定與場域面板都還能用,要講清楚,
    // 不能讓使用者以為整個工具壞了,也不能讓空白地圖被讀成「這裡沒有限制」。
    byId("mapDataStatus").insertAdjacentHTML(
      "beforeend",
      '<span class="data-status-line">底圖暫時無法載入(可能是網路或 OpenFreeMap 服務問題);' +
        "GPS 查詢與場域下拉不受影響,底圖恢復後會自動出現。</span>",
    );
    await styleReady; // 真的到了再補 B 段;永遠不到就停在這裡,A 段已經可用
  }
  perfMark("map:style-loaded");
  addDistrictsLayers(map, districtCollection, palette);
  addOfficialZonesLayers(map, zoneCollection, palette);
  if (caaCollection) addCaaAirspaceLayers(map, caaCollection, palette);
  addMarkersLayer(map, pointCollection, palette);
  addGpsMarkerLayer(map, palette);
  perfMark("map:layers-added");

  // 主題切換時重繪:MapLibre 的 paint 屬性不吃 CSS 變數,必須主動更新。
  repaintMapLayers = (theme) => {
    palette = paletteFor(theme);
    repaintAllLayers(map, palette);
  };

  // 圖層就緒:把 A 段排隊的高亮/篩選補做完。
  layersReady = true;
  for (const action of pendingAfterLayers) action();
  pendingAfterLayers.length = 0;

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
    zones: OFFICIAL_ZONES_FILL_LAYER_ID,
    districts: DISTRICTS_FILL_LAYER_ID,
  };

  function applyHit(hit: ClickHit): void {
    if (hit.kind === "marker") {
      pointSelection.select(hit.id, { fly: false });
      coordinator.selectPoint(hit.id);
    } else if (hit.kind === "airspace") {
      coordinator.selectAirspace(hit.id);
    } else if (hit.kind === "zone") {
      zoneSelection.select(hit.id, { fly: false });
      coordinator.selectZone(hit.id);
    } else {
      districtSelection.select(hit.id);
      coordinator.selectDistrict(hit.id);
    }
  }

  function hitLabel(hit: ClickHit): string {
    if (hit.kind === "zone") {
      const zone = index.zone(hit.id);
      return zone ? `${zone.id} ${zone.name}` : hit.id;
    }
    const airspace = index.airspace(hit.id);
    return airspace ? `${airspace.color} ${airspace.name}` : hit.id;
  }

  map.on("click", (event) => {
    const layers = Object.values(clickLayerIds).filter(
      (id): id is string => id !== null && map.getLayer(id) !== undefined,
    );
    const hits = resolveClickHits(
      map.queryRenderedFeatures(event.point, { layers }) as never,
      clickLayerIds,
    );
    const primary = hits[0];
    if (!primary) return;
    applyHit(primary);
    const others = otherLegalHits(hits).map((hit) => ({
      kind: hit.kind as "zone" | "airspace",
      id: hit.id,
      label: hitLabel(hit),
    }));
    if (others.length) byId("mapDetailPanel").insertAdjacentHTML("afterbegin", buildOtherHitsHtml(others));
  });

  // 清單裡的按鈕:切換主選取。用事件委派,因為面板內容每次選取都會被整個換掉。
  byId("mapDetailPanel").addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-map-hit]");
    if (!button) return;
    const [kind, ...rest] = (button.getAttribute("data-map-hit") ?? "").split(":");
    const id = rest.join(":");
    if ((kind === "zone" || kind === "airspace") && id) applyHit({ kind, id });
  });

  if (import.meta.env.DEV) {
    // 只給 E2E 用:把經緯度換成 canvas 像素要 map.project()。production build 不會有這行。
    (window as unknown as { __taichungMap?: unknown }).__taichungMap = map;
  }

  // ---- 圖例與圖層開關 ----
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
  byId("themeToggle").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    saveTheme(next);
  });

  byId("riskForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.lastRisk = calculateRisk(readRiskInput(), demoZones);
    renderRiskResultSection();
    renderKpisSection();
    renderInsightsSection();
  });

  ["zoneDistrictFilter", "zoneTypeFilter", "zoneRiskFilter"].forEach((id) => {
    byId(id).addEventListener("change", renderZoneAnalysisSection);
  });

  byId("exportFilteredZones").addEventListener("click", () => {
    downloadCsv("taichung-filtered-risk-zones.csv", state.filteredZones, tableConfigs.zones.columns);
  });

  byId("checklistGroups").addEventListener("change", (event) => {
    const target = event.target as HTMLElement;
    if (!target.matches('input[type="checkbox"][data-check-id]')) return;
    const id = target.getAttribute("data-check-id");
    if (!id) return;
    if ((target as HTMLInputElement).checked) state.checkedItems.add(id);
    else state.checkedItems.delete(id);
    saveChecklist(state);
    renderChecklistSummarySection();
    renderInsightsSection();
  });

  byId("resetChecklist").addEventListener("click", () => {
    state.checkedItems = new Set();
    saveChecklist(state);
    renderChecklistSection();
    renderChecklistSummarySection();
    renderInsightsSection();
  });

  byId("exportChecklist").addEventListener("click", () => {
    downloadCsv(
      "taichung-drone-checklist.csv",
      buildChecklistExportRows(checklistItems, state.checkedItems),
      CHECKLIST_EXPORT_COLUMNS,
    );
  });

  byId("scenarioSort").addEventListener("change", renderScenariosSection);

  byId("quizForm").addEventListener("submit", submitQuiz);
  byId("resetQuiz").addEventListener("click", () => {
    renderQuizSection();
    setHtml("quizResult", QUIZ_EMPTY_RESULT_HTML);
  });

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
    renderDataTableSection();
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
    renderDataTableSection();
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
    renderDataTableSection();
  });

  byId("prevPage").addEventListener("click", () => {
    state.table[state.activeTable].page -= 1;
    renderDataTableSection();
  });

  byId("nextPage").addEventListener("click", () => {
    state.table[state.activeTable].page += 1;
    renderDataTableSection();
  });

  byId("exportTable").addEventListener("click", exportCurrentTable);
}

document.addEventListener("DOMContentLoaded", init);
