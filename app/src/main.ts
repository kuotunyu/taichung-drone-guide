// Bootstrap 與編排層。取代 legacy app.js 的 init()/bindEvents()/renderAll()——
// 業務邏輯已抽到 core/ 與 sections/ 的純函式,本檔只做「讀 DOM → 呼叫純函式 → 寫 DOM」
// 與事件綁定,不含任何計分/篩選/排序演算邏輯本身。
// 地圖(#taichung-map)自 Phase A5 起為 MapLibre GL 真實地圖(29 區界);Phase A6 加入
// 20 個風險標記(真實經緯度)+ 等級篩選 + 帶入檢查器工作流;Phase A7 加入官方 515 處圖層;
// Phase A8 加入 GPS「我能在這裡飛嗎」即時 point-in-polygon 判定。
import "./styles/tokens.css";
import "./styles/base.css";

import { byId, downloadCsv, fillSelect, setHtml, setText } from "./core/dom.ts";
import { findMatchingZones } from "./core/geo.ts";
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
import { loadValidatedGeoJson } from "./data/loader.ts";
import { districtCollectionSchema, officialZoneCollectionSchema, riskPointCollectionSchema } from "./data/schema.ts";
// createMapEngine 動態載入(見 initMap):它是唯一實際引入 maplibre-gl 執行期程式碼的模組
// (其餘 map/* 檔案只以 `import type` 引用 maplibregl 型別,建置時會被消除),
// 動態載入讓 maplibre-gl(~1MB)獨立成一個 chunk,不拖慢首屏其餘 10 個 section 的載入。
import { addDistrictsLayers } from "./map/layers/districts.ts";
import { addGpsMarkerLayer, setGpsMarkerPoint } from "./map/layers/gpsMarker.ts";
import { addMarkersLayer, applyLevelFilter } from "./map/layers/markers.ts";
import { addOfficialZonesLayers } from "./map/layers/officialZones.ts";
import { addTerrainSource, disableTerrain, enableTerrain, TERRAIN_SOURCE_ID } from "./map/layers/terrain.ts";
import { createMapEnlargeController } from "./map/enlarge.ts";
import {
  bindDistrictClickAndHover,
  bindMarkerClickAndHover,
  bindOfficialZoneClickAndHover,
  createDistrictSelection,
  createMarkerSelection,
  createOfficialZoneSelection,
} from "./map/interactions.ts";
import { computeViewBounds, type ViewKey } from "./map/views.ts";
import { geolocationErrorMessage, getCurrentPosition } from "./map/geolocate.ts";
import { searchPlace, type SearchResult } from "./map/search.ts";
import {
  buildDataStatusHtml,
  buildDistrictPanel,
  buildGpsErrorHtml,
  buildGpsPromptHtml,
  buildGpsResultHtml,
  buildLevelFilterButtonsHtml,
  buildNoSelectionPanel,
  buildOfficialZonePanel,
  buildRiskPointPanel,
  buildSearchConfirmationHtml,
  buildSearchResultsHtml,
  buildViewButtonsHtml,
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
import { computeChartsSectionData } from "./sections/chartsSection.ts";
import { computeStaticContent } from "./sections/staticContent.ts";
import {
  renderBarChart,
  renderDistribution,
  renderDonutChart,
  renderGauge,
  renderWeightChart,
} from "./charts/renderers.ts";

const state: AppState = createInitialState();
const scenarioRows = getScenarioRows(flightScenarios, demoZones);
const tableConfigs = buildTableConfigs(droneRules, demoZones, scenarioRows);

function init(): void {
  applyTheme(loadTheme());
  populateFormOptions();
  renderStaticContent();
  bindEvents();
  renderAll();
  // 地圖需要非同步載入 districts.geojson + 等待 MapLibre 'load' 事件,
  // 與其餘同步渲染的區塊分開,失敗也不應阻塞頁面其他部分。
  initMap().catch((error: unknown) => {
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
}

function populateFormOptions(): void {
  fillSelect("districtInput", districts, false);
  fillSelect("purposeInput", purposes, false);
  fillSelect("zoneDistrictFilter", unique(demoZones, "district"), true);
  fillSelect("zoneTypeFilter", unique(demoZones, "zoneType"), true);
  fillSelect("zoneRiskFilter", ["低", "中", "高", "極高"], true);
}

function renderStaticContent(): void {
  const values = computeStaticContent(metadata, checklistItems, demoZones.length);
  setText("sourceCount", values.sourceCount);
  setText("checklistCount", values.checklistCount);
  setText("zoneCount", values.zoneCount);
  setHtml("sourceList", values.sourceListHtml);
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
  renderChartsSection();
  renderDataTableSection();
  renderInsightsSection();
}

// ---- KPI ----
function renderKpisSection(): void {
  const cards = computeKpiCards({
    rulesCount: droneRules.length,
    officialZoneCount: metadata.officialSnapshot.officialZoneCount || demoZones.length,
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
  renderGauge("chartChecklistGauge", summary.percent, "完成率");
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

// ---- 圖表區 ----
function renderChartsSection(): void {
  const data = computeChartsSectionData(demoZones, scenarioRows, droneTypes);
  renderBarChart("chartZoneTypes", data.zoneTypes, { limit: 10 });
  renderDonutChart("chartRiskLevels", data.riskLevels);
  renderDistribution("chartScenarioDistribution", data.scenarioDistribution);
  renderWeightChart("chartWeights", data.droneTypes);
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
    officialSnapshot: metadata.officialSnapshot,
    lastRisk: state.lastRisk,
  });
  setHtml("insightList", buildInsightCards(insights));
}

// ---- 地圖(A5:MapLibre 底圖 + 29 區界;A6:20 個風險標記 + 篩選 + 帶入檢查器;
// A7:官方 515 處圖層;A8:GPS 即時判定)----
let currentMapView: ViewKey | "custom" = "all";
let currentQueryLevel = "all";

async function initMap(): Promise<void> {
  const [{ createMapEngine }, districtCollection, pointCollection, zoneCollection] = await Promise.all([
    import("./map/engine.ts"),
    loadValidatedGeoJson("./data/districts.geojson", districtCollectionSchema),
    loadValidatedGeoJson("./data/risk-points.geojson", riskPointCollectionSchema),
    loadValidatedGeoJson("./data/no-fly-zones.geojson", officialZoneCollectionSchema),
  ]);
  // 官方圖層的資料狀態橫幅獨立於地圖渲染,資料一到就能顯示,不用等 MapLibre 就緒。
  setHtml("mapDataStatus", buildDataStatusHtml(zoneCollection.metadata));

  const map = createMapEngine("map");
  const savedMapState = loadMapState();

  // 等 'style.load'(樣式解析完成)而非 'load'(額外等待初始視窗圖磚實際渲染完畢)——
  // 加自訂 source/layer 只需要樣式就緒,不需要等圖磚畫完,這樣使用者能更快開始互動。
  await new Promise<void>((resolve) => {
    if (map.isStyleLoaded()) resolve();
    else map.once("style.load", () => resolve());
  });
  addDistrictsLayers(map, districtCollection);
  addOfficialZonesLayers(map, zoneCollection);
  addMarkersLayer(map, pointCollection);
  addGpsMarkerLayer(map);
  addTerrainSource(map);

  const districtSelection = createDistrictSelection(map, districtCollection.features);
  const pointSelection = createMarkerSelection(map, pointCollection.features);
  const zoneSelection = createOfficialZoneSelection(map, zoneCollection.features);

  function findGroup(name: string) {
    return districtCollection.features.find((f) => f.properties.name === name)?.properties.group;
  }
  function findPoint(id: string) {
    return pointCollection.features.find((f) => f.properties.id === id)?.properties;
  }
  function findZone(id: string) {
    return zoneCollection.features.find((f) => f.properties.id === id)?.properties;
  }

  function setDistrictSelectValue(name: string): void {
    const districtSelect = document.getElementById("districtInput") as HTMLSelectElement | null;
    if (districtSelect) districtSelect.value = name;
  }

  function onDistrictSelected(name: string, persist = true): void {
    pointSelection.clear();
    zoneSelection.clear();
    const group = findGroup(name);
    const relatedZones = filterZones(demoZones, { district: name, zoneType: "", riskLevel: "" });
    setHtml("mapDetailPanel", group ? buildDistrictPanel(name, group, relatedZones) : buildNoSelectionPanel());
    currentMapView = "custom";
    updateViewButtonsActiveState();
    setDistrictSelectValue(name);
    if (persist) {
      saveMapState({
        ...loadMapState(),
        selectedDistrict: name,
        selectedPointId: null,
        selectedZoneId: null,
        view: "custom",
      });
    }
  }

  function onPointSelected(id: string, persist = true): void {
    districtSelection.clear();
    zoneSelection.clear();
    const point = findPoint(id);
    if (!point) return;
    setHtml("mapDetailPanel", buildRiskPointPanel(point));
    if (persist) {
      saveMapState({ ...loadMapState(), selectedPointId: id, selectedDistrict: "", selectedZoneId: null });
    }
  }

  function onZoneSelected(id: string, persist = true): void {
    districtSelection.clear();
    pointSelection.clear();
    const zone = findZone(id);
    if (!zone) return;
    setHtml(
      "mapDetailPanel",
      buildOfficialZonePanel(zone, zoneCollection.metadata.sourceUrl, metadata.officialSnapshot.officialMapUrl),
    );
    if (persist) {
      saveMapState({ ...loadMapState(), selectedZoneId: id, selectedDistrict: "", selectedPointId: null });
    }
  }

  // 註冊順序刻意為 district → zone → marker:三層在地理上互相重疊(見 interactions.ts
  // bindOfficialZoneClickAndHover 註解),同一次點擊可能三個 click handler 都觸發,
  // MapLibre 依註冊順序依序呼叫,故越具體的圖層越晚註冊,讓它的面板內容覆寫掉籠統的那層。
  bindDistrictClickAndHover(map, districtSelection, (name) => onDistrictSelected(name));
  bindOfficialZoneClickAndHover(map, zoneSelection, (id) => onZoneSelected(id));
  bindMarkerClickAndHover(map, pointSelection, (id) => onPointSelected(id));

  // ---- 視角按鈕 ----
  setHtml("mapViewFilter", '<span>視角</span>' + buildViewButtonsHtml());
  function updateViewButtonsActiveState(): void {
    document.querySelectorAll<HTMLElement>("[data-map-view]").forEach((button) => {
      button.classList.toggle("active", button.getAttribute("data-map-view") === currentMapView);
    });
  }
  function flyToView(view: ViewKey): void {
    const bounds = computeViewBounds(districtCollection.features, view);
    if (bounds) map.fitBounds(bounds, { padding: 24, duration: 600 });
  }
  byId("mapViewFilter").addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-map-view]");
    if (!button) return;
    const view = button.getAttribute("data-map-view") as ViewKey;
    flyToView(view);
    currentMapView = view;
    districtSelection.clear();
    pointSelection.clear();
    zoneSelection.clear();
    setHtml("mapDetailPanel", buildNoSelectionPanel());
    updateViewButtonsActiveState();
    saveMapState({ ...loadMapState(), view, selectedDistrict: "", selectedPointId: null, selectedZoneId: null });
  });

  byId("mapResetView").addEventListener("click", () => {
    flyToView("all");
    currentMapView = "all";
    districtSelection.clear();
    pointSelection.clear();
    zoneSelection.clear();
    setHtml("mapDetailPanel", buildNoSelectionPanel());
    updateViewButtonsActiveState();
    saveMapState({ ...loadMapState(), view: "all", selectedDistrict: "", selectedPointId: null, selectedZoneId: null });
  });

  // ---- 等級篩選 ----
  setHtml("mapLevelFilter", buildLevelFilterButtonsHtml());
  function updateLevelButtonsActiveState(): void {
    document.querySelectorAll<HTMLElement>("[data-map-level]").forEach((button) => {
      button.classList.toggle("active", button.getAttribute("data-map-level") === currentQueryLevel);
    });
  }
  byId("mapLevelFilter").addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-map-level]");
    if (!button) return;
    currentQueryLevel = button.getAttribute("data-map-level") ?? "all";
    applyLevelFilter(map, currentQueryLevel);
    updateLevelButtonsActiveState();
    saveMapState({ ...loadMapState(), queryLevel: currentQueryLevel });
  });

  // ---- 3D 地形(A11)----
  let terrainEnabled = false;
  const terrainToggle = byId<HTMLButtonElement>("mapTerrainToggle");
  function updateTerrainButtonState(): void {
    terrainToggle.classList.toggle("active", terrainEnabled);
    terrainToggle.setAttribute("aria-pressed", terrainEnabled ? "true" : "false");
  }
  terrainToggle.addEventListener("click", () => {
    terrainEnabled = !terrainEnabled;
    if (terrainEnabled) enableTerrain(map);
    else disableTerrain(map);
    updateTerrainButtonState();
  });
  updateTerrainButtonState();
  // 地形圖磚(AWS Terrarium)載入失敗時優雅退化回 2D,不讓使用者卡在一片空白或錯誤畫面——
  // sourceId 是 MapLibre Style 內部在事件冒泡時附加的執行期欄位,型別定義本身沒有聲明,
  // 故用型別斷言讀取(見 node_modules/maplibre-gl/src/style/style.ts setEventedParent)。
  map.on("error", (event) => {
    const sourceId = (event as unknown as { sourceId?: string }).sourceId;
    if (sourceId === TERRAIN_SOURCE_ID && terrainEnabled) {
      console.warn("地形圖磚載入失敗,已自動退回 2D 視角。", event.error);
      terrainEnabled = false;
      disableTerrain(map);
      updateTerrainButtonState();
    }
  });

  // ---- 放大檢視(燈箱式)----
  // 狀態機/aria 對話框語意/Escape/Tab 焦點循環全在 map/enlarge.ts(可於 jsdom 單元
  // 測試,設計史與行為說明見該檔檔頭);這裡只負責接上真實元素與 MapLibre 的 resize。
  createMapEnlargeController(
    { board: byId("mapBoard"), toggle: byId<HTMLButtonElement>("mapEnlargeToggle") },
    { onResize: () => map.resize() },
  );

  // ---- 地標下拉選單 ----
  const pointSelect = byId<HTMLSelectElement>("mapPointSelect");
  pointCollection.features.forEach((feature) => {
    const option = document.createElement("option");
    option.value = feature.properties.id;
    option.textContent = feature.properties.title;
    pointSelect.appendChild(option);
  });
  pointSelect.addEventListener("change", () => {
    if (!pointSelect.value) return;
    pointSelection.select(pointSelect.value);
    onPointSelected(pointSelect.value);
  });

  // ---- 地點搜尋(A10:本地 29 區+10 地標優先,找不到才 fallback Nominatim)----
  let lastSearchResults: SearchResult[] = [];

  function flyToSearchResult(result: SearchResult): void {
    districtSelection.clear();
    zoneSelection.clear();
    pointSelection.clear();
    if (result.bounds) {
      map.fitBounds(result.bounds, { padding: 32, duration: 600 });
    } else {
      map.flyTo({ center: [result.lon, result.lat], zoom: Math.max(map.getZoom(), 13), duration: 600 });
    }
    setHtml("mapSearchResults", buildSearchConfirmationHtml(result));
    currentMapView = "custom";
    updateViewButtonsActiveState();
    setHtml("mapDetailPanel", buildNoSelectionPanel());
    // 搜尋不算選取行政區/場域/標記三者之一,必須明確清掉舊的 selected*Id,
    // 否則會殘留上一次選取的紀錄,重新整理後跑出跟搜尋結果無關的舊面板。
    saveMapState({
      ...loadMapState(),
      view: "custom",
      selectedDistrict: "",
      selectedPointId: null,
      selectedZoneId: null,
    });
  }

  byId<HTMLFormElement>("mapSearchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const query = byId<HTMLInputElement>("mapSearchInput").value;
    setHtml("mapSearchResults", '<p class="muted">搜尋中…</p>');
    void searchPlace(query, districtCollection.features).then((results) => {
      lastSearchResults = results;
      // 唯一結果時直接飛過去(常見搜尋框行為);多筆結果時列出讓使用者自己選,
      // 不擅自猜哪一筆才是使用者要的(如搜「大」會同時命中大甲鎮瀾宮與多個「大OO區」)。
      if (results.length === 1) {
        flyToSearchResult(results[0]!);
      } else {
        setHtml("mapSearchResults", buildSearchResultsHtml(query, results));
      }
    });
  });

  byId("mapSearchResults").addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-search-result-index]");
    if (!button) return;
    const index = Number(button.getAttribute("data-search-result-index"));
    const result = lastSearchResults[index];
    if (result) flyToSearchResult(result);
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

  byId("mapDetailPanel").addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const districtButton = target.closest<HTMLElement>("[data-apply-map-district]");
    const pointButton = target.closest<HTMLElement>("[data-apply-map-point]");
    const zoneButton = target.closest<HTMLElement>("[data-apply-map-zone]");

    if (districtButton) {
      const name = districtButton.getAttribute("data-apply-map-district");
      if (!name) return;
      setDistrictSelectValue(name);
      state.lastRisk = calculateRisk(readRiskInput(), demoZones);
      renderRiskResultSection();
      renderKpisSection();
      renderInsightsSection();
      districtButton.textContent = "已帶入檢查器";
      return;
    }

    if (pointButton) {
      const id = pointButton.getAttribute("data-apply-map-point");
      const point = id ? findPoint(id) : undefined;
      if (!point) return;
      const primaryDistrict = getPrimaryDistrict(point.district);
      if (primaryDistrict) setDistrictSelectValue(primaryDistrict);
      applyInferredFlags([point.title, point.district, point.category, point.reason].join(" "));
      pointButton.textContent = "已帶入檢查器";
      return;
    }

    if (zoneButton) {
      const id = zoneButton.getAttribute("data-apply-map-zone");
      const zone = id ? findZone(id) : undefined;
      if (!zone) return;
      if (zone.district) setDistrictSelectValue(zone.district);
      applyInferredFlags([zone.name, zone.district, zone.restrictionText].join(" "));
      zoneButton.textContent = "已帶入檢查器";
    }
  });

  // ---- GPS「我能在這裡飛嗎」(A8)----
  setHtml("gpsResult", buildGpsPromptHtml());

  function runGpsCheck(point: [number, number]): void {
    setGpsMarkerPoint(map, point);
    map.flyTo({ center: point, zoom: Math.max(map.getZoom(), 13), duration: 600 });
    const matches = findMatchingZones(point, zoneCollection.features).map((zone) => zone.properties);
    setHtml(
      "gpsResult",
      buildGpsResultHtml(point, matches, zoneCollection.metadata.sourceUrl, metadata.officialSnapshot.officialMapUrl),
    );
  }

  byId<HTMLButtonElement>("gpsLocateButton").addEventListener("click", () => {
    getCurrentPosition()
      .then((position) => runGpsCheck([position.lon, position.lat]))
      .catch((error: unknown) => {
        // 拒絕定位權限/逾時/不支援皆在此收斂,絕不讓 geolocation 的錯誤變成未處理的 rejection。
        setHtml("gpsResult", buildGpsErrorHtml(geolocationErrorMessage(error)));
      });
  });

  let gpsClickArmed = false;
  const gpsClickModeButton = byId<HTMLButtonElement>("gpsClickModeButton");
  gpsClickModeButton.addEventListener("click", () => {
    if (gpsClickArmed) return;
    gpsClickArmed = true;
    gpsClickModeButton.textContent = "請點擊地圖任一位置…";
    map.getCanvas().style.cursor = "crosshair";
    map.once("click", (event) => {
      gpsClickArmed = false;
      gpsClickModeButton.textContent = "改用點擊地圖查詢";
      map.getCanvas().style.cursor = "";
      runGpsCheck([event.lngLat.lng, event.lngLat.lat]);
    });
  });

  let moveEndTimer: ReturnType<typeof setTimeout> | null = null;
  map.on("moveend", () => {
    if (moveEndTimer) clearTimeout(moveEndTimer);
    moveEndTimer = setTimeout(() => {
      const center = map.getCenter();
      saveMapState({
        ...loadMapState(),
        center: [center.lng, center.lat],
        zoom: map.getZoom(),
      });
    }, 200);
  });

  // ---- 還原上次狀態 ----
  if (savedMapState.center && savedMapState.zoom != null) {
    map.jumpTo({ center: savedMapState.center, zoom: savedMapState.zoom });
    currentMapView = savedMapState.view;
  } else {
    flyToView("all");
  }
  currentQueryLevel = savedMapState.queryLevel;
  applyLevelFilter(map, currentQueryLevel);
  // 還原優先序與點擊優先序一致(標記 > 官方場域 > 行政區,見 bindOfficialZoneClickAndHover 註解)。
  if (savedMapState.selectedPointId) {
    pointSelection.select(savedMapState.selectedPointId, { fly: false });
    onPointSelected(savedMapState.selectedPointId, false);
  } else if (savedMapState.selectedZoneId) {
    zoneSelection.select(savedMapState.selectedZoneId, { fly: false });
    onZoneSelected(savedMapState.selectedZoneId, false);
  } else if (savedMapState.selectedDistrict) {
    districtSelection.select(savedMapState.selectedDistrict, { fly: false });
    onDistrictSelected(savedMapState.selectedDistrict, false);
  } else {
    setHtml("mapDetailPanel", buildNoSelectionPanel());
  }
  updateViewButtonsActiveState();
  updateLevelButtonsActiveState();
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
    renderChartsSection();
    renderInsightsSection();
  });

  byId("resetChecklist").addEventListener("click", () => {
    state.checkedItems = new Set();
    saveChecklist(state);
    renderChecklistSection();
    renderChecklistSummarySection();
    renderChartsSection();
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

  document.querySelectorAll<HTMLElement>("[data-table-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.getAttribute("data-table-tab") as AppState["activeTable"];
      state.activeTable = key;
      document.querySelectorAll("[data-table-tab]").forEach((tab) => {
        tab.classList.toggle("active", tab === button);
        tab.setAttribute("aria-selected", tab === button ? "true" : "false");
      });
      byId<HTMLInputElement>("tableSearch").value = state.table[state.activeTable].search;
      renderDataTableSection();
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
