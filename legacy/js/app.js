(function () {
  "use strict";

  var DATA = window.TAICHUNG_DRONE_DATA || {};
  var Utils = window.DroneUtils;
  var Engine = window.DroneRulesEngine;
  var Charts = window.DroneCharts;

  var STORAGE_KEYS = {
    theme: "taichung-drone-theme",
    checklist: "taichung-drone-checklist",
    map: "taichung-drone-map"
  };

  var riskRank = { "低": 1, "中": 2, "高": 3, "極高": 4 };
  var savedMapState = Utils.getStorage(STORAGE_KEYS.map, {});

  var mapViews = {
    all: { label: "全臺中", viewBox: "0 80 760 335" },
    coast: { label: "海線 / 機場", viewBox: "0 105 420 185" },
    urban: { label: "都會核心", viewBox: "85 200 310 137" },
    hills: { label: "山城走廊", viewBox: "145 125 420 185" },
    mountain: { label: "和平山區", viewBox: "300 75 455 200" }
  };
  var mapBounds = { x: 0, y: 0, width: 760, height: 500 };
  var mapMaxZoom = 300;
  var mapMinViewportWidth = 254;
  var mapMinViewportHeight = 112;
  var defaultMapView = mapViews[savedMapState.view] ? savedMapState.view : "all";
  var defaultMapViewport = parseViewBox(mapViews.all.viewBox);
  var mapPersistTimer = null;

  var mapPointCoordinates = {
    "map-001": { lon: 120.6217, lat: 24.2647 },
    "map-002": { lon: 120.6232, lat: 24.3445 },
    "map-003": { lon: 120.6465, lat: 24.1794 },
    "map-004": { lon: 120.5150, lat: 24.2750 },
    "map-005": { lon: 120.5490, lat: 24.3100 },
    "map-006": { lon: 120.7000, lat: 24.3240 },
    "map-007": { lon: 120.7230, lat: 24.2540 },
    "map-008": { lon: 120.6860, lat: 24.1990 },
    "map-009": { lon: 120.6410, lat: 24.1630 },
    "map-010": { lon: 120.6850, lat: 24.1370 },
    "map-011": { lon: 120.6160, lat: 24.1120 },
    "map-012": { lon: 120.6500, lat: 24.1200 },
    "map-013": { lon: 120.6970, lat: 24.0610 },
    "map-014": { lon: 120.9850, lat: 24.2030 },
    "map-015": { lon: 121.2580, lat: 24.2540 },
    "map-016": { lon: 120.6460, lat: 24.1450 },
    "map-017": { lon: 120.7050, lat: 24.1020 },
    "map-018": { lon: 120.7060, lat: 24.2120 },
    "map-019": { lon: 120.5850, lat: 24.1740 },
    "map-020": { lon: 120.6000, lat: 24.0850 }
  };

  var mapStreetLines = [
    { id: "street-zhongqing", label: "中清路", kind: "primary", path: "M 165 176 L 181 205 L 197 232 L 213 262 L 229 294" },
    { id: "street-taiwan-blvd", label: "臺灣大道", kind: "primary", path: "M 70 222 L 110 240 L 145 264 L 176 292 L 205 318" },
    { id: "street-wenxin", label: "文心路", kind: "primary", path: "M 151 225 C 174 215 204 216 226 235 C 246 253 246 285 225 306 C 204 326 171 323 152 301 C 134 280 132 248 151 225" },
    { id: "street-huanzhong", label: "環中路", kind: "primary", path: "M 101 206 C 132 193 174 189 219 198 C 262 207 296 229 316 257" },
    { id: "street-gongyi", label: "公益路", kind: "secondary", path: "M 119 279 L 156 284 L 193 288 L 232 292 L 270 297" },
    { id: "street-xiangshang", label: "向上路", kind: "secondary", path: "M 111 303 L 149 306 L 188 311 L 225 318" },
    { id: "street-xitun", label: "西屯路", kind: "secondary", path: "M 104 248 L 140 250 L 177 255 L 217 264" },
    { id: "street-qinghai", label: "青海路", kind: "secondary", path: "M 118 236 L 151 237 L 185 242 L 220 252" },
    { id: "street-shizheng", label: "市政路", kind: "secondary", path: "M 127 265 L 158 268 L 195 274 L 229 283" },
    { id: "street-henan", label: "河南路", kind: "secondary", path: "M 143 219 L 150 252 L 157 286 L 162 318" },
    { id: "street-liming", label: "黎明路", kind: "secondary", path: "M 122 214 L 130 249 L 138 286 L 145 322" },
    { id: "street-zhongming", label: "忠明南路", kind: "secondary", path: "M 176 218 L 181 254 L 188 290 L 194 326" },
    { id: "street-wuquan", label: "五權路", kind: "secondary", path: "M 203 219 L 205 254 L 207 291 L 209 329" },
    { id: "street-chongde", label: "崇德路", kind: "secondary", path: "M 224 188 L 230 223 L 236 260 L 240 300" },
    { id: "street-beitun", label: "北屯路", kind: "secondary", path: "M 212 205 L 246 210 L 285 222 L 325 238" },
    { id: "street-taiyuan", label: "太原路", kind: "secondary", path: "M 190 232 L 223 236 L 260 246 L 296 262" },
    { id: "street-dongshan", label: "東山路", kind: "secondary", path: "M 246 220 L 282 215 L 323 215 L 365 222" },
    { id: "street-jianguo", label: "建國路", kind: "secondary", path: "M 181 312 L 205 309 L 231 306 L 258 302" },
    { id: "street-zhongshan", label: "中山路", kind: "local", path: "M 169 276 L 196 279 L 224 285" },
    { id: "street-sanmin", label: "三民路", kind: "local", path: "M 184 250 L 188 275 L 191 301" },
    { id: "street-minquan", label: "民權路", kind: "local", path: "M 160 292 L 186 296 L 214 302" },
    { id: "street-fuxing", label: "復興路", kind: "local", path: "M 153 323 L 182 326 L 214 331" },
    { id: "street-nantun", label: "南屯路", kind: "local", path: "M 120 326 L 152 330 L 186 336" },
    { id: "street-dadu", label: "遊園南路", kind: "local", path: "M 82 307 L 108 318 L 134 334" },
    { id: "street-tanzi", label: "潭子街網", kind: "local", path: "M 217 178 L 238 190 L 259 204" },
    { id: "street-fengyuan", label: "豐原街網", kind: "local", path: "M 227 142 L 250 154 L 273 169" },
    { id: "street-shalu", label: "沙鹿街網", kind: "local", path: "M 93 178 L 120 187 L 148 199" },
    { id: "street-qingshui", label: "清水街網", kind: "local", path: "M 70 154 L 101 163 L 132 177" },
    { id: "street-wuqi", label: "梧棲街網", kind: "local", path: "M 55 224 L 85 231 L 116 244" },
    { id: "street-dali", label: "大里街網", kind: "local", path: "M 177 341 L 201 348 L 227 358" },
    { id: "street-taiping", label: "太平街網", kind: "local", path: "M 231 319 L 261 328 L 292 344" }
  ];

  var mapParkAreas = [
    { id: "park-01", label: "中央公園", x: 133, y: 226, width: 34, height: 24, rx: 7 },
    { id: "park-02", label: "文心森林公園", x: 154, y: 278, width: 28, height: 20, rx: 6 },
    { id: "park-03", label: "臺中公園", x: 204, y: 265, width: 19, height: 15, rx: 5 },
    { id: "park-04", label: "東海綠帶", x: 83, y: 219, width: 34, height: 18, rx: 7 },
    { id: "park-05", label: "高鐵綠廊", x: 122, y: 337, width: 31, height: 15, rx: 6 },
    { id: "park-06", label: "太平坪林", x: 244, y: 327, width: 35, height: 22, rx: 7 },
    { id: "park-07", label: "潭子綠地", x: 220, y: 188, width: 28, height: 17, rx: 6 },
    { id: "park-08", label: "豐原葫蘆墩", x: 236, y: 156, width: 30, height: 18, rx: 6 },
    { id: "park-09", label: "清水海風綠帶", x: 73, y: 159, width: 30, height: 17, rx: 6 },
    { id: "park-10", label: "梧棲港區綠帶", x: 51, y: 230, width: 32, height: 20, rx: 6 }
  ];

  var mapBlockAreas = createMapBlockAreas();

  var state = {
    lastRisk: null,
    checkedItems: new Set(Utils.getStorage(STORAGE_KEYS.checklist, [])),
    filteredZones: [],
    map: {
      selectedDistrict: savedMapState.selectedDistrict || "",
      selectedPointId: savedMapState.selectedPointId || savedMapState.selectedMapPointId || null,
      queryLevel: savedMapState.queryLevel || savedMapState.levelFilter || "all",
      view: savedMapState.view === "custom" && savedMapState.viewport ? "custom" : defaultMapView,
      viewport: normalizeMapViewport(savedMapState.viewport, parseViewBox(mapViews[defaultMapView].viewBox)),
      activeMapTab: savedMapState.activeMapTab || "timeline",
      visibleLayers: normalizeMapLayers(savedMapState.visibleLayers || savedMapState.layers),
      drag: null,
      suppressClickUntil: 0
    },
    activeTable: "rules",
    table: {
      rules: { search: "", sortKey: "category", sortDir: "asc", page: 1 },
      zones: { search: "", sortKey: "riskLevel", sortDir: "desc", page: 1 },
      scenarios: { search: "", sortKey: "computedScore", sortDir: "desc", page: 1 }
    }
  };

  var tableConfigs = {
    rules: {
      rows: function () {
        return DATA.droneRules || [];
      },
      searchFields: ["title", "category", "summary", "detail", "riskLevel", "sourceName"],
      columns: [
        { key: "category", label: "分類" },
        { key: "title", label: "標題" },
        { key: "riskLevel", label: "風險" },
        { key: "summary", label: "摘要" },
        { key: "sourceName", label: "來源" }
      ]
    },
    zones: {
      rows: function () {
        return DATA.taichungRiskZones || [];
      },
      searchFields: ["name", "district", "zoneType", "riskLevel", "reason", "suggestedAction"],
      columns: [
        { key: "name", label: "名稱" },
        { key: "district", label: "行政區" },
        { key: "zoneType", label: "類型" },
        { key: "riskLevel", label: "風險" },
        { key: "needOfficialCheck", label: "官方查詢" },
        { key: "suggestedAction", label: "建議" }
      ]
    },
    scenarios: {
      rows: getScenarioRows,
      searchFields: ["title", "district", "purpose", "computedLevel", "suggestion"],
      columns: [
        { key: "title", label: "情境" },
        { key: "district", label: "行政區" },
        { key: "purpose", label: "目的" },
        { key: "altitude", label: "高度" },
        { key: "droneWeight", label: "重量" },
        { key: "computedScore", label: "分數" },
        { key: "computedLevel", label: "風險" },
        { key: "suggestion", label: "建議" }
      ]
    }
  };

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    applyTheme(Utils.getStorage(STORAGE_KEYS.theme, "light"));
    populateFormOptions();
    renderStaticContent();
    bindEvents();
    renderAll();
  }

  function bindEvents() {
    Utils.byId("themeToggle").addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      Utils.setStorage(STORAGE_KEYS.theme, next);
    });

    Utils.byId("riskForm").addEventListener("submit", function (event) {
      event.preventDefault();
      state.lastRisk = Engine.calculateRisk(readRiskInput());
      renderRiskResult();
      renderKpis();
      renderInsights();
    });

    ["zoneDistrictFilter", "zoneTypeFilter", "zoneRiskFilter"].forEach(function (id) {
      Utils.byId(id).addEventListener("change", renderRiskZoneDashboard);
    });

    ["mapMarkerLayer", "mapHotList"].forEach(function (id) {
      var target = Utils.byId(id);
      if (!target) return;
      target.addEventListener("click", function (event) {
        var marker = event.target.closest("[data-map-point]");
        if (!marker) return;
        if (isMapClickSuppressed()) return;
        selectMapPoint(marker.getAttribute("data-map-point"), { focusView: id === "mapHotList" });
      });
      target.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" && event.key !== " ") return;
        var marker = event.target.closest("[data-map-point]");
        if (!marker) return;
        event.preventDefault();
        selectMapPoint(marker.getAttribute("data-map-point"), { focusView: id === "mapHotList" });
      });
    });

    var mapDistrictLayer = Utils.byId("mapDistrictLayer");
    if (mapDistrictLayer) {
      mapDistrictLayer.addEventListener("click", function (event) {
        var district = event.target.closest("[data-map-district]");
        if (!district) return;
        if (isMapClickSuppressed()) return;
        selectMapDistrict(district.getAttribute("data-map-district") || "");
      });
      mapDistrictLayer.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" && event.key !== " ") return;
        var district = event.target.closest("[data-map-district]");
        if (!district) return;
        event.preventDefault();
        selectMapDistrict(district.getAttribute("data-map-district") || "");
      });
    }

    var mapSelectedInfo = Utils.byId("mapSelectedInfo");
    if (mapSelectedInfo) {
      mapSelectedInfo.addEventListener("click", function (event) {
        var button = event.target.closest("[data-apply-map-point]");
        var districtButton = event.target.closest("[data-apply-map-district]");
        if (button) {
          applyMapPointToRiskForm(button.getAttribute("data-apply-map-point"));
          button.textContent = "已帶入檢查器";
        } else if (districtButton) {
          applyMapDistrictToRiskForm(districtButton.getAttribute("data-apply-map-district"));
          districtButton.textContent = "已帶入檢查器";
        }
      });
    }

    var mapDistrictSelect = Utils.byId("mapDistrictSelect");
    if (mapDistrictSelect) {
      mapDistrictSelect.addEventListener("change", function (event) {
        selectMapDistrict(event.target.value || "");
      });
    }

    var mapPointSelect = Utils.byId("mapPointSelect");
    if (mapPointSelect) {
      mapPointSelect.addEventListener("change", function (event) {
        state.map.queryLevel = "all";
        if (!event.target.value) {
          state.map.selectedPointId = null;
          persistMapState();
          renderTaichungMap();
          return;
        }
        selectMapPoint(event.target.value, { focusView: true });
      });
    }

    var mapLevelFilter = Utils.byId("mapLevelFilter");
    if (mapLevelFilter) {
      mapLevelFilter.addEventListener("click", function (event) {
        var button = event.target.closest("[data-map-level]");
        if (!button) return;
        state.map.queryLevel = button.getAttribute("data-map-level") || "all";
        persistMapState();
        renderTaichungMap();
      });
    }

    var mapViewFilter = Utils.byId("mapViewFilter");
    if (mapViewFilter) {
      mapViewFilter.addEventListener("click", function (event) {
        var button = event.target.closest("[data-map-view]");
        if (!button) return;
        var view = button.getAttribute("data-map-view") || "all";
        setMapPresetView(view);
      });
    }

    bindMapViewportEvents();

    [
      { id: "mapLayerRoads", key: "roads" },
      { id: "mapLayerLabels", key: "labels" },
      { id: "mapLayerDensity", key: "density" }
    ].forEach(function (item) {
      var input = Utils.byId(item.id);
      if (!input) return;
      input.addEventListener("change", function () {
        state.map.visibleLayers[item.key] = input.checked;
        persistMapState();
        renderTaichungMap();
      });
    });

    var mapAuxTabs = Utils.byId("mapAuxTabs");
    if (mapAuxTabs) {
      mapAuxTabs.addEventListener("click", function (event) {
        var button = event.target.closest("[data-map-tab]");
        if (!button) return;
        state.map.activeMapTab = button.getAttribute("data-map-tab") || "timeline";
        persistMapState();
        renderTaichungMap();
      });
    }

    Utils.byId("exportFilteredZones").addEventListener("click", function () {
      Utils.downloadCsv("taichung-filtered-risk-zones.csv", state.filteredZones, tableConfigs.zones.columns);
    });

    Utils.byId("checklistGroups").addEventListener("change", function (event) {
      if (!event.target.matches('input[type="checkbox"][data-check-id]')) return;
      var id = event.target.getAttribute("data-check-id");
      if (event.target.checked) state.checkedItems.add(id);
      else state.checkedItems.delete(id);
      saveChecklist();
      renderChecklistSummary();
      renderCharts();
      renderInsights();
    });

    Utils.byId("resetChecklist").addEventListener("click", function () {
      state.checkedItems = new Set();
      saveChecklist();
      renderChecklist();
      renderChecklistSummary();
      renderCharts();
      renderInsights();
    });

    Utils.byId("exportChecklist").addEventListener("click", exportChecklist);

    Utils.byId("scenarioSort").addEventListener("change", renderScenarios);

    Utils.byId("quizForm").addEventListener("submit", submitQuiz);
    Utils.byId("resetQuiz").addEventListener("click", function () {
      renderQuiz();
      Utils.byId("quizResult").innerHTML = '<p class="muted">尚未作答。</p>';
    });

    document.querySelectorAll("[data-table-tab]").forEach(function (button) {
      button.addEventListener("click", function () {
        state.activeTable = button.getAttribute("data-table-tab");
        document.querySelectorAll("[data-table-tab]").forEach(function (tab) {
          tab.classList.toggle("active", tab === button);
        });
        Utils.byId("tableSearch").value = state.table[state.activeTable].search;
        renderDataTable();
      });
    });

    Utils.byId("tableSearch").addEventListener("input", function (event) {
      var tableState = state.table[state.activeTable];
      tableState.search = event.target.value;
      tableState.page = 1;
      renderDataTable();
    });

    Utils.byId("dataTableHead").addEventListener("click", function (event) {
      var button = event.target.closest("[data-sort-key]");
      if (!button) return;
      var key = button.getAttribute("data-sort-key");
      var tableState = state.table[state.activeTable];
      if (tableState.sortKey === key) {
        tableState.sortDir = tableState.sortDir === "asc" ? "desc" : "asc";
      } else {
        tableState.sortKey = key;
        tableState.sortDir = "asc";
      }
      renderDataTable();
    });

    Utils.byId("prevPage").addEventListener("click", function () {
      state.table[state.activeTable].page -= 1;
      renderDataTable();
    });

    Utils.byId("nextPage").addEventListener("click", function () {
      state.table[state.activeTable].page += 1;
      renderDataTable();
    });

    Utils.byId("exportTable").addEventListener("click", exportCurrentTable);
  }

  function bindMapViewportEvents() {
    var svg = Utils.byId("taichungRiskMap");
    if (svg) {
      svg.addEventListener("pointerdown", handleMapPointerDown);
      svg.addEventListener("pointermove", handleMapPointerMove);
      svg.addEventListener("pointerup", finishMapPointerDrag);
      svg.addEventListener("pointercancel", finishMapPointerDrag);
      svg.addEventListener("lostpointercapture", finishMapPointerDrag);
      svg.addEventListener("wheel", handleMapWheel, { passive: false });
      svg.addEventListener("keydown", handleMapKeyboard);
    }

    var zoomIn = Utils.byId("mapZoomIn");
    if (zoomIn) {
      zoomIn.addEventListener("click", function () {
        zoomMapAt(0.78, { x: 0.5, y: 0.5 });
        persistMapState();
        refreshMapStatusOnly();
      });
    }

    var zoomOut = Utils.byId("mapZoomOut");
    if (zoomOut) {
      zoomOut.addEventListener("click", function () {
        zoomMapAt(1.28, { x: 0.5, y: 0.5 });
        persistMapState();
        refreshMapStatusOnly();
      });
    }

    var reset = Utils.byId("mapResetView");
    if (reset) {
      reset.addEventListener("click", function () {
        setMapPresetView("all");
      });
    }

    var slider = Utils.byId("mapZoomSlider");
    if (slider) {
      slider.addEventListener("input", function () {
        setMapZoomPercent(Number(slider.value) || 100);
        scheduleMapStatePersist();
        refreshMapStatusOnly();
      });
      slider.addEventListener("change", persistMapState);
    }
  }

  function handleMapPointerDown(event) {
    if (event.button != null && event.button !== 0) return;
    var svg = Utils.byId("taichungRiskMap");
    if (!svg) return;
    state.map.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startViewport: cloneViewport(state.map.viewport),
      moved: false
    };
    svg.setPointerCapture(event.pointerId);
    svg.classList.add("is-dragging");
    var frame = Utils.byId("mapFrame");
    if (frame) frame.classList.add("is-dragging");
  }

  function handleMapPointerMove(event) {
    var drag = state.map.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    var dx = event.clientX - drag.startX;
    var dy = event.clientY - drag.startY;
    if (Math.abs(dx) + Math.abs(dy) < 1) return;
    event.preventDefault();
    if (Math.sqrt(dx * dx + dy * dy) > 3) drag.moved = true;
    var delta = mapClientDeltaToViewDelta(dx, dy, drag.startViewport);
    state.map.view = "custom";
    state.map.viewport = normalizeMapViewport(
      {
        x: drag.startViewport.x - delta.x,
        y: drag.startViewport.y - delta.y,
        width: drag.startViewport.width,
        height: drag.startViewport.height
      },
      drag.startViewport
    );
    applyMapViewport();
  }

  function finishMapPointerDrag(event) {
    var drag = state.map.drag;
    if (!drag || (event.pointerId != null && drag.pointerId !== event.pointerId)) return;
    var svg = Utils.byId("taichungRiskMap");
    if (svg && svg.hasPointerCapture && svg.hasPointerCapture(drag.pointerId)) {
      svg.releasePointerCapture(drag.pointerId);
    }
    if (svg) svg.classList.remove("is-dragging");
    var frame = Utils.byId("mapFrame");
    if (frame) frame.classList.remove("is-dragging");
    if (drag.moved) state.map.suppressClickUntil = Date.now() + 280;
    state.map.drag = null;
    persistMapState();
    refreshMapStatusOnly();
  }

  function handleMapWheel(event) {
    event.preventDefault();
    zoomMapAt(event.deltaY > 0 ? 1.16 : 0.86, getMapPointerRatio(event));
    scheduleMapStatePersist();
    refreshMapStatusOnly();
  }

  function handleMapKeyboard(event) {
    var key = event.key;
    if (key === "+" || key === "=") {
      event.preventDefault();
      zoomMapAt(0.82, { x: 0.5, y: 0.5 });
    } else if (key === "-" || key === "_") {
      event.preventDefault();
      zoomMapAt(1.22, { x: 0.5, y: 0.5 });
    } else if (key === "0") {
      event.preventDefault();
      setMapPresetView("all");
      return;
    } else if (key === "ArrowLeft") {
      event.preventDefault();
      panMapBy(-state.map.viewport.width * 0.12, 0);
    } else if (key === "ArrowRight") {
      event.preventDefault();
      panMapBy(state.map.viewport.width * 0.12, 0);
    } else if (key === "ArrowUp") {
      event.preventDefault();
      panMapBy(0, -state.map.viewport.height * 0.12);
    } else if (key === "ArrowDown") {
      event.preventDefault();
      panMapBy(0, state.map.viewport.height * 0.12);
    } else {
      return;
    }
    persistMapState();
    refreshMapStatusOnly();
  }

  function createMapBlockAreas() {
    var groups = [
      { prefix: "urban", startX: 120, startY: 214, cols: 7, rows: 6, w: 16, h: 9, gapX: 7, gapY: 7, skew: 2, skip: [3, 9, 20, 31] },
      { prefix: "core", startX: 172, startY: 246, cols: 6, rows: 6, w: 13, h: 8, gapX: 6, gapY: 6, skew: -1, skip: [4, 13, 24] },
      { prefix: "north", startX: 205, startY: 177, cols: 5, rows: 5, w: 15, h: 8, gapX: 7, gapY: 6, skew: 1, skip: [7, 16] },
      { prefix: "coast", startX: 60, startY: 166, cols: 5, rows: 5, w: 16, h: 9, gapX: 8, gapY: 8, skew: 2, skip: [2, 11, 18] },
      { prefix: "harbor", startX: 47, startY: 224, cols: 5, rows: 4, w: 17, h: 10, gapX: 8, gapY: 8, skew: 0, skip: [5, 12] },
      { prefix: "south", startX: 150, startY: 318, cols: 6, rows: 4, w: 15, h: 9, gapX: 7, gapY: 7, skew: -2, skip: [8, 17] },
      { prefix: "fengyuan", startX: 222, startY: 139, cols: 5, rows: 4, w: 15, h: 8, gapX: 8, gapY: 7, skew: 2, skip: [3, 13] }
    ];
    var blocks = [];
    groups.forEach(function (group) {
      for (var row = 0; row < group.rows; row += 1) {
        for (var col = 0; col < group.cols; col += 1) {
          var index = row * group.cols + col;
          if (group.skip.indexOf(index) !== -1) continue;
          blocks.push({
            id: group.prefix + "-" + index,
            x: group.startX + col * (group.w + group.gapX) + row * group.skew,
            y: group.startY + row * (group.h + group.gapY),
            width: group.w + ((row + col) % 3 === 0 ? 4 : 0),
            height: group.h + ((row + col) % 4 === 0 ? 3 : 0),
            rx: 1.4,
            kind: (row + col) % 5 === 0 ? "public" : "building"
          });
        }
      }
    });
    return blocks;
  }

  function renderAll() {
    renderKpis();
    renderRiskResult();
    renderRuleCards();
    renderTaichungMap();
    renderRiskZoneDashboard();
    renderChecklist();
    renderChecklistSummary();
    renderScenarios();
    renderQuiz();
    renderCharts();
    renderDataTable();
    renderInsights();
  }

  function applyTheme(theme) {
    var safeTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", safeTheme);
    var label = Utils.byId("themeLabel");
    if (label) label.textContent = safeTheme === "dark" ? "淺色模式" : "深色模式";
  }

  function populateFormOptions() {
    fillSelect("districtInput", DATA.districts || [], false);
    fillSelect("purposeInput", DATA.purposes || [], false);
    fillSelect("zoneDistrictFilter", Utils.unique(DATA.taichungRiskZones || [], "district"), true);
    fillSelect("zoneTypeFilter", Utils.unique(DATA.taichungRiskZones || [], "zoneType"), true);
    fillSelect("zoneRiskFilter", ["低", "中", "高", "極高"], true);
  }

  function fillSelect(id, options, includeAll) {
    var select = Utils.byId(id);
    if (!select) return;
    var html = includeAll ? '<option value="">全部</option>' : "";
    html += (options || [])
      .map(function (option) {
        return '<option value="' + Utils.escapeHtml(option) + '">' + Utils.escapeHtml(option) + "</option>";
      })
      .join("");
    select.innerHTML = html;
  }

  function renderStaticContent() {
    var snapshot = DATA.metadata.officialSnapshot || {};
    Utils.byId("sourceCount").textContent = (DATA.metadata.sources || []).length;
    Utils.byId("checklistCount").textContent = (DATA.checklistItems || []).length;
    Utils.byId("zoneCount").textContent = snapshot.officialZoneCount || (DATA.taichungRiskZones || []).length;
    Utils.byId("sourceList").innerHTML = (DATA.metadata.sources || [])
      .map(function (source) {
        return '<li><a href="' + Utils.escapeHtml(source.url) + '">' + Utils.escapeHtml(source.name) + "</a></li>";
      })
      .join("");
  }

  function readRiskInput() {
    return {
      district: Utils.byId("districtInput").value,
      purpose: Utils.byId("purposeInput").value,
      droneWeight: Number(Utils.byId("weightInput").value) || 0,
      altitude: Number(Utils.byId("altitudeInput").value) || 0,
      isNight: Utils.byId("nightInput").checked,
      nearCrowd: Utils.byId("crowdInput").checked,
      nearBuilding: Utils.byId("buildingInput").checked,
      nearRoad: Utils.byId("roadInput").checked,
      nearAirport: Utils.byId("airportInput").checked,
      isOrganizationUse: Utils.byId("organizationInput").checked
    };
  }

  function renderKpis() {
    var scenarios = getScenarioRows();
    var highScenarios = scenarios.filter(function (scenario) {
      return scenario.computedScore >= 50;
    });
    var officialScenarios = scenarios.filter(function (scenario) {
      return scenario.officialCheck;
    });
    var riskScore = state.lastRisk ? state.lastRisk.score : 0;
    var officialZoneCount = (DATA.metadata.officialSnapshot || {}).officialZoneCount || (DATA.taichungRiskZones || []).length;
    var cards = [
      { label: "法規提醒數", value: (DATA.droneRules || []).length },
      { label: "2026.06 官方禁限區", value: officialZoneCount },
      { label: "飛行前檢查項目數", value: (DATA.checklistItems || []).length },
      { label: "高風險情境數", value: highScenarios.length },
      { label: "需要官方查詢的情境數", value: officialScenarios.length },
      { label: "使用者目前風險分數", value: riskScore }
    ];
    Utils.byId("kpiGrid").innerHTML = cards
      .map(function (card) {
        return '<article class="card kpi-card"><span>' + Utils.escapeHtml(card.label) + "</span><strong>" + Utils.escapeHtml(card.value) + "</strong></article>";
      })
      .join("");
    Utils.byId("heroRiskScore").textContent = riskScore;
    Utils.byId("heroOfficialState").textContent = state.lastRisk && state.lastRisk.flags.officialCheck ? "建議查詢" : "待查詢";
  }

  function renderRiskResult() {
    var target = Utils.byId("riskResult");
    if (!state.lastRisk) {
      target.innerHTML =
        '<p class="muted">尚未產生結果。請輸入任務條件後產生風險檢查。</p>' +
        '<p class="notice">本工具不會輸出「可以飛」或「合法飛」結論，只提供風險提示。</p>';
      return;
    }
    var risk = state.lastRisk;
    var flags = [
      { label: "官方圖資", value: risk.flags.officialCheck ? "需進一步查詢官方資料" : "仍建議查詢" },
      { label: "註冊提醒", value: risk.flags.registration ? "可能需要註冊" : "未由重量觸發" },
      { label: "操作證提醒", value: risk.flags.license ? "可能需要操作證" : "未由重量觸發" },
      { label: "活動申請", value: risk.flags.application ? "可能需要申請" : "依場域確認" }
    ];
    var matched = risk.matchedZones.length
      ? '<h3>相關 demo 場域提示</h3><ul class="reason-list">' +
        risk.matchedZones
          .map(function (zone) {
            return "<li><strong>" + Utils.escapeHtml(zone.name) + "</strong><br><span class=\"" + Utils.badgeClass(zone.riskLevel) + "\">" + Utils.escapeHtml(zone.riskLevel) + "</span> " + Utils.escapeHtml(zone.suggestedAction) + "</li>";
          })
          .join("") +
        "</ul>"
      : "";

    target.innerHTML =
      '<div class="score-ring" style="--score-deg:' +
      risk.score * 3.6 +
      'deg"><strong>' +
      risk.score +
      "</strong></div>" +
      '<p><span class="' +
      Utils.badgeClass(risk.level.label) +
      '">' +
      risk.level.label +
      "風險</span></p>" +
      "<h3>謹慎建議</h3><ul class=\"reason-list\">" +
      risk.recommendations.map(function (item) {
        return "<li>" + Utils.escapeHtml(item) + "</li>";
      }).join("") +
      "</ul><h3>風險來源</h3><ul class=\"reason-list\">" +
      risk.reasons.map(function (item) {
        return "<li><strong>+" + item.points + "</strong> " + Utils.escapeHtml(item.reason) + "</li>";
      }).join("") +
      "</ul><h3>提醒項目</h3><ul class=\"reason-list\">" +
      flags.map(function (flag) {
        return "<li><strong>" + Utils.escapeHtml(flag.label) + "：</strong>" + Utils.escapeHtml(flag.value) + "</li>";
      }).join("") +
      "</ul>" +
      matched;
  }

  function renderRuleCards() {
    Utils.byId("ruleCards").innerHTML = (DATA.droneRules || [])
      .map(function (rule) {
        return (
          '<article class="card rule-card"><span class="' +
          Utils.badgeClass(rule.riskLevel) +
          '">' +
          Utils.escapeHtml(rule.riskLevel) +
          '</span><h3>' +
          Utils.escapeHtml(rule.title) +
          '</h3><p><strong>' +
          Utils.escapeHtml(rule.category) +
          "：</strong>" +
          Utils.escapeHtml(rule.summary) +
          '</p><p class="muted">' +
          Utils.escapeHtml(rule.detail) +
          "</p></article>"
        );
      })
      .join("");
  }

  function renderTaichungMap() {
    var allPoints = DATA.taichungMapPoints || [];
    var points = getVisibleMapPoints(allPoints);
    var snapshot = DATA.metadata.officialSnapshot || {};
    if (!allPoints.length) return;
    if (state.map.selectedPointId && points.length && !points.some(function (point) { return point.id === state.map.selectedPointId; })) {
      state.map.selectedPointId = points.length ? points[0].id : null;
    } else if (!state.map.selectedPointId && (state.map.selectedDistrict || state.map.queryLevel !== "all")) {
      state.map.selectedPointId = points.length ? points[0].id : null;
    }

    renderMapBase();
    renderMapControls(allPoints, points);
    applyMapViewport();
    var markerLayer = Utils.byId("mapMarkerLayer");
    var selected = getSelectedMapPoint(points);
    var total = Utils.byId("mapZoneTotal");
    if (total) total.textContent = Utils.numberText(snapshot.officialZoneCount || points.length, " 處");

    if (markerLayer) {
      renderMapDensity();
      markerLayer.innerHTML = points
        .map(function (point, index) {
          var position = getMapPointPosition(point);
          var x = position.x;
          var y = position.y;
          var isSelected = selected && point.id === selected.id;
          var dimmed = !isSelected && point.level === "中";
          var safeTitle = Utils.escapeHtml(point.title + "，" + point.level + "風險");
          return (
            '<g class="map-marker ' +
            mapLevelClass(point.level) +
            (isSelected ? " selected" : "") +
            (dimmed ? " dimmed" : "") +
            '" data-map-point="' +
            Utils.escapeHtml(point.id) +
            '" role="button" tabindex="0" aria-label="' +
            safeTitle +
            '" transform="translate(' +
            x +
            " " +
            y +
            ')">' +
            '<circle class="marker-pulse" r="18"></circle>' +
            '<circle class="marker-dot" r="9"></circle>' +
            '<text class="marker-index" text-anchor="middle" dominant-baseline="central">' +
            String(index + 1).padStart(2, "0") +
            "</text></g>"
          );
        })
        .join("");
    }

    renderMapLegend(points);
    renderMapStatus(snapshot, points, selected);
    renderMapSnapshot(snapshot, allPoints, points, selected);
    renderMapSelected(selected);
    renderMapHotList(points);
    renderMapAuxPanel(allPoints, points, selected);
  }

  function renderMapLegend(points) {
    var legend = DATA.mapRiskLegend || [];
    var counts = Utils.countBy(points || [], "level");
    var target = Utils.byId("mapLegend");
    if (!target) return;
    target.innerHTML = legend
      .map(function (item) {
        var levelClass = mapLevelClass(item.level);
        return (
          '<span class="map-legend-item ' +
          levelClass +
          '"><i></i><strong>' +
          Utils.escapeHtml(item.level) +
          "</strong><em>" +
          Utils.escapeHtml(item.label) +
          '</em><b>' +
          Utils.escapeHtml(counts[item.level] || 0) +
          "</b></span>"
        );
      })
      .join("");
  }

  function renderMapControls(allPoints, visiblePoints) {
    var districtSelect = Utils.byId("mapDistrictSelect");
    if (districtSelect) {
      districtSelect.innerHTML =
        '<option value="">全臺中</option>' +
        (DATA.districts || [])
          .map(function (district) {
            var selected = district === state.map.selectedDistrict ? " selected" : "";
            return '<option value="' + Utils.escapeHtml(district) + '"' + selected + ">" + Utils.escapeHtml(district) + "</option>";
          })
          .join("");
    }

    var select = Utils.byId("mapPointSelect");
    if (select) {
      select.innerHTML =
        '<option value="">選擇地標或風險點</option>' +
        (allPoints || [])
          .map(function (point) {
            var selected = point.id === state.map.selectedPointId ? " selected" : "";
            return (
              '<option value="' +
              Utils.escapeHtml(point.id) +
              '"' +
              selected +
              ">" +
              Utils.escapeHtml(point.title + "｜" + point.district) +
              "</option>"
            );
          })
          .join("");
    }

    Array.from(document.querySelectorAll("[data-map-level]")).forEach(function (button) {
      var level = button.getAttribute("data-map-level") || "all";
      var count = level === "all" ? (allPoints || []).length : (allPoints || []).filter(function (point) { return point.level === level; }).length;
      button.classList.toggle("active", level === state.map.queryLevel);
      button.setAttribute("aria-pressed", level === state.map.queryLevel ? "true" : "false");
      button.setAttribute("data-count", count);
    });

    Array.from(document.querySelectorAll("[data-map-view]")).forEach(function (button) {
      var view = button.getAttribute("data-map-view") || "all";
      button.classList.toggle("active", view === state.map.view);
      button.setAttribute("aria-pressed", view === state.map.view ? "true" : "false");
    });

    [
      { id: "mapLayerRoads", key: "roads" },
      { id: "mapLayerLabels", key: "labels" },
      { id: "mapLayerDensity", key: "density" }
    ].forEach(function (item) {
      var input = Utils.byId(item.id);
      if (input) input.checked = state.map.visibleLayers[item.key];
    });
  }

  function applyMapViewport() {
    var svg = Utils.byId("taichungRiskMap");
    if (!svg) return;
    state.map.viewport = normalizeMapViewport(state.map.viewport, defaultMapViewport);
    svg.setAttribute("viewBox", formatViewBox(state.map.viewport));
    svg.classList.toggle("hide-roads", !state.map.visibleLayers.roads);
    svg.classList.toggle("hide-labels", !state.map.visibleLayers.labels);
    svg.classList.toggle("hide-density", !state.map.visibleLayers.density);
    syncMapScaleStyles(svg);
    updateMapViewportReadout();
  }

  function syncMapScaleStyles(svg) {
    var viewport = normalizeMapViewport(state.map.viewport, defaultMapViewport);
    var zoom = getMapZoomPercent();
    var ratio = viewport.width / mapBounds.width;
    var labelScale = Utils.clamp(ratio, 0.24, 1);
    var symbolScale = Utils.clamp(ratio, 0.28, 1);
    svg.style.setProperty("--map-label-scale", labelScale.toFixed(3));
    svg.style.setProperty("--map-symbol-scale", symbolScale.toFixed(3));
    svg.classList.toggle("map-zoom-near", zoom >= 165);
    svg.classList.toggle("map-zoom-street", zoom >= 255);
    svg.classList.toggle("map-zoom-deep", zoom >= 380);
  }

  function parseViewBox(viewBox) {
    var parts = String(viewBox || "")
      .trim()
      .split(/\s+/)
      .map(Number);
    if (parts.length !== 4 || !parts.every(Number.isFinite)) return cloneViewport(defaultMapViewport || mapBounds);
    return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
  }

  function formatViewBox(viewport) {
    var safe = normalizeMapViewport(viewport, defaultMapViewport);
    return [safe.x, safe.y, safe.width, safe.height]
      .map(function (value) {
        return Number(value).toFixed(2).replace(/\.?0+$/, "");
      })
      .join(" ");
  }

  function cloneViewport(viewport) {
    return {
      x: Number(viewport && viewport.x) || 0,
      y: Number(viewport && viewport.y) || 0,
      width: Number(viewport && viewport.width) || mapBounds.width,
      height: Number(viewport && viewport.height) || defaultMapViewport.height
    };
  }

  function normalizeMapViewport(viewport, fallback) {
    var base = viewport && Number.isFinite(Number(viewport.width)) ? viewport : fallback || defaultMapViewport || mapBounds;
    var safe = {
      x: Number(base.x),
      y: Number(base.y),
      width: Number(base.width),
      height: Number(base.height)
    };
    if (![safe.x, safe.y, safe.width, safe.height].every(Number.isFinite)) safe = cloneViewport(fallback || defaultMapViewport || mapBounds);
    if (safe.width <= 0 || safe.height <= 0) safe = cloneViewport(fallback || defaultMapViewport || mapBounds);
    return clampMapViewport(safe);
  }

  function clampMapViewport(viewport) {
    var aspect = viewport.height / viewport.width;
    if (!Number.isFinite(aspect) || aspect <= 0) aspect = defaultMapViewport.height / defaultMapViewport.width;
    var width = Utils.clamp(viewport.width, mapMinViewportWidth, mapBounds.width);
    var height = width * aspect;
    if (height > mapBounds.height) {
      height = mapBounds.height;
      width = height / aspect;
    }
    if (height < mapMinViewportHeight) {
      height = mapMinViewportHeight;
      width = height / aspect;
    }
    width = Utils.clamp(width, mapMinViewportWidth, mapBounds.width);
    height = Utils.clamp(height, mapMinViewportHeight, mapBounds.height);
    var maxX = mapBounds.x + mapBounds.width - width;
    var maxY = mapBounds.y + mapBounds.height - height;
    return {
      x: maxX < mapBounds.x ? mapBounds.x : Utils.clamp(viewport.x, mapBounds.x, maxX),
      y: maxY < mapBounds.y ? mapBounds.y : Utils.clamp(viewport.y, mapBounds.y, maxY),
      width: width,
      height: height
    };
  }

  function setMapPresetView(view) {
    var key = mapViews[view] ? view : "all";
    state.map.view = key;
    state.map.viewport = normalizeMapViewport(parseViewBox(mapViews[key].viewBox), defaultMapViewport);
    persistMapState();
    renderTaichungMap();
  }

  function focusMapViewportOnPoint(point, view) {
    var position = getMapPointPosition(point);
    var preset = parseViewBox((mapViews[view] || mapViews.urban).viewBox);
    var aspect = preset.height / preset.width;
    var targetWidth = view === "mountain" ? 300 : view === "coast" ? 250 : 220;
    var width = Math.min(preset.width, targetWidth);
    var height = width * aspect;
    return normalizeMapViewport(
      {
        x: position.x - width / 2,
        y: position.y - height / 2,
        width: width,
        height: height
      },
      preset
    );
  }

  function zoomMapAt(factor, ratio) {
    var viewport = normalizeMapViewport(state.map.viewport, defaultMapViewport);
    var safeRatio = {
      x: Utils.clamp(ratio && ratio.x, 0, 1),
      y: Utils.clamp(ratio && ratio.y, 0, 1)
    };
    var anchor = {
      x: viewport.x + viewport.width * safeRatio.x,
      y: viewport.y + viewport.height * safeRatio.y
    };
    var nextWidth = viewport.width * factor;
    var nextHeight = viewport.height * factor;
    state.map.view = "custom";
    state.map.viewport = normalizeMapViewport(
      {
        x: anchor.x - nextWidth * safeRatio.x,
        y: anchor.y - nextHeight * safeRatio.y,
        width: nextWidth,
        height: nextHeight
      },
      viewport
    );
    applyMapViewport();
  }

  function setMapZoomPercent(percent) {
    var viewport = normalizeMapViewport(state.map.viewport, defaultMapViewport);
    var zoom = Utils.clamp(percent, 100, mapMaxZoom) / 100;
    var nextWidth = mapBounds.width / zoom;
    var nextHeight = nextWidth * (viewport.height / viewport.width);
    state.map.view = "custom";
    state.map.viewport = normalizeMapViewport(
      {
        x: viewport.x + viewport.width / 2 - nextWidth / 2,
        y: viewport.y + viewport.height / 2 - nextHeight / 2,
        width: nextWidth,
        height: nextHeight
      },
      viewport
    );
    applyMapViewport();
  }

  function panMapBy(deltaX, deltaY) {
    var viewport = normalizeMapViewport(state.map.viewport, defaultMapViewport);
    state.map.view = "custom";
    state.map.viewport = normalizeMapViewport(
      {
        x: viewport.x + deltaX,
        y: viewport.y + deltaY,
        width: viewport.width,
        height: viewport.height
      },
      viewport
    );
    applyMapViewport();
  }

  function mapClientDeltaToViewDelta(dx, dy, viewport) {
    var svg = Utils.byId("taichungRiskMap");
    var rect = svg ? svg.getBoundingClientRect() : { width: 1, height: 1 };
    return {
      x: (dx / Math.max(1, rect.width)) * viewport.width,
      y: (dy / Math.max(1, rect.height)) * viewport.height
    };
  }

  function getMapPointerRatio(event) {
    var svg = Utils.byId("taichungRiskMap");
    var rect = svg ? svg.getBoundingClientRect() : null;
    if (!rect || !rect.width || !rect.height) return { x: 0.5, y: 0.5 };
    return {
      x: Utils.clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: Utils.clamp((event.clientY - rect.top) / rect.height, 0, 1)
    };
  }

  function getMapZoomPercent() {
    var viewport = normalizeMapViewport(state.map.viewport, defaultMapViewport);
    return Math.round((mapBounds.width / viewport.width) * 100);
  }

  function getMapViewLabel() {
    if (state.map.view === "custom") return "自訂視角";
    return (mapViews[state.map.view] || mapViews.all).label;
  }

  function updateMapViewportReadout() {
    var zoom = getMapZoomPercent();
    var zoomValue = Utils.byId("mapZoomValue");
    if (zoomValue) zoomValue.textContent = zoom + "%";
    var slider = Utils.byId("mapZoomSlider");
    if (slider) slider.value = String(Utils.clamp(zoom, 100, mapMaxZoom));
    var label = Utils.byId("mapViewportLabel");
    if (label) label.textContent = getMapViewLabel();
    Array.from(document.querySelectorAll("[data-map-view]")).forEach(function (button) {
      var view = button.getAttribute("data-map-view") || "all";
      button.classList.toggle("active", view === state.map.view);
      button.setAttribute("aria-pressed", view === state.map.view ? "true" : "false");
    });
  }

  function scheduleMapStatePersist() {
    window.clearTimeout(mapPersistTimer);
    mapPersistTimer = window.setTimeout(persistMapState, 160);
  }

  function refreshMapStatusOnly() {
    var allPoints = DATA.taichungMapPoints || [];
    var points = getVisibleMapPoints(allPoints);
    renderMapStatus(DATA.metadata.officialSnapshot || {}, points, getSelectedMapPoint(points));
  }

  function isMapClickSuppressed() {
    return Date.now() < (state.map.suppressClickUntil || 0);
  }

  function renderMapStatus(snapshot, points, selected) {
    var target = Utils.byId("mapStatusStrip");
    if (!target) return;
    var filterLabel = state.map.queryLevel === "all" ? "全部風險" : state.map.queryLevel + "風險";
    var targetLabel = selected ? selected.title : state.map.selectedDistrict || "全臺中";
    target.innerHTML =
      '<span><strong>' +
      Utils.escapeHtml(getMapViewLabel()) +
      "</strong>視角</span><span><strong>" +
      getMapZoomPercent() +
      "%</strong>縮放</span><span><strong>" +
      Utils.escapeHtml(filterLabel) +
      "</strong>篩選</span><span><strong>" +
      Utils.numberText(points.length, " 個") +
      "</strong>畫面標記</span><span><strong>" +
      Utils.numberText(snapshot.officialZoneCount || 0, " 處") +
      "</strong>官方禁限區</span><span class=\"status-selected\"><strong>" +
      Utils.escapeHtml(targetLabel) +
      "</strong>目前選取</span>";
  }

  function renderMapDensity() {
    var target = Utils.byId("mapDensityLayer");
    var density = DATA.officialCoordinateDensity || {};
    var cells = density.cells || [];
    if (!target || !cells.length) return;
    target.innerHTML = cells
      .map(function (cell) {
        var intensity = Math.max(0.05, Math.min(1, Number(cell.intensity) || 0));
        var radius = 5 + intensity * 14;
        return (
          '<circle class="density-cell" cx="' +
          Utils.escapeHtml(cell.x) +
          '" cy="' +
          Utils.escapeHtml(cell.y) +
          '" r="' +
          radius.toFixed(1) +
          '" style="--density-alpha:' +
          (0.015 + intensity * 0.07).toFixed(3) +
          '" data-count="' +
          Utils.escapeHtml(cell.count) +
          '"></circle>'
        );
      })
      .join("");
  }

  function renderMapBase() {
    var map = DATA.taichungDistrictMap || {};
    var districtLayer = Utils.byId("mapDistrictLayer");
    var parkLayer = Utils.byId("mapParkLayer");
    var blockLayer = Utils.byId("mapBlockLayer");
    var streetLayer = Utils.byId("mapStreetLayer");
    var lineLayer = Utils.byId("mapReferenceLineLayer");
    var landmarkLayer = Utils.byId("mapLandmarkLayer");
    var labelLayer = Utils.byId("mapDistrictLabelLayer");
    if (!districtLayer || !lineLayer || !labelLayer || !map.districts) return;

    districtLayer.innerHTML = map.districts
      .map(function (district) {
        var selected = district.name === state.map.selectedDistrict;
        return (
          '<path class="district-shape district-' +
          Utils.escapeHtml(district.group || "hills") +
          (selected ? " selected" : "") +
          '" data-map-district="' +
          Utils.escapeHtml(district.name) +
          '" tabindex="0" role="button" aria-label="查詢' +
          Utils.escapeHtml(district.name) +
          '" d="' +
          Utils.escapeHtml(district.path) +
          '"><title>' +
          Utils.escapeHtml(district.name) +
          "</title></path>"
        );
      })
      .join("");

    if (parkLayer) {
      parkLayer.innerHTML = mapParkAreas
        .map(function (park) {
          return (
            '<g class="map-park" aria-hidden="true"><rect x="' +
            park.x +
            '" y="' +
            park.y +
            '" width="' +
            park.width +
            '" height="' +
            park.height +
            '" rx="' +
            park.rx +
            '"></rect><text x="' +
            (park.x + park.width / 2).toFixed(1) +
            '" y="' +
            (park.y + park.height / 2 + 2).toFixed(1) +
            '" text-anchor="middle">' +
            Utils.escapeHtml(park.label) +
            "</text></g>"
          );
        })
        .join("");
    }

    if (blockLayer) {
      blockLayer.innerHTML = mapBlockAreas
        .map(function (block) {
          return (
            '<rect class="map-block block-' +
            Utils.escapeHtml(block.kind) +
            '" x="' +
            block.x.toFixed(1) +
            '" y="' +
            block.y.toFixed(1) +
            '" width="' +
            block.width.toFixed(1) +
            '" height="' +
            block.height.toFixed(1) +
            '" rx="' +
            block.rx +
            '"></rect>'
          );
        })
        .join("");
    }

    if (streetLayer) {
      streetLayer.innerHTML = mapStreetLines
        .map(function (street) {
          var streetId = "map-" + Utils.escapeHtml(street.id);
          return (
            '<path id="' +
            streetId +
            '" class="map-street street-' +
            Utils.escapeHtml(street.kind || "local") +
            '" d="' +
            Utils.escapeHtml(street.path) +
            '"></path><text class="street-label street-label-' +
            Utils.escapeHtml(street.kind || "local") +
            '" dy="-3"><textPath href="#' +
            streetId +
            '" startOffset="50%" text-anchor="middle">' +
            Utils.escapeHtml(street.label) +
            "</textPath></text>"
          );
        })
        .join("");
    }

    lineLayer.innerHTML = (map.referenceLines || [])
      .map(function (line, index) {
        var lineId = Utils.escapeHtml(line.id || "map-ref-" + index);
        return (
          '<path id="' +
          lineId +
          '" class="reference-line ' +
          Utils.escapeHtml(line.kind || "") +
          '" d="' +
          Utils.escapeHtml(line.path) +
          '"></path><text class="reference-label" dy="-5"><textPath href="#' +
          lineId +
          '" startOffset="50%" text-anchor="middle">' +
          Utils.escapeHtml(line.label) +
          "</textPath></text>"
        );
      })
      .join("");

    if (landmarkLayer) {
      landmarkLayer.innerHTML = (map.landmarks || [])
        .map(function (landmark) {
          var point = projectMapLonLat(landmark.lon, landmark.lat);
          var isLeft = landmark.side === "left";
          return (
            '<g class="map-landmark landmark-' +
            Utils.escapeHtml(landmark.kind || "civic") +
            '" transform="translate(' +
            point.x.toFixed(1) +
            " " +
            point.y.toFixed(1) +
            ')"><circle r="3.4"></circle><text x="' +
            (isLeft ? -8 : 8) +
            '" y="-5" text-anchor="' +
            (isLeft ? "end" : "start") +
            '">' +
            Utils.escapeHtml(landmark.label) +
            "</text></g>"
          );
        })
        .join("");
    }

    labelLayer.innerHTML = map.districts
      .filter(function (district) {
        return !["中區", "東區", "南區", "西區"].includes(district.name);
      })
      .map(function (district) {
        return (
          '<text x="' +
          Utils.escapeHtml(district.labelX) +
          '" y="' +
          Utils.escapeHtml(district.labelY) +
          '">' +
          Utils.escapeHtml(district.name) +
          "</text>"
        );
      })
      .join("");
  }

  function getMapPointPosition(point) {
    var coords = mapPointCoordinates[point.id];
    if (coords) return projectMapLonLat(coords.lon, coords.lat);
    return { x: Number(point.x) || 0, y: Number(point.y) || 0 };
  }

  function projectMapLonLat(lon, lat) {
    var map = DATA.taichungDistrictMap || {};
    var bounds = map.bounds || {};
    var width = Number(map.width) || 760;
    var height = Number(map.height) || 500;
    var minLon = Number(bounds.minLon);
    var maxLon = Number(bounds.maxLon);
    var minLat = Number(bounds.minLat);
    var maxLat = Number(bounds.maxLat);
    if (![minLon, maxLon, minLat, maxLat].every(Number.isFinite)) return { x: 0, y: 0 };
    var pad = 26;
    var scale = Math.min((width - pad * 2) / (maxLon - minLon), (height - pad * 2) / (maxLat - minLat));
    var mapWidth = (maxLon - minLon) * scale;
    var mapHeight = (maxLat - minLat) * scale;
    return {
      x: (width - mapWidth) / 2 + (Number(lon) - minLon) * scale,
      y: (height - mapHeight) / 2 + (maxLat - Number(lat)) * scale
    };
  }

  function renderMapSnapshot(snapshot, allPoints, visiblePoints, selected) {
    var target = Utils.byId("mapSnapshot");
    var density = DATA.officialCoordinateDensity || {};
    if (!target) return;
    var context = getMapQueryContext(allPoints, visiblePoints, selected);
    target.innerHTML =
      '<p class="eyebrow">Official Scope</p><span class="' +
      Utils.badgeClass(context.riskLevel) +
      '">' +
      Utils.escapeHtml(context.conclusion) +
      "</span><h3>" +
      Utils.escapeHtml(context.targetLabel) +
      "</h3><p>" +
      Utils.escapeHtml(context.message) +
      "</p><dl>" +
      "<div><dt>查詢範圍</dt><dd>" +
      Utils.escapeHtml(context.scopeLabel) +
      "</dd></div><div><dt>相關標記</dt><dd>" +
      Utils.numberText(visiblePoints.length, " 個") +
      "</dd></div><div><dt>demo 場域</dt><dd>" +
      Utils.numberText(context.relatedZones.length, " 筆") +
      "</dd></div><div><dt>官方禁限區</dt><dd>" +
      Utils.numberText(snapshot.officialZoneCount || 0, " 處") +
      "</dd></div><div><dt>座標摘要</dt><dd>" +
      Utils.numberText(density.extractedCoordinateCount || 0, " 點") +
      "</dd></div></dl>";
  }

  function renderMapSelected(point) {
    var target = Utils.byId("mapSelectedInfo");
    if (!target) return;
    if (!point) {
      var district = state.map.selectedDistrict || "全臺中";
      target.innerHTML =
        '<p class="eyebrow">Selected Risk Point</p><span class="badge medium">需進一步查詢</span><h3>' +
        Utils.escapeHtml(district) +
        '</h3><p>目前篩選條件下沒有對應的地圖標記。仍請以民航局系統與臺中市最新公告確認，不要以本工具作為准駁依據。</p>' +
        (state.map.selectedDistrict
          ? '<button class="map-apply-button" type="button" data-apply-map-district="' + Utils.escapeHtml(state.map.selectedDistrict) + '">帶入風險檢查器</button>'
          : "");
      return;
    }
    target.innerHTML =
      '<p class="eyebrow">Selected Risk Point</p><span class="' +
      Utils.badgeClass(point.level) +
      '">' +
      Utils.escapeHtml(point.level) +
      '風險</span><h3>' +
      Utils.escapeHtml(point.title) +
      "</h3><dl>" +
      "<div><dt>行政區</dt><dd>" +
      Utils.escapeHtml(point.district) +
      "</dd></div><div><dt>類型</dt><dd>" +
      Utils.escapeHtml(point.category) +
      "</dd></div></dl><p>" +
      Utils.escapeHtml(point.reason) +
      "</p><p class=\"map-action\">" +
      Utils.escapeHtml(point.action) +
      '</p><button class="map-apply-button" type="button" data-apply-map-point="' +
      Utils.escapeHtml(point.id) +
      '">帶入風險檢查器</button>';
  }

  function renderMapHotList(points) {
    var target = Utils.byId("mapHotList");
    if (!target) return;
    var sorted = points
      .slice()
      .sort(function (a, b) {
        return (riskRank[b.level] || 0) - (riskRank[a.level] || 0) || a.title.localeCompare(b.title, "zh-Hant");
      })
      .slice(0, 10);
    if (!sorted.length) {
      target.innerHTML =
        '<p class="eyebrow">Related Points</p><h3>相關風險點</h3><p>目前條件沒有對應標記。請放寬行政區或風險篩選，並以官方系統查詢實際禁限區。</p>';
      return;
    }
    target.innerHTML =
      '<p class="eyebrow">Related Points</p><h3>相關風險點</h3><div>' +
      sorted
        .map(function (point, index) {
          var selected = point.id === state.map.selectedPointId ? " active" : "";
          return (
            '<button type="button" class="map-hot-item' +
            selected +
            '" data-map-point="' +
            Utils.escapeHtml(point.id) +
            '"><span class="' +
            mapLevelClass(point.level) +
            '">' +
            String(index + 1).padStart(2, "0") +
            '</span><strong>' +
            Utils.escapeHtml(point.title) +
            '</strong><em>' +
            Utils.escapeHtml(point.level + "風險｜" + point.district) +
            "</em></button>"
          );
        })
        .join("") +
      "</div>";
  }

  function renderMapAuxPanel(allPoints, visiblePoints, selected) {
    var tabs = Utils.byId("mapAuxTabs");
    var panel = Utils.byId("mapAuxPanel");
    if (!panel) return;
    var active = state.map.activeMapTab || "timeline";
    if (tabs) {
      Array.from(tabs.querySelectorAll("[data-map-tab]")).forEach(function (button) {
        var tab = button.getAttribute("data-map-tab");
        button.classList.toggle("active", tab === active);
        button.setAttribute("aria-selected", tab === active ? "true" : "false");
      });
    }

    if (active === "limits") {
      var sources = (DATA.metadata.sources || []).slice(0, 5);
      panel.innerHTML =
        "<h3>資料限制</h3><p>本地圖是教學用離線查詢台，不是官方核准或完整 GIS 禁限區圖層。實際飛行前仍應查詢民航局系統與臺中市最新公告。</p><ul>" +
        sources
          .map(function (source) {
            return "<li>" + Utils.escapeHtml(source.name) + "</li>";
          })
          .join("") +
        "</ul>";
      return;
    }

    if (active === "checklist") {
      var checklist = (DATA.checklistItems || [])
        .filter(function (item) {
          return ["法規", "場地", "天氣", "飛行中"].includes(item.category);
        })
        .slice(0, 7);
      panel.innerHTML =
        "<h3>快速 checklist</h3><ul>" +
        checklist
          .map(function (item) {
            return "<li><strong>" + Utils.escapeHtml(item.category) + "</strong> " + Utils.escapeHtml(item.item) + "</li>";
          })
          .join("") +
        "</ul>";
      return;
    }

    panel.innerHTML =
      "<h3>官方時間軸</h3><ol class=\"map-timeline\">" +
      (DATA.officialTimeline || [])
        .map(function (item) {
          return (
            "<li><time>" +
            Utils.escapeHtml(item.date) +
            "</time><strong>" +
            Utils.escapeHtml(item.title) +
            "</strong><p>" +
            Utils.escapeHtml(item.detail) +
            "</p></li>"
          );
        })
        .join("") +
      "</ol>";
  }

  function getVisibleMapPoints(points) {
    var selectedDistrict = state.map.selectedDistrict;
    return points.filter(function (point) {
      var matchDistrict = !selectedDistrict || pointMatchesDistrict(point, selectedDistrict);
      var matchLevel = state.map.queryLevel === "all" || point.level === state.map.queryLevel;
      return matchDistrict && matchLevel;
    });
  }

  function selectMapPoint(id, options) {
    if (!id) return;
    var point = findMapPoint(id);
    if (options && options.focusView && point) {
      state.map.view = inferMapView(point);
      state.map.viewport = focusMapViewportOnPoint(point, state.map.view);
    }
    if (point) {
      state.map.selectedDistrict = getPrimaryDistrict(point) || state.map.selectedDistrict;
    }
    state.map.selectedPointId = id;
    persistMapState();
    renderTaichungMap();
  }

  function selectMapDistrict(district) {
    state.map.selectedDistrict = district || "";
    state.map.selectedPointId = null;
    if (district) {
      state.map.view = inferDistrictView(district);
      state.map.viewport = normalizeMapViewport(parseViewBox(mapViews[state.map.view].viewBox), defaultMapViewport);
    } else {
      state.map.view = "all";
      state.map.viewport = normalizeMapViewport(parseViewBox(mapViews.all.viewBox), defaultMapViewport);
    }
    var points = getVisibleMapPoints(DATA.taichungMapPoints || []);
    if (points.length) state.map.selectedPointId = points[0].id;
    persistMapState();
    renderTaichungMap();
  }

  function findMapPoint(id) {
    return (DATA.taichungMapPoints || []).find(function (point) {
      return point.id === id;
    });
  }

  function inferMapView(point) {
    var text = [point.district, point.title, point.category].join(" ");
    if (/和平|梨山|谷關|山區|登山|森林/.test(text)) return "mountain";
    if (/清水|梧棲|沙鹿|龍井|大安|大甲|外埔|高美|臺中港|港區|海線/.test(text)) return "coast";
    if (/東勢|新社|石岡|豐原|后里|神岡|潭子|大雅|山城/.test(text)) return "hills";
    return "urban";
  }

  function inferDistrictView(district) {
    if (/清水|梧棲|沙鹿|龍井|大安|大甲|外埔|大肚/.test(district)) return "coast";
    if (/和平/.test(district)) return "mountain";
    if (/東勢|新社|石岡|豐原|后里|神岡|潭子|大雅/.test(district)) return "hills";
    return "urban";
  }

  function applyMapPointToRiskForm(id) {
    var point = findMapPoint(id);
    if (!point) return;
    var text = [point.title, point.district, point.category, point.reason].join(" ");
    var district = getPrimaryDistrict(point);
    if (district) Utils.byId("districtInput").value = district;
    Utils.byId("airportInput").checked = /機場|飛行場|清泉崗|航線/.test(text);
    Utils.byId("crowdInput").checked = /人群|活動|賽事|市集|公園|觀光|宗教|商圈|節慶/.test(text);
    Utils.byId("roadInput").checked = /道路|交通|港|車站|鐵路|高鐵|捷運|交流道/.test(text);
    Utils.byId("buildingInput").checked = /市區|商圈|建築|住宅|港區|校園/.test(text);
    if (/夜間|燈會|煙火/.test(text)) Utils.byId("nightInput").checked = true;
    state.lastRisk = Engine.calculateRisk(readRiskInput());
    renderRiskResult();
    renderKpis();
    renderInsights();
  }

  function applyMapDistrictToRiskForm(district) {
    if (!district) return;
    Utils.byId("districtInput").value = district;
    var relatedText = getRelatedTextForDistrict(district);
    Utils.byId("airportInput").checked = /機場|飛行場|清泉崗|航線/.test(relatedText);
    Utils.byId("crowdInput").checked = /人群|活動|賽事|市集|公園|觀光|宗教|商圈|節慶/.test(relatedText);
    Utils.byId("roadInput").checked = /道路|交通|港|車站|鐵路|高鐵|捷運|交流道|國道/.test(relatedText);
    Utils.byId("buildingInput").checked = /市區|商圈|建築|住宅|港區|校園|政府機關|醫院/.test(relatedText);
    if (/夜間|燈會|煙火/.test(relatedText)) Utils.byId("nightInput").checked = true;
    state.lastRisk = Engine.calculateRisk(readRiskInput());
    renderRiskResult();
    renderKpis();
    renderInsights();
  }

  function persistMapState() {
    Utils.setStorage(STORAGE_KEYS.map, {
      selectedDistrict: state.map.selectedDistrict,
      selectedPointId: state.map.selectedPointId,
      queryLevel: state.map.queryLevel,
      view: state.map.view,
      viewport: normalizeMapViewport(state.map.viewport, defaultMapViewport),
      activeMapTab: state.map.activeMapTab,
      visibleLayers: state.map.visibleLayers
    });
  }

  function getSelectedMapPoint(points) {
    return (
      points.find(function (point) {
        return point.id === state.map.selectedPointId;
      }) || null
    );
  }

  function normalizeMapLayers(layers) {
    return {
      roads: !layers || layers.roads !== false,
      labels: !layers || layers.labels !== false,
      density: !layers || layers.density !== false
    };
  }

  function pointMatchesDistrict(point, district) {
    return !district || String(point.district || "").indexOf(district) !== -1;
  }

  function zoneMatchesDistrict(zone, district) {
    return !district || zone.district === district || String(zone.district || "").indexOf(district) !== -1;
  }

  function getPrimaryDistrict(point) {
    if (!point) return "";
    return (
      (DATA.districts || []).find(function (name) {
        return String(point.district || "").indexOf(name) !== -1;
      }) || ""
    );
  }

  function getRelatedZonesForDistrict(district) {
    if (!district) return DATA.taichungRiskZones || [];
    return (DATA.taichungRiskZones || []).filter(function (zone) {
      return zoneMatchesDistrict(zone, district);
    });
  }

  function getRelatedTextForDistrict(district) {
    var points = (DATA.taichungMapPoints || []).filter(function (point) {
      return pointMatchesDistrict(point, district);
    });
    var zones = getRelatedZonesForDistrict(district);
    return points
      .map(function (point) {
        return [point.title, point.category, point.reason].join(" ");
      })
      .concat(
        zones.map(function (zone) {
          return [zone.name, zone.zoneType, zone.reason].join(" ");
        })
      )
      .join(" ");
  }

  function getHighestRiskLevel(points, zones) {
    var levels = [];
    (points || []).forEach(function (point) {
      levels.push(point.level);
    });
    (zones || []).forEach(function (zone) {
      levels.push(zone.riskLevel);
    });
    return levels.sort(function (a, b) {
      return (riskRank[b] || 0) - (riskRank[a] || 0);
    })[0] || "中";
  }

  function getMapQueryContext(allPoints, visiblePoints, selected) {
    var selectedDistrict = state.map.selectedDistrict || (selected ? getPrimaryDistrict(selected) : "");
    var relatedZones = getRelatedZonesForDistrict(selectedDistrict);
    if (!selected && !selectedDistrict) {
      return {
        targetLabel: "全臺中",
        scopeLabel: "尚未指定地點",
        relatedZones: relatedZones,
        riskLevel: "中",
        conclusion: "請先選擇地點",
        message: "可點選行政區、風險標記，或使用上方地標定位；系統會同步篩出相關提醒。"
      };
    }
    var riskLevel = getHighestRiskLevel(visiblePoints, relatedZones);
    var officialNeeded =
      (selected && selected.level !== "中") ||
      relatedZones.some(function (zone) {
        return zone.needOfficialCheck;
      });
    var targetLabel = selected ? selected.title : selectedDistrict || "全臺中";
    var scopeLabel = selectedDistrict || "全臺中";
    var conclusion = "需進一步查詢官方資料";
    var message = "請以民航局系統與臺中市最新公告確認，本工具只做風險提示。";
    if (riskLevel === "極高") {
      conclusion = "不建議自行判斷";
      message = "此查詢目標涉及較高風險提示，務必先查官方圖資、公告與場域管理規範。";
    } else if (officialNeeded || riskLevel === "高") {
      conclusion = "需查官方資料";
      message = "目前資料顯示可能涉及官方查詢或場域管理需求，請勿只依本頁判斷。";
    }
    return {
      targetLabel: targetLabel,
      scopeLabel: scopeLabel,
      relatedZones: relatedZones,
      riskLevel: riskLevel,
      conclusion: conclusion,
      message: message
    };
  }

  function mapLevelClass(level) {
    if (level === "極高") return "map-level-danger";
    if (level === "高") return "map-level-high";
    return "map-level-medium";
  }

  function getFilteredZones() {
    var district = Utils.byId("zoneDistrictFilter").value;
    var zoneType = Utils.byId("zoneTypeFilter").value;
    var riskLevel = Utils.byId("zoneRiskFilter").value;
    return (DATA.taichungRiskZones || []).filter(function (zone) {
      return (!district || zone.district === district) && (!zoneType || zone.zoneType === zoneType) && (!riskLevel || zone.riskLevel === riskLevel);
    });
  }

  function renderRiskZoneDashboard() {
    var zones = getFilteredZones();
    state.filteredZones = zones;
    var sortedTop = zones
      .slice()
      .sort(function (a, b) {
        return (riskRank[b.riskLevel] || 0) - (riskRank[a.riskLevel] || 0) || a.name.localeCompare(b.name, "zh-Hant");
      })
      .slice(0, 10);
    Utils.byId("topZones").innerHTML = sortedTop
      .map(function (zone) {
        return '<li><strong>' + Utils.escapeHtml(zone.name) + '</strong><br><span class="' + Utils.badgeClass(zone.riskLevel) + '">' + Utils.escapeHtml(zone.riskLevel) + "</span> " + Utils.escapeHtml(zone.district + " / " + zone.zoneType) + "</li>";
      })
      .join("");
    Utils.byId("zoneTableBody").innerHTML = zones
      .map(function (zone) {
        return (
          "<tr><td>" +
          Utils.escapeHtml(zone.name) +
          "</td><td>" +
          Utils.escapeHtml(zone.district) +
          "</td><td>" +
          Utils.escapeHtml(zone.zoneType) +
          '</td><td><span class="' +
          Utils.badgeClass(zone.riskLevel) +
          '">' +
          Utils.escapeHtml(zone.riskLevel) +
          "</span></td><td>" +
          Utils.boolText(zone.needOfficialCheck) +
          "</td><td>" +
          Utils.escapeHtml(zone.suggestedAction) +
          "</td></tr>"
        );
      })
      .join("");
    Charts.renderBarChart("zoneTypeChart", Utils.toEntries(Utils.countBy(zones, "zoneType")).sort(valueDesc), { limit: 10 });
    Charts.renderBarChart("districtChart", Utils.toEntries(Utils.countBy(zones, "district")).sort(valueDesc), { limit: 10 });
    Charts.renderDonutChart("officialCheckChart", [
      { label: "需要查詢", value: zones.filter(function (zone) { return zone.needOfficialCheck; }).length },
      { label: "未標記", value: zones.filter(function (zone) { return !zone.needOfficialCheck; }).length }
    ]);
  }

  function renderChecklist() {
    var groups = groupBy(DATA.checklistItems || [], "category");
    Utils.byId("checklistGroups").innerHTML = Object.keys(groups)
      .map(function (category) {
        var items = groups[category];
        var requiredCount = items.filter(function (item) {
          return item.required;
        }).length;
        return (
          '<article class="card checklist-group"><h3>' +
          Utils.escapeHtml(category) +
          '<span class="meta-pill">必要 ' +
          requiredCount +
          '</span></h3><div class="checklist-items">' +
          items
            .map(function (item) {
              var checked = state.checkedItems.has(item.id) ? " checked" : "";
              return (
                '<label class="checklist-item"><input type="checkbox" data-check-id="' +
                Utils.escapeHtml(item.id) +
                '"' +
                checked +
                "><span>" +
                Utils.escapeHtml(item.item) +
                (item.required ? ' <span class="badge medium">必要</span>' : "") +
                "<small>" +
                Utils.escapeHtml(item.riskIfMissing) +
                "</small></span></label>"
              );
            })
            .join("") +
          "</div></article>"
        );
      })
      .join("");
  }

  function renderChecklistSummary() {
    var items = DATA.checklistItems || [];
    var checkedCount = items.filter(function (item) {
      return state.checkedItems.has(item.id);
    }).length;
    var percent = items.length ? Math.round((checkedCount / items.length) * 100) : 0;
    var missingRequired = items.filter(function (item) {
      return item.required && !state.checkedItems.has(item.id);
    });
    Utils.byId("checklistPercentText").textContent = percent + "% 完成";
    Utils.byId("checklistWarning").textContent = missingRequired.length
      ? "尚有 " + missingRequired.length + " 個必要項目未完成。"
      : "必要項目已完成，仍請依官方資料進行最後確認。";
    Charts.renderGauge("checklistGauge", percent, "完成率");
    Charts.renderGauge("chartChecklistGauge", percent, "完成率");
  }

  function saveChecklist() {
    Utils.setStorage(STORAGE_KEYS.checklist, Array.from(state.checkedItems));
  }

  function exportChecklist() {
    var rows = (DATA.checklistItems || []).map(function (item) {
      return {
        category: item.category,
        item: item.item,
        required: item.required ? "是" : "否",
        checked: state.checkedItems.has(item.id) ? "已完成" : "未完成",
        riskIfMissing: item.riskIfMissing
      };
    });
    Utils.downloadCsv("taichung-drone-checklist.csv", rows, [
      { key: "category", label: "分類" },
      { key: "item", label: "項目" },
      { key: "required", label: "必要" },
      { key: "checked", label: "狀態" },
      { key: "riskIfMissing", label: "未完成風險" }
    ]);
  }

  function renderScenarios() {
    var rows = getScenarioRows();
    var sort = Utils.byId("scenarioSort").value;
    if (sort === "score-asc") rows.sort(function (a, b) { return a.computedScore - b.computedScore; });
    else if (sort === "district-asc") rows.sort(function (a, b) { return a.district.localeCompare(b.district, "zh-Hant"); });
    else rows.sort(function (a, b) { return b.computedScore - a.computedScore; });

    Utils.byId("scenarioCards").innerHTML = rows
      .map(function (scenario) {
        return (
          '<article class="card scenario-card"><span class="' +
          Utils.badgeClass(scenario.computedLevel) +
          '">' +
          Utils.escapeHtml(scenario.computedLevel) +
          "風險</span><h3>" +
          Utils.escapeHtml(scenario.title) +
          '</h3><p class="muted">' +
          Utils.escapeHtml(scenario.suggestion) +
          '</p><div class="scenario-meta">' +
          meta("行政區", scenario.district) +
          meta("目的", scenario.purpose) +
          meta("高度", scenario.altitude + "m") +
          meta("重量", scenario.droneWeight + "g") +
          meta("夜間", Utils.boolText(scenario.isNight)) +
          meta("人群", Utils.boolText(scenario.nearCrowd)) +
          meta("道路", Utils.boolText(scenario.nearRoad)) +
          '</div><strong class="meta-pill">分數 ' +
          scenario.computedScore +
          '</strong><details><summary>查看風險原因</summary><ul class="reason-list">' +
          scenario.reasons
            .map(function (reason) {
              return "<li>+" + reason.points + " " + Utils.escapeHtml(reason.reason) + "</li>";
            })
            .join("") +
          "</ul></details></article>"
        );
      })
      .join("");
  }

  function meta(label, value) {
    return '<span class="meta-pill">' + Utils.escapeHtml(label) + " " + Utils.escapeHtml(value) + "</span>";
  }

  function getScenarioRows() {
    return (DATA.flightScenarios || []).map(function (scenario) {
      var evaluated = Engine.evaluateScenario(scenario);
      return Object.assign({}, scenario, {
        computedScore: evaluated.score,
        computedLevel: evaluated.level.label,
        officialCheck: evaluated.flags.officialCheck,
        reasons: evaluated.reasons
      });
    });
  }

  function renderQuiz() {
    var form = Utils.byId("quizForm");
    form.innerHTML =
      (DATA.quizQuestions || [])
        .map(function (question, index) {
          return (
            '<div class="quiz-question"><h3>' +
            (index + 1) +
            ". " +
            Utils.escapeHtml(question.question) +
            '</h3><div class="quiz-options">' +
            question.options
              .map(function (option, optionIndex) {
                return (
                  '<label><input type="radio" name="' +
                  Utils.escapeHtml(question.id) +
                  '" value="' +
                  optionIndex +
                  '"><span>' +
                  Utils.escapeHtml(option) +
                  "</span></label>"
                );
              })
              .join("") +
            "</div></div>"
          );
        })
        .join("") +
      '<button class="primary-action" type="submit">提交測驗</button>';
  }

  function submitQuiz(event) {
    event.preventDefault();
    var questions = DATA.quizQuestions || [];
    var wrong = [];
    var score = 0;
    questions.forEach(function (question) {
      var selected = document.querySelector('input[name="' + question.id + '"]:checked');
      var selectedIndex = selected ? Number(selected.value) : -1;
      if (selectedIndex === question.answerIndex) {
        score += 1;
      } else {
        wrong.push({
          question: question.question,
          answer: question.options[question.answerIndex],
          explanation: question.explanation
        });
      }
    });
    var percent = questions.length ? Math.round((score / questions.length) * 100) : 0;
    Utils.byId("quizResult").innerHTML =
      '<h3>分數：' +
      score +
      " / " +
      questions.length +
      "（" +
      percent +
      '%）</h3>' +
      (wrong.length
        ? '<ul class="reason-list">' +
          wrong
            .map(function (item) {
              return "<li><strong>" + Utils.escapeHtml(item.question) + "</strong><br>正確答案：" + Utils.escapeHtml(item.answer) + "<br>" + Utils.escapeHtml(item.explanation) + "</li>";
            })
            .join("") +
          "</ul>"
        : "<p>全部答對。仍請記得正式飛行前查詢官方圖資與公告。</p>");
  }

  function renderCharts() {
    var zones = DATA.taichungRiskZones || [];
    var scenarios = getScenarioRows();
    Charts.renderBarChart("chartZoneTypes", Utils.toEntries(Utils.countBy(zones, "zoneType")).sort(valueDesc), { limit: 10 });
    Charts.renderDonutChart("chartRiskLevels", Utils.toEntries(Utils.countBy(zones, "riskLevel")).sort(riskEntrySort));
    Charts.renderDistribution("chartScenarioDistribution", Utils.toEntries(Utils.countBy(scenarios, "computedLevel")).sort(riskEntrySort));
    Charts.renderWeightChart("chartWeights", DATA.droneTypes || []);
  }

  function renderDataTable() {
    var config = tableConfigs[state.activeTable];
    var tableState = state.table[state.activeTable];
    var rows = config.rows();
    var searched = Utils.searchRows(rows, tableState.search, config.searchFields);
    var sorted = Utils.sortRows(searched, tableState.sortKey, tableState.sortDir);
    var page = Utils.paginate(sorted, tableState.page, 10);
    tableState.page = page.page;

    Utils.byId("dataTableHead").innerHTML =
      "<tr>" +
      config.columns
        .map(function (column) {
          var indicator = tableState.sortKey === column.key ? (tableState.sortDir === "asc" ? " ▲" : " ▼") : "";
          return '<th><button type="button" data-sort-key="' + Utils.escapeHtml(column.key) + '">' + Utils.escapeHtml(column.label + indicator) + "</button></th>";
        })
        .join("") +
      "</tr>";

    Utils.byId("dataTableBody").innerHTML = page.rows.length
      ? page.rows
          .map(function (row) {
            return (
              "<tr>" +
              config.columns
                .map(function (column) {
                  return "<td>" + renderCell(row, column.key) + "</td>";
                })
                .join("") +
              "</tr>"
            );
          })
          .join("")
      : '<tr><td colspan="' + config.columns.length + '">沒有符合條件的資料。</td></tr>';

    Utils.byId("pageInfo").textContent = "第 " + page.page + " / " + page.totalPages + " 頁，共 " + page.total + " 筆";
    Utils.byId("prevPage").disabled = page.page <= 1;
    Utils.byId("nextPage").disabled = page.page >= page.totalPages;
  }

  function renderCell(row, key) {
    var value = row[key];
    if (key === "riskLevel" || key === "computedLevel") {
      return '<span class="' + Utils.badgeClass(value) + '">' + Utils.escapeHtml(value) + "</span>";
    }
    if (typeof value === "boolean") return Utils.boolText(value);
    if (key === "altitude") return Utils.escapeHtml(value + "m");
    if (key === "droneWeight") return Utils.escapeHtml(value + "g");
    return Utils.escapeHtml(value);
  }

  function exportCurrentTable() {
    var config = tableConfigs[state.activeTable];
    var tableState = state.table[state.activeTable];
    var rows = Utils.sortRows(Utils.searchRows(config.rows(), tableState.search, config.searchFields), tableState.sortKey, tableState.sortDir);
    Utils.downloadCsv("taichung-drone-" + state.activeTable + ".csv", rows, config.columns);
  }

  function renderInsights() {
    var zones = DATA.taichungRiskZones || [];
    var scenarios = getScenarioRows();
    var checklistItems = DATA.checklistItems || [];
    var missingRequired = checklistItems.filter(function (item) {
      return item.required && !state.checkedItems.has(item.id);
    });
    var topZoneType = topEntry(Utils.toEntries(Utils.countBy(zones.filter(function (zone) {
      return riskRank[zone.riskLevel] >= 3;
    }), "zoneType")));
    var topDistrict = topEntry(Utils.toEntries(Utils.countBy(zones, "district")));
    var highPurpose = topEntry(Utils.toEntries(Utils.countBy(scenarios.filter(function (scenario) {
      return scenario.computedScore >= 50;
    }), "purpose")));
    var topRuleCategory = topEntry(Utils.toEntries(Utils.countBy(DATA.droneRules || [], "category")));
    var officialRatio = zones.length
      ? Math.round((zones.filter(function (zone) { return zone.needOfficialCheck; }).length / zones.length) * 100)
      : 0;
    var snapshot = DATA.metadata.officialSnapshot || {};
    var currentRisk = state.lastRisk
      ? "目前輸入條件分數為 " + state.lastRisk.score + "，等級為「" + state.lastRisk.level.label + "」。"
      : "尚未輸入自訂任務，KPI 使用 demo 情境作為基準。";

    var insights = [
      (snapshot.mapMonth || "2026 年 6 月") + "臺中市公告版本列示禁限區共 " + (snapshot.officialZoneCount || 0) + " 處，本專題地圖只呈現區域級查詢提醒。",
      "高風險 demo 場域最多的類型是「" + (topZoneType.label || "無") + "」，共 " + (topZoneType.value || 0) + " 筆。",
      "demo 場域數量最多的行政區是「" + (topDistrict.label || "無") + "」，共 " + (topDistrict.value || 0) + " 筆。",
      "高風險情境最常出現在「" + (highPurpose.label || "無") + "」用途。",
      "目前 checklist 還有 " + missingRequired.length + " 個必要項目未完成。",
      "法規提醒最常出現的分類是「" + (topRuleCategory.label || "無") + "」。",
      "demo 場域中有 " + officialRatio + "% 被標記為需要官方查詢。",
      currentRisk
    ];

    Utils.byId("insightList").innerHTML = insights
      .map(function (insight, index) {
        return '<article class="card insight-card"><span class="meta-pill">Insight ' + (index + 1) + "</span><p>" + Utils.escapeHtml(insight) + "</p></article>";
      })
      .join("");
  }

  function groupBy(rows, field) {
    return rows.reduce(function (acc, row) {
      var key = row[field] || "未分類";
      if (!acc[key]) acc[key] = [];
      acc[key].push(row);
      return acc;
    }, {});
  }

  function topEntry(entries) {
    return (entries || []).sort(valueDesc)[0] || { label: "", value: 0 };
  }

  function valueDesc(a, b) {
    return (Number(b.value) || 0) - (Number(a.value) || 0) || String(a.label).localeCompare(String(b.label), "zh-Hant");
  }

  function riskEntrySort(a, b) {
    return (riskRank[a.label] || 0) - (riskRank[b.label] || 0);
  }
})();
