// A4 保真 fixture 產生器:用 jsdom 載入 legacy 真實 index.html + 5 支 script,
// 觸發 DOMContentLoaded 讓舊站完整 init(),再模擬多組互動(風險檢查器提交、
// 場域篩選、checklist 勾選、情境排序、測驗作答、資料表搜尋/排序/分頁切換),
// 逐一截取各 DOM 容器的 innerHTML/textContent,作為 TS 移植版的行為基準。
//
// 重跑方式(於 app/ 目錄):node tests/fixtures/generate-legacy-sections-fixtures.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const here = dirname(fileURLToPath(import.meta.url));
const legacyRoot = resolve(here, "../../../legacy"); // 舊版站(2026-09-07 從根目錄搬進 legacy/)

const html = readFileSync(resolve(legacyRoot, "index.html"), "utf8");
const JSDOM_URL = "http://localhost/legacy/index.html"; // localStorage 需要真實 origin,file:// 會拋 SecurityError
const dom = new JSDOM(html, { runScripts: "outside-only", url: JSDOM_URL });
const { window } = dom;

for (const rel of ["js/data.js", "js/utils.js", "js/rules.js", "js/charts.js", "js/app.js"]) {
  const code = readFileSync(resolve(legacyRoot, rel), "utf8");
  window.eval(code);
}

// jsdom 沒有 localStorage 的完整實作在部分版本會拋錯,包一層防護(legacy getStorage/setStorage 已有 try-catch)
window.document.dispatchEvent(new window.Event("DOMContentLoaded", { bubbles: true, cancelable: true }));

function html_(id) {
  const element = window.document.getElementById(id);
  return element ? element.innerHTML : null;
}
function text_(id) {
  const element = window.document.getElementById(id);
  return element ? element.textContent : null;
}
function setValue(id, value) {
  window.document.getElementById(id).value = value;
}
function setChecked(id, checked) {
  window.document.getElementById(id).checked = checked;
}
function click(id) {
  window.document.getElementById(id).click();
}
function dispatchChange(id) {
  window.document.getElementById(id).dispatchEvent(new window.Event("change", { bubbles: true }));
}
function dispatchSubmit(id) {
  const form = window.document.getElementById(id);
  const event = new window.Event("submit", { bubbles: true, cancelable: true });
  form.dispatchEvent(event);
}

const fixture = {};

// ---- 初始狀態(尚未互動)----
fixture.initial = {
  kpiGrid: html_("kpiGrid"),
  heroRiskScore: text_("heroRiskScore"),
  heroOfficialState: text_("heroOfficialState"),
  riskResult: html_("riskResult"),
  ruleCards: html_("ruleCards"),
  topZones: html_("topZones"),
  zoneTableBody: html_("zoneTableBody"),
  checklistGroups: html_("checklistGroups"),
  checklistPercentText: text_("checklistPercentText"),
  checklistWarning: text_("checklistWarning"),
  scenarioCards: html_("scenarioCards"),
  quizForm: html_("quizForm"),
  quizResult: html_("quizResult"),
  dataTableHead: html_("dataTableHead"),
  dataTableBody: html_("dataTableBody"),
  pageInfo: text_("pageInfo"),
  insightList: html_("insightList"),
  sourceCount: text_("sourceCount"),
  checklistCount: text_("checklistCount"),
  zoneCount: text_("zoneCount"),
  sourceList: html_("sourceList"),
};

// ---- 風險檢查器提交(對應 rules.test.ts 的 case-02 驗收案例)----
setValue("districtInput", "西屯區");
setValue("purposeInput", "商業攝影");
setValue("weightInput", "1500");
setValue("altitudeInput", "80");
setChecked("nightInput", true);
setChecked("crowdInput", true);
setChecked("buildingInput", false);
setChecked("roadInput", false);
setChecked("airportInput", false);
setChecked("organizationInput", false);
dispatchSubmit("riskForm");
fixture.afterRiskSubmit = {
  riskResult: html_("riskResult"),
  kpiGrid: html_("kpiGrid"),
  heroRiskScore: text_("heroRiskScore"),
  heroOfficialState: text_("heroOfficialState"),
  insightList: html_("insightList"),
};

// ---- 場域篩選:行政區=沙鹿區 ----
setValue("zoneDistrictFilter", "沙鹿區");
dispatchChange("zoneDistrictFilter");
fixture.afterZoneFilterDistrict = {
  topZones: html_("topZones"),
  zoneTableBody: html_("zoneTableBody"),
};
setValue("zoneDistrictFilter", "");
dispatchChange("zoneDistrictFilter");

// ---- 場域篩選:風險等級=極高 ----
setValue("zoneRiskFilter", "極高");
dispatchChange("zoneRiskFilter");
fixture.afterZoneFilterRisk = {
  topZones: html_("topZones"),
  zoneTableBody: html_("zoneTableBody"),
};
setValue("zoneRiskFilter", "");
dispatchChange("zoneRiskFilter");

