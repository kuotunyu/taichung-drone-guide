// Bootstrap 與編排層。取代 legacy app.js 的 init()/bindEvents()/renderAll()——
// 業務邏輯已抽到 core/ 與 sections/ 的純函式,本檔只做「讀 DOM → 呼叫純函式 → 寫 DOM」
// 與事件綁定,不含任何計分/篩選/排序演算邏輯本身。
// 地圖(#taichung-map)自 Phase A5 起為 MapLibre GL 真實地圖(29 區界);Phase A6 加入
// 20 個風險標記(真實經緯度)+ 等級篩選 + 帶入檢查器工作流;Phase A7 加入官方 515 處圖層;
// Phase A8 加入 GPS「我能在這裡飛嗎」即時 point-in-polygon 判定。
import "./styles/tokens.css";
import "./styles/base.css";

import { byId, downloadCsv, fillSelect, setHtml, setText } from "./core/dom.ts";
import { findMatchingAirspace, findMatchingZones } from "./core/geo.ts";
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
import {
  assessStaleness,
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
  type ZonesManifest,
} from "./data/schema.ts";
// createMapEngine 動態載入(見 initMap):它是唯一實際引入 maplibre-gl 執行期程式碼的模組
// (其餘 map/* 檔案只以 `import type` 引用 maplibregl 型別,建置時會被消除),
// 動態載入讓 maplibre-gl(~1MB)獨立成一個 chunk,不拖慢首屏其餘 10 個 section 的載入。
import { addDistrictsLayers } from "./map/layers/districts.ts";
import { addGpsMarkerLayer, setGpsMarkerPoint } from "./map/layers/gpsMarker.ts";
import { addMarkersLayer, applyLevelFilter, markerColorExpression } from "./map/layers/markers.ts";
import { addOfficialZonesLayers, zoneColorExpression } from "./map/layers/officialZones.ts";
import {
  CAA_AIRSPACE_FILL_LAYER_ID,
  CAA_AIRSPACE_LINE_LAYER_ID,
  addCaaAirspaceLayers,
  repaintCaaAirspaceLayers,
} from "./map/layers/caaAirspace.ts";
import { currentMapTheme, paletteFor, type MapTheme } from "./map/palette.ts";
import { addTerrainSource, disableTerrain, enableTerrain, TERRAIN_SOURCE_ID } from "./map/layers/terrain.ts";
import { createMapEnlargeController } from "./map/enlarge.ts";
import {
  bindCaaAirspaceClick,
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
  buildCaaAirspacePanel,
  buildLayerTogglesHtml,
  buildLegendHtml,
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

// 版次資料一律來自 public/data/*-manifest.json,不從 content.ts 讀寫死的數字。
// 尚未載入時所有依賴它的區塊顯示「載入中」,載入失敗則顯示明確錯誤——絕不退回舊數字,
// 那正是「畫面上兩個相距 40px 的數字互相打架」的來源。
let zonesManifest: ZonesManifest | null = null;
let caaManifest: CaaManifest | null = null;
let manifestError = false;
/** 由 initMap 設定,讓主題切換時能重繪地圖圖層顏色(深色模式)。 */
let repaintMapLayers: ((theme: MapTheme) => void) | null = null;
/** 由 initMap 設定。manifest 可能晚於地圖到達,資料橫幅的鮮度提示必須能事後補繪。 */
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
  applyTheme(loadTheme());
  populateFormOptions();
  renderStaticContent();
  bindEvents();
  renderAll();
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
let currentMapView: ViewKey | "custom" = "all";
let currentQueryLevel = "all";

async function initMap(): Promise<void> {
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

  // 函式而非 const:manifest 可能在 initMap 之後才到,每次取用都要看當下的值
  function zoneCountPhrase(): string {
    return zonesManifest
      ? officialZonePhrase(zonesManifest)
      : `臺中市政府公告的 ${zoneCollection.metadata.zoneCount} 處禁限飛區`;
  }

  function renderDataStatus(): void {
    const manifestForStaleness = zonesManifest;
    setHtml(
      "mapDataStatus",
      buildDataStatusHtml({
        zones: zoneCollection.metadata,
        staleness: manifestForStaleness
          ? assessStaleness(manifestForStaleness, new Date())
          : { overdue: false, message: "" },
        caa: caaCollection
          ? {
              layerTitle: caaCollection.metadata.layerTitle,
              featureCount: caaCollection.metadata.featureCount,
              fetchedAt: caaCollection.metadata.fetchedAt,
            }
          : null,
      }),
    );
  }
  renderDataStatus();
  refreshMapDataStatus = renderDataStatus;

  const map = createMapEngine("map");
  const savedMapState = loadMapState();

  // 等 'style.load'(樣式解析完成)而非 'load'(額外等待初始視窗圖磚實際渲染完畢)——
  // 加自訂 source/layer 只需要樣式就緒,不需要等圖磚畫完,這樣使用者能更快開始互動。
  await new Promise<void>((resolve) => {
    if (map.isStyleLoaded()) resolve();
    else map.once("style.load", () => resolve());
  });
  let palette = paletteFor(currentMapTheme());
  addDistrictsLayers(map, districtCollection, palette);
  addOfficialZonesLayers(map, zoneCollection, palette);
  if (caaCollection) addCaaAirspaceLayers(map, caaCollection, palette);
  addMarkersLayer(map, pointCollection, palette);
  addGpsMarkerLayer(map, palette);
  addTerrainSource(map);

  // 主題切換時重繪:MapLibre 的 paint 屬性不吃 CSS 變數,必須主動更新。
  repaintMapLayers = (theme) => {
    palette = paletteFor(theme);
    map.setPaintProperty("districts-fill", "fill-color", [
      "case",
      ["boolean", ["feature-state", "selected"], false],
      palette.district.selected,
      ["boolean", ["feature-state", "hover"], false],
      palette.district.hover,
      palette.district.hover,
    ] as never);
    map.setPaintProperty("districts-label", "text-color", palette.district.label);
    map.setPaintProperty("districts-label", "text-halo-color", palette.district.labelHalo);
    map.setPaintProperty("official-zones-fill", "fill-color", zoneColorExpression(palette) as never);
    map.setPaintProperty("official-zones-line", "line-color", zoneColorExpression(palette) as never);
    map.setPaintProperty("risk-points-circle", "circle-color", markerColorExpression(palette) as never);
    map.setPaintProperty("risk-points-circle", "circle-stroke-color", palette.marker.stroke);
    map.setPaintProperty("gps-query-point-circle", "circle-color", palette.gps.fill);
    map.setPaintProperty("gps-query-point-circle", "circle-stroke-color", palette.gps.stroke);
    repaintCaaAirspaceLayers(map, palette);
  };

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
      buildOfficialZonePanel(
        zone,
        zoneCollection.metadata.sourceUrl,
        metadata.officialSnapshot.officialMapUrl,
        zoneCountPhrase(),
      ),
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
  if (caaCollection) {
    const caaFeatures = caaCollection.features;
    bindCaaAirspaceClick(map, CAA_AIRSPACE_FILL_LAYER_ID, (name) => {
      const feature = caaFeatures.find((f) => f.properties.name === name);
      if (!feature) return;
      districtSelection.clear();
      pointSelection.clear();
      zoneSelection.clear();
      setHtml(
        "mapDetailPanel",
        buildCaaAirspacePanel(feature.properties, metadata.officialSnapshot.officialMapUrl),
      );
    });
  }

  // ---- 圖例 ----
  // 接手前完全沒有圖例:官方層 506/512 都是紅色,而「限高」與「有條件」用同一個 hex,
  // 使用者無從判讀。現在有市府 5 類 + 民航局 2 色 + 教學標記 4 級,圖例是必要的。
  const restrictionCounts = zoneCollection.features.reduce<Record<string, number>>((acc, feature) => {
    const key = feature.properties.restriction;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const caaColorCounts = (caaCollection?.features ?? []).reduce<Record<string, number>>((acc, feature) => {
    const key = feature.properties.color;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  setHtml(
    "mapLegend",
    buildLegendHtml([
      {
        title: "臺中市政府公告(罰則 3 萬–15 萬)",
        items: [
          { swatchClass: "swatch-official-prohibited", label: "禁止飛航", count: restrictionCounts["prohibited"] ?? 0 },
          { swatchClass: "swatch-official-altitude", label: "限高", count: restrictionCounts["altitude"] ?? 0 },
          { swatchClass: "swatch-official-conditional", label: "有條件許可", count: restrictionCounts["conditional"] ?? 0 },
          {
            swatchClass: "swatch-official-event",
            label: "演習/重大事件期間限制",
            count: restrictionCounts["event-restricted"] ?? 0,
          },
        ].filter((item) => item.count > 0),
      },
      {
        title: "交通部民航局空域(罰則 30 萬–150 萬,虛線)",
        items: caaCollection
          ? [
              { swatchClass: "swatch-caa-prohibited", label: "紅區:禁止施放", count: caaColorCounts["紅區"] ?? 0 },
              { swatchClass: "swatch-caa-altitude", label: "黃區:200 呎以上禁止", count: caaColorCounts["黃區"] ?? 0 },
            ].filter((item) => item.count > 0)
          : [{ swatchClass: "swatch-caa-prohibited", label: "圖層未載入", count: null }],
      },
      {
        title: "風險標記(教學示意,非官方)",
        items: [
          { swatchClass: "swatch-marker-extreme", label: "極高", count: null },
          { swatchClass: "swatch-marker-high", label: "高", count: null },
          { swatchClass: "swatch-marker-medium", label: "中", count: null },
        ],
      },
    ]),
  );

  // ---- 圖層開關 ----
  // base.css 早就寫好 .map-layer-toggles 的樣式(2045–2156 行),卻從來沒有對應的 markup。
  // 三層填色永遠全開,使用者無法關掉行政區填色去看底下的範圍。
  const LAYER_GROUPS: Record<string, string[]> = {
    districts: ["districts-fill", "districts-line", "districts-label"],
    official: ["official-zones-fill", "official-zones-line"],
    caa: [CAA_AIRSPACE_FILL_LAYER_ID, CAA_AIRSPACE_LINE_LAYER_ID],
    markers: ["risk-points-circle"],
  };
  const savedLayers = loadMapState().visibleLayers ?? {};
  function applyLayerVisibility(key: string, visible: boolean): void {
    (LAYER_GROUPS[key] ?? []).forEach((layerId) => {
      if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", visible ? "visible" : "none");
    });
  }
  const layerToggles = [
    { key: "districts", label: "行政區界", checked: savedLayers["districts"] !== false },
    { key: "official", label: "市府公告禁限區", checked: savedLayers["official"] !== false },
    {
      key: "caa",
      label: "民航局空域",
      checked: caaCollection ? savedLayers["caa"] !== false : false,
      disabled: !caaCollection,
      hint: caaCollection ? undefined : "未載入",
    },
    { key: "markers", label: "風險標記(教學)", checked: savedLayers["markers"] !== false },
  ];
  setHtml("mapLayerToggles", buildLayerTogglesHtml(layerToggles));
  layerToggles.forEach((toggle) => applyLayerVisibility(toggle.key, toggle.checked));
  byId("mapLayerToggles").addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement | null;
    const key = input?.getAttribute("data-map-layer");
    if (!input || !key) return;
    applyLayerVisibility(key, input.checked);
    saveMapState({
      ...loadMapState(),
      visibleLayers: { ...(loadMapState().visibleLayers ?? {}), [key]: input.checked },
    });
  });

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
  setHtml("gpsResult", buildGpsPromptHtml(zoneCountPhrase(), caaCollection !== null));

  function runGpsCheck(point: [number, number]): void {
    setGpsMarkerPoint(map, point);
    map.flyTo({ center: point, zoom: Math.max(map.getZoom(), 13), duration: 600 });
    // 兩份資料分開比對、分開呈現:市府範圍罰則 3 萬–15 萬,民航局範圍 30 萬–150 萬,
    // 混在一起講會讓使用者低估機場周邊的風險。
    const zoneMatches = findMatchingZones(point, zoneCollection.features).map((zone) => zone.properties);
    const caaMatches = caaCollection
      ? findMatchingAirspace(point, caaCollection.features).map((zone) => zone.properties)
      : [];
    setHtml(
      "gpsResult",
      buildGpsResultHtml({
        point,
        zoneMatches,
        caaMatches,
        hasCaaLayer: caaCollection !== null,
        zoneSourceUrl: zoneCollection.metadata.sourceUrl,
        officialMapUrl: metadata.officialSnapshot.officialMapUrl,
        zoneCountPhrase: zoneCountPhrase(),
      }),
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