// ---- checklist 勾選 3 項 ----
const checklistItems = window.TAICHUNG_DRONE_DATA.checklistItems;
const toCheck = [checklistItems[0].id, checklistItems[1].id, checklistItems[2].id];
toCheck.forEach((id) => {
  const input = window.document.querySelector(`[data-check-id="${id}"]`);
  input.checked = true;
  input.dispatchEvent(new window.Event("change", { bubbles: true }));
});
fixture.afterChecklistCheck = {
  checkedIds: toCheck,
  checklistPercentText: text_("checklistPercentText"),
  checklistWarning: text_("checklistWarning"),
  checklistGroups: html_("checklistGroups"),
};

// ---- 情境排序:score-asc / district-asc ----
setValue("scenarioSort", "score-asc");
dispatchChange("scenarioSort");
fixture.afterScenarioSortScoreAsc = { scenarioCards: html_("scenarioCards") };
setValue("scenarioSort", "district-asc");
dispatchChange("scenarioSort");
fixture.afterScenarioSortDistrictAsc = { scenarioCards: html_("scenarioCards") };
setValue("scenarioSort", "score-desc");
dispatchChange("scenarioSort");

// ---- 測驗作答:全對 / 部分錯 ----
const quizQuestions = window.TAICHUNG_DRONE_DATA.quizQuestions;
quizQuestions.forEach((question) => {
  const radios = window.document.querySelectorAll(`input[name="${question.id}"]`);
  radios[question.answerIndex].checked = true;
});
dispatchSubmit("quizForm");
fixture.afterQuizAllCorrect = { quizResult: html_("quizResult") };

click("resetQuiz");
const wrongAnswers = {};
quizQuestions.forEach((question, index) => {
  const radios = window.document.querySelectorAll(`input[name="${question.id}"]`);
  const wrongIndex = index % 2 === 0 ? (question.answerIndex + 1) % question.options.length : question.answerIndex;
  radios[wrongIndex].checked = true;
  wrongAnswers[question.id] = wrongIndex;
});
dispatchSubmit("quizForm");
fixture.afterQuizPartialWrong = { quizResult: html_("quizResult"), wrongAnswers };

// ---- 資料表:切到 zones 頁籤 + 搜尋 + 排序 + 換頁 ----
window.document.querySelector('[data-table-tab="zones"]').click();
fixture.afterTableTabZones = {
  dataTableHead: html_("dataTableHead"),
  dataTableBody: html_("dataTableBody"),
  pageInfo: text_("pageInfo"),
};

setValue("tableSearch", "機場");
window.document.getElementById("tableSearch").dispatchEvent(new window.Event("input", { bubbles: true }));
fixture.afterTableSearch = {
  dataTableBody: html_("dataTableBody"),
  pageInfo: text_("pageInfo"),
};
setValue("tableSearch", "");
window.document.getElementById("tableSearch").dispatchEvent(new window.Event("input", { bubbles: true }));

window.document.querySelector('[data-sort-key="name"]').click();
fixture.afterTableSortByName = {
  dataTableHead: html_("dataTableHead"),
  dataTableBody: html_("dataTableBody"),
};

window.document.querySelector('[data-table-tab="scenarios"]').click();
fixture.afterTableTabScenarios = {
  dataTableHead: html_("dataTableHead"),
  dataTableBody: html_("dataTableBody"),
  pageInfo: text_("pageInfo"),
};
click("nextPage");
fixture.afterTableNextPage = {
  dataTableBody: html_("dataTableBody"),
  pageInfo: text_("pageInfo"),
};

window.document.querySelector('[data-table-tab="rules"]').click();

// ---- 第二個獨立 jsdom 實例:模擬「重新載入頁面時 localStorage 已有 3 項勾選紀錄」----
// (區別於上面「使用者即時點擊」情境——legacy 的 checkbox change 事件只重繪摘要/圖表/
// 洞察,不重繪 checklistGroups 本身,故那個情境下 innerHTML 不含 checked 屬性;
// 唯有「頁面載入時 state.checkedItems 已還原」才會讓 renderChecklist() 輸出 checked 屬性。)
const dom2 = new JSDOM(html, { runScripts: "outside-only", url: JSDOM_URL });
dom2.window.localStorage.setItem(
  "taichung-drone-checklist",
  JSON.stringify(toCheck),
);
for (const rel of ["js/data.js", "js/utils.js", "js/rules.js", "js/charts.js", "js/app.js"]) {
  dom2.window.eval(readFileSync(resolve(legacyRoot, rel), "utf8"));
}
dom2.window.document.dispatchEvent(new dom2.window.Event("DOMContentLoaded", { bubbles: true, cancelable: true }));
fixture.checklistRestoredFromStorage = {
  checkedIds: toCheck,
  checklistGroups: dom2.window.document.getElementById("checklistGroups").innerHTML,
  checklistPercentText: dom2.window.document.getElementById("checklistPercentText").textContent,
  checklistWarning: dom2.window.document.getElementById("checklistWarning").textContent,
};

const outPath = resolve(here, "legacy-sections.fixture.json");
writeFileSync(outPath, JSON.stringify(fixture, null, 2), "utf8");
console.log(`fixture written: ${outPath}`);
console.log(`top-level scenarios: ${Object.keys(fixture).length}`);
