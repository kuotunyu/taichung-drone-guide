// A4 保真測試:對照 legacy-sections.fixture.json(由 jsdom 實際跑 legacy app.js 產生)。
// 每個 section 模組的輸出,對相同輸入必須與舊站瀏覽器渲染結果逐位元一致。
import { describe, expect, it } from "vitest";
import { calculateRisk } from "../src/core/rules.ts";
import { itemsForPhase } from "../src/core/checklistPhase.ts";
import {
  checklistItems,
  droneRules,
  droneTypes,
  flightScenarios,
  metadata,
  quizQuestions,
} from "../src/data/content.ts";
import { demoZones } from "../src/data/demoZones.ts";
import { buildKpiCards, computeKpiCards, heroOfficialState, heroRiskScore, NOT_EVALUATED } from "../src/sections/kpis.ts";
import { buildRiskResult } from "../src/sections/riskChecker.ts";
import { buildRuleCards } from "../src/sections/ruleCards.ts";
import {
  buildTopZonesList,
  buildZoneTableRows,
  ZONE_TABLE_LABELS,
  filterZones,
  topRiskZones,
} from "../src/sections/zoneAnalysis.ts";
import {
  CHECKLIST_EXPORT_COLUMNS,
  buildChecklistExportRows,
  buildChecklistGroups,
  computeChecklistSummary,
} from "../src/sections/checklist.ts";
import {
  buildScenarioCards,
  getScenarioRows,
  sortScenarioRows,
} from "../src/sections/scenarios.ts";
import { buildQuizForm, buildQuizResult, gradeQuiz } from "../src/sections/quiz.ts";
import {
  buildPageInfoText,
  buildTableBody,
  buildTableConfigs,
  buildTableExport,
  buildTableHead,
  computeTablePage,
} from "../src/sections/dataTables.ts";
import type { CsvColumn } from "../src/core/utils.ts";
import { buildInsightCards, computeInsights } from "../src/sections/insights.ts";
import { computeStaticContent } from "../src/sections/staticContent.ts";
import type { TableState } from "../src/core/store.ts";
import fixtureJson from "./fixtures/legacy-sections.fixture.json";
import contentTextFixes from "../scripts/content-text-fixes.json";
import { escapeHtml } from "../src/core/utils.ts";

// fixture 內容是異質的互動情境快照(每個 key 結構不同),用 unknown 取代 any 較嚴謹,
// 但逐一定型的效益低於維護成本——測試檔本身不對外輸出,允許在此邊界放寬。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fixture = fixtureJson as any;

const scenarioRows = getScenarioRows(flightScenarios, demoZones);

/**
 * 規則 4 的例外之二:legacy 的資料來源**標籤**本身是錯的。
 *
 * legacy 把 https://www.caa.gov.tw/Article.aspx?a=2425&lang=1 標成
 * 「一般民眾遙控無人機常見問題」,但 2026-09-09 抓該頁 <title> 是
 * 「第99條之10 註冊與操作證篇 - 交通部民用航空局」;真正的「一般民眾常見問題」是 a=3005。
 * 網址是對的,錯的是標籤——使用者點進去會找不到他被告知的東西。
 *
 * 修正做在抽取腳本的邊界(scripts/extract-legacy-content.mjs 的 SOURCE_NAME_FIXES,
 * ROADMAP 規則 1),所以保真比對把這個**刻意**的差異正規化掉,其餘仍逐位元相同。
 */
const LEGACY_SOURCE_NAME = "交通部民用航空局：一般民眾遙控無人機常見問題";
const FIXED_SOURCE_NAME = "交通部民用航空局：遙控無人機註冊與操作證篇";
/**
 * 規則 4 的例外之四(計畫 23 Task 4):≤820 的地圖署名只留底圖一行,「行政區界 © 內政部國土測繪中心
 * (政府資料開放授權第1版)」從地圖控制項拿掉;頁尾來源清單只印名稱不印 note,授權字樣補進
 * 內政部那一筆的**名稱**——搬位置,不是刪字。同樣做在抽取腳本的 SOURCE_NAME_FIXES。
 */
const LEGACY_DISTRICT_SOURCE_NAME = "內政部國土測繪中心：鄉鎮市區界線(TWD97經緯度)";
const FIXED_DISTRICT_SOURCE_NAME = "內政部國土測繪中心：鄉鎮市區界線(TWD97經緯度,政府資料開放授權第1版)";
const SOURCE_NAME_FIXES: ReadonlyArray<readonly [legacy: string, fixed: string]> = [
  [LEGACY_SOURCE_NAME, FIXED_SOURCE_NAME],
  [LEGACY_DISTRICT_SOURCE_NAME, FIXED_DISTRICT_SOURCE_NAME],
];
const withFixedSourceName = (legacyHtml: string): string =>
  SOURCE_NAME_FIXES.reduce((html, [legacy, fixed]) => html.split(legacy).join(fixed), legacyHtml);

/**
 * 規則 4 的例外之三(計畫 22 Task 5):legacy 的教學文案說高度超過 120 公尺「會被判定為高風險」,
 * 計分實際是 30 分「中」——**預期值本身錯了**。修正做在抽取腳本的邊界
 * (scripts/content-text-fixes.json,extract-legacy-content.mjs 讀它),這裡讀同一份把 fixture 的
 * 這幾處正規化,其餘仍逐位元相同。兩處都在 fixture 裡出現過的地方:法規卡片、測驗表單、
 * 答錯時的測驗結果(會重印題目)。tests/teachingCopy.test.ts 另外釘住改前與改後的文字。
 */
const withFixedTeachingCopy = (legacyHtml: string): string =>
  contentTextFixes.fixes.reduce(
    (html, fix) => html.split(escapeHtml(fix.before)).join(escapeHtml(fix.after)),
    legacyHtml,
  );

const withoutRuleReferences = (html: string): string =>
  html.replaceAll(/<p class="muted rule-reference">.*?<\/p>/g, "");

const withoutRuleSourceCells = (html: string): string =>
  html.replaceAll(/<td role="cell" data-label="來源(?:狀態)?">.*?<\/td>/g, "");

/** W03:欄名改清楚表達「尚需另查」；資料值與布林邏輯維持 legacy。 */
const withTeachingZoneLabel = (legacyHtml: string): string =>
  legacyHtml.replaceAll("官方查詢", "需另查官方資料");

/**
 * 規則 4 的例外之四(計畫 24 Task 1):≤820 時 /tables 的表格改成卡片,需要兩樣 legacy 沒有的東西——
 * `<td data-label>`(卡片上印欄名,同一份 columns,不另寫一份手機標記)與 `role`(`display: block`
 * 會讓瀏覽器丟掉 table / row / cell 的隱含語意,明寫才保得住)。桌機的版面與文字**一字未改**,
 * 所以這裡把 fixture 的預期加上同樣的屬性,其餘仍逐位元相同。
 */
function withRowCellMarkup(legacyHtml: string, columns: CsvColumn[]): string {
  const labels = columns.map((column) => (typeof column === "string" ? column : (column.label ?? column.key)));
  return legacyHtml
    .split("</tr>")
    .map((rowHtml) => {
      if (!rowHtml.includes("<td")) return rowHtml;
      let index = 0;
      return rowHtml
        .replace("<tr>", '<tr role="row">')
        .replace(/<td(?=[ >])/g, () => {
          const label = labels[index];
          index += 1;
          // 「沒有符合條件的資料。」那一列是 <td colspan>,legacy 也只有一格,不帶 data-label
          return label === undefined ? '<td role="cell"' : `<td role="cell" data-label="${label}"`;
        });
    })
    .join("</tr>");
}

interface ChecklistRenderedItem {
  id: string;
  category: string;
  item: string;
  riskIfMissing: string;
  required: boolean;
  checked: boolean;
}

/**
 * 比較使用者實際讀到與操作到的清單語意，而非 Task 3 新增的 wrapper/class。
 * legacy fixture 是獨立保存的完整期望值，可保護 34 項文字、分類、必要狀態、順序與勾選狀態。
 */
function checklistRenderedItems(html: string): ChecklistRenderedItem[] {
  const root = document.createElement("div");
  root.innerHTML = html;
  return [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-check-id]')].map((input) => {
    const label = input.closest("label");
    const group = input.closest(".checklist-group");
    const content = label?.querySelector<HTMLElement>(":scope > span");
    const itemOnly = content?.cloneNode(true) as HTMLElement | undefined;
    itemOnly?.querySelector(".badge")?.remove();
    itemOnly?.querySelector("small")?.remove();
    return {
      id: input.dataset.checkId ?? "",
      category: group?.querySelector("h3")?.childNodes[0]?.textContent?.trim() ?? "",
      item: itemOnly?.textContent?.trim() ?? "",
      riskIfMissing: content?.querySelector("small")?.textContent?.trim() ?? "",
      required: Boolean(content?.querySelector(".badge.medium")),
      checked: input.checked,
    };
  });
}

/**
 * KPI 六張卡中,第 2 張(官方禁限區)的標籤與數值已改為 manifest 驅動,
 * 不可能再與 legacy fixture 逐字相同;其餘 5 張仍是保真移植,必須完全一致。
 */
function expectKpiMatchesLegacyExceptOfficialCard(
  cards: Parameters<typeof buildKpiCards>[0],
  legacyHtml: string,
  /** 額外豁免的卡片索引,由呼叫端自己斷言(計畫 21 的「尚未評估」用到)。 */
  exempt: readonly number[] = [],
): void {
  const rendered = buildKpiCards(cards).split("</article>").filter(Boolean);
  const legacy = legacyHtml.split("</article>").filter(Boolean);
  expect(rendered).toHaveLength(legacy.length);
  rendered.forEach((card, index) => {
    if (index === 1) {
      expect(card).toContain("2026.07 官方禁限區");
      expect(card).toContain("517");
      expect(card).not.toContain("515");
    } else if (exempt.includes(index)) {
      // 呼叫端負責斷言
    } else {
      expect(card).toBe(legacy[index]);
    }
  });
}

/** 洞察第 1 則由 manifest 驅動;第 5 則依 W10 只計起飛前必要項目。 */
function expectInsightsMatchLegacyExceptFirst(insights: string[], legacyHtml: string): void {
  const rendered = buildInsightCards(insights).split("</article>").filter(Boolean);
  const legacy = legacyHtml.split("</article>").filter(Boolean);
  expect(rendered).toHaveLength(legacy.length);
  rendered.forEach((card, index) => {
    if (index === 0) {
      expect(card).toContain("517");
      expect(card).not.toContain("515");
    } else if (index !== 4) {
      expect(card).toBe(legacy[index]);
    }
  });
}

describe("static content(sourceCount/checklistCount/zoneCount/sourceList)", () => {
  // 官方處數與來源清單已改為由 zones-manifest.json 於執行期注入(見 data/manifest.ts),
  // 不再與 legacy fixture 逐字相同——legacy 的值是寫死的 515,而官方早已改為 517。
  // checklist 筆數與 sourceList 的 HTML 結構仍維持 legacy 契約。
  it("依注入值計算,不再讀 content.ts 的寫死處數", () => {
    const result = computeStaticContent(metadata.sources, checklistItems, 517);
    expect(result.sourceCount).toBe(metadata.sources.length);
    expect(String(result.checklistCount)).toBe(fixture.initial.checklistCount);
    expect(result.zoneCount).toBe(517);
  });

  it("計畫 21:a=2425 的標籤改成「註冊與操作證篇」(legacy 標成常見問題,那是 a=3005)", () => {
    expect(fixture.initial.sourceList, "legacy 當時確實是這樣標的").toContain(LEGACY_SOURCE_NAME);

    const registration = metadata.sources.find((source) => source.url.includes("a=2425"));
    expect(registration?.name).toBe(FIXED_SOURCE_NAME);
    // 「一般民眾常見問題」現在指得到真正的那一頁
    expect(metadata.sources.some((source) => source.url.includes("a=3005"))).toBe(true);

    // 法規卡片用字串指回來源,不能留下指不到的舊名
    const names = new Set(metadata.sources.map((source) => source.name));
    droneRules.forEach((rule) => {
      expect(rule.sourceName, rule.title).not.toBe(LEGACY_SOURCE_NAME);
      expect(names.has(rule.sourceName), `${rule.title} 的 sourceName 指不到任何來源`).toBe(true);
    });
  });

  it("計畫 23:內政部那一筆的名稱含授權字樣(窄版地圖署名只留底圖一行,授權搬到頁尾;頁尾只印名稱)", () => {
    expect(fixture.initial.sourceList, "legacy 當時的名稱沒有授權字樣").toContain(LEGACY_DISTRICT_SOURCE_NAME);
    expect(fixture.initial.sourceList).not.toContain("政府資料開放授權第1版");

    const district = metadata.sources.find((source) => source.url === "https://data.gov.tw/dataset/7441");
    expect(district?.name).toBe(FIXED_DISTRICT_SOURCE_NAME);
    // 頁尾清單只印 name(staticContent.ts buildSourceListHtml),授權字樣一定要在 name 裡才看得到
    expect(computeStaticContent(metadata.sources, checklistItems, 517).sourceListHtml).toContain("政府資料開放授權第1版");
  });

  it("sourceList 的 HTML 結構與 legacy 相同(逐筆 li + a)", () => {
    const result = computeStaticContent(metadata.sources, checklistItems, 517);
    expect((result.sourceListHtml.match(/<li><a href=/g) ?? []).length).toBe(metadata.sources.length);
    expect(result.sourceListHtml).toContain("遙控無人機管理資訊系統");
  });
});

describe("kpis(初始 + 風險送出後)", () => {
  it("初始狀態:無 lastRisk", () => {
    const preflight = itemsForPhase(checklistItems, "preflight");
    const cards = computeKpiCards({
      rulesCount: droneRules.length,
      officialZoneCount: 517,
      officialZoneLabel: "2026.07 官方禁限區",
      checklistCount: preflight.length,
      scenarios: scenarioRows,
      lastRisk: null,
    });
    // 官方禁限區那張卡的標籤與數值改由 manifest 驅動(legacy 寫死「2026.06 / 515」),
    // 其餘 5 張仍必須與 legacy 逐字相同。
    // 第 6 張卡(index 5)計畫 21 起與 legacy 不同,理由見下方;其餘 4 張仍逐字相同。
    expectKpiMatchesLegacyExceptOfficialCard(cards, fixture.initial.kpiGrid, [2, 5]);
    expect(cards[2]).toEqual({ label: "起飛前檢查項目數", value: 26 });
    expect(heroOfficialState(null)).toBe(fixture.initial.heroOfficialState);
  });

  /**
   * 規則 4 的例外:「預期值本身被證明是錯的」。
   *
   * legacy 在**還沒算過風險**時把「使用者目前風險分數」印成 0,而真的算出 0 分時也印 0——
   * 同一張卡上「未知」與「最安全」長得一模一樣。2026-09-08 的外部可用性評估(U03,
   * docs/usability-review-2026-09-08/)就是從這裡開始誤判:重量與高度兩欄清空提交,
   * 畫面給出 0 分「低風險」。
   *
   * 這裡改的是**未評估**那一格;風險送出後的 kpiGrid 與 heroRiskScore 仍與 legacy
   * 逐位元相同(見下一條測試),沒有為了讓測試過而放寬任何東西。
   */
  it("計畫 21:尚未評估時不印 0(legacy 印 0,那個預期值本身是錯的)", () => {
    expect(fixture.initial.heroRiskScore, "legacy 當時印的就是 0").toBe("0");
    expect(fixture.initial.kpiGrid).toContain("<span>使用者目前風險分數</span><strong>0</strong>");

    const cards = computeKpiCards({
      rulesCount: droneRules.length,
      officialZoneCount: 517,
      officialZoneLabel: "2026.07 官方禁限區",
      checklistCount: checklistItems.length,
      scenarios: scenarioRows,
      lastRisk: null,
    });
    expect(cards[5]).toEqual({ label: "輸入條件提示分數", value: NOT_EVALUATED });
    expect(heroRiskScore(null)).toBe(NOT_EVALUATED);
  });

  it("風險送出後(case-02 驗收案例)", () => {
    const preflight = itemsForPhase(checklistItems, "preflight");
    const risk = calculateRisk(
      {
        district: "西屯區",
        purpose: "商業攝影",
        droneWeight: 1500,
        altitude: 80,
        isNight: true,
        nearCrowd: true,
        nearBuilding: false,
        nearRoad: false,
        nearAirport: false,
        isOrganizationUse: false,
      },
      demoZones,
    );
    const cards = computeKpiCards({
      rulesCount: droneRules.length,
      officialZoneCount: 517,
      officialZoneLabel: "2026.07 官方禁限區",
      checklistCount: preflight.length,
      scenarios: scenarioRows,
      lastRisk: risk,
    });
    // W02 明確把教學計分改標為「輸入條件提示分數」;只豁免這張並逐項斷言新語意。
    expectKpiMatchesLegacyExceptOfficialCard(cards, fixture.afterRiskSubmit.kpiGrid, [2, 5]);
    expect(cards[2]).toEqual({ label: "起飛前檢查項目數", value: 26 });
    expect(cards[5]).toEqual({ label: "輸入條件提示分數", value: risk.score });
    expect(String(heroRiskScore(risk))).toBe(fixture.afterRiskSubmit.heroRiskScore);
    expect(heroOfficialState(risk)).toBe(fixture.afterRiskSubmit.heroOfficialState);
    const renderedRisk = buildRiskResult(risk);
    expect(renderedRisk).toContain("輸入條件提示分數");
    expect(renderedRisk).toContain("輸入條件提示程度:");
    expect(renderedRisk).not.toContain(`${risk.level.label}風險`);
    expect(renderedRisk).toContain(`<strong>${risk.score}</strong>`);
    expect(renderedRisk).toContain("風險來源");

    const insights = computeInsights({
      zones: demoZones,
      scenarios: scenarioRows,
      checklistItems,
      checkedIds: new Set(),
      droneRules,
      officialData: { monthLabel: "2026 年 7 月", zoneCount: 517 },
      lastRisk: risk,
    });
    expectInsightsMatchLegacyExceptFirst(insights, fixture.afterRiskSubmit.insightList);
    expect(insights[4]).toBe("目前 checklist 還有 17 個起飛前必要項目未完成。");
  });
});

describe("riskChecker(空狀態)", () => {
  it("尚未產生結果", () => {
    expect(buildRiskResult(null)).toBe(fixture.initial.riskResult);
  });
});

describe("ruleCards", () => {
  it("14 條法規卡片除已記錄的內容修正與新增來源狀態外維持 legacy 結構", () => {
    expect(withoutRuleReferences(buildRuleCards(droneRules))).toBe(
      withFixedTeachingCopy(fixture.initial.ruleCards),
    );
  });
});

describe("zoneAnalysis(篩選 + Top10 + 表格)", () => {
  it("初始(無篩選)", () => {
    const zones = filterZones(demoZones, { district: "", zoneType: "", riskLevel: "" });
    expect(buildTopZonesList(topRiskZones(zones))).toBe(fixture.initial.topZones);
    expect(buildZoneTableRows(zones)).toBe(
      withRowCellMarkup(fixture.initial.zoneTableBody, [...ZONE_TABLE_LABELS]),
    );
  });

  it("篩選行政區=沙鹿區", () => {
    const zones = filterZones(demoZones, { district: "沙鹿區", zoneType: "", riskLevel: "" });
    expect(buildTopZonesList(topRiskZones(zones))).toBe(fixture.afterZoneFilterDistrict.topZones);
    expect(buildZoneTableRows(zones)).toBe(
      withRowCellMarkup(fixture.afterZoneFilterDistrict.zoneTableBody, [...ZONE_TABLE_LABELS]),
    );
  });

  it("篩選風險等級=極高", () => {
    const zones = filterZones(demoZones, { district: "", zoneType: "", riskLevel: "極高" });
    expect(buildTopZonesList(topRiskZones(zones))).toBe(fixture.afterZoneFilterRisk.topZones);
    expect(buildZoneTableRows(zones)).toBe(
      withRowCellMarkup(fixture.afterZoneFilterRisk.zoneTableBody, [...ZONE_TABLE_LABELS]),
    );
  });
});

describe("checklist(分組 + 摘要 + 勾選)", () => {
  it("初始完整保留 34 項文字、分類、必要狀態、順序且全未勾選", () => {
    const html = buildChecklistGroups(checklistItems, new Set());
    expect(checklistRenderedItems(html)).toEqual(checklistRenderedItems(fixture.initial.checklistGroups));
    const summary = computeChecklistSummary(checklistItems, new Set());
    expect(summary.percentText).toBe(fixture.initial.checklistPercentText);
    expect(summary.warningText).toBe(fixture.initial.checklistWarning);
  });

  it("即時勾選 3 項:legacy 只重繪摘要,checklistGroups 本身不重繪(checkbox checked 是即時 DOM property,不反映在 innerHTML)——新版必須保留這個行為,摘要正確更新即可", () => {
    const checkedIds = new Set<string>(fixture.afterChecklistCheck.checkedIds);
    const summary = computeChecklistSummary(checklistItems, checkedIds);
    expect(summary.percentText).toBe(fixture.afterChecklistCheck.checklistPercentText);
    expect(summary.warningText).toBe(fixture.afterChecklistCheck.checklistWarning);
  });

  it("頁面載入時從 localStorage 還原勾選狀態:buildChecklistGroups 的 checked 屬性正確", () => {
    const checkedIds = new Set<string>(fixture.checklistRestoredFromStorage.checkedIds);
    const html = buildChecklistGroups(checklistItems, checkedIds);
    expect(checklistRenderedItems(html)).toEqual(
      checklistRenderedItems(fixture.checklistRestoredFromStorage.checklistGroups),
    );
    const summary = computeChecklistSummary(checklistItems, checkedIds);
    expect(summary.percentText).toBe(fixture.checklistRestoredFromStorage.checklistPercentText);
    expect(summary.warningText).toBe(fixture.checklistRestoredFromStorage.checklistWarning);
  });

  it("CSV 保留全部項目並標明飛行階段與 W05 時間欄", () => {
    const rows = buildChecklistExportRows(checklistItems, new Set());
    const columnLabels = CHECKLIST_EXPORT_COLUMNS.map((column) =>
      typeof column === "string" ? column : (column.label ?? column.key),
    );
    expect(rows).toHaveLength(34);
    expect(columnLabels).toContain("飛行階段");
    expect(columnLabels).toEqual(expect.arrayContaining(["開始時間", "更新時間"]));
    expect(rows.filter((row) => row.phase === "起飛前")).toHaveLength(26);
    expect(rows.filter((row) => row.phase === "飛行中")).toHaveLength(4);
    expect(rows.filter((row) => row.phase === "飛行後")).toHaveLength(4);
  });
});

describe("scenarios(25 筆情境,3 種排序)", () => {
  it("預設 score-desc", () => {
    expect(buildScenarioCards(sortScenarioRows(scenarioRows, "score-desc"))).toBe(
      fixture.initial.scenarioCards,
    );
  });
  it("score-asc", () => {
    expect(buildScenarioCards(sortScenarioRows(scenarioRows, "score-asc"))).toBe(
      fixture.afterScenarioSortScoreAsc.scenarioCards,
    );
  });
  it("district-asc", () => {
    expect(buildScenarioCards(sortScenarioRows(scenarioRows, "district-asc"))).toBe(
      fixture.afterScenarioSortDistrictAsc.scenarioCards,
    );
  });
});

describe("quiz(表單 + 評分)", () => {
  it("省略 orders 時表單初始輸出與 legacy 一致", () => {
    expect(buildQuizForm(quizQuestions)).toBe(withFixedTeachingCopy(fixture.initial.quizForm));
  });

  it("全對", () => {
    const answers: Record<string, number> = {};
    quizQuestions.forEach((q) => (answers[q.id] = q.answerIndex));
    const result = gradeQuiz(quizQuestions, answers);
    expect(buildQuizResult(result)).toBe(fixture.afterQuizAllCorrect.quizResult);
  });

  it("部分錯(對照 fixture 紀錄的錯誤答案組合)", () => {
    const result = gradeQuiz(quizQuestions, fixture.afterQuizPartialWrong.wrongAnswers);
    expect(buildQuizResult(result)).toBe(withFixedTeachingCopy(fixture.afterQuizPartialWrong.quizResult));
  });
});

describe("dataTables(rules/zones/scenarios 三頁籤,搜尋/排序/分頁)", () => {
  const configs = buildTableConfigs(droneRules, demoZones, scenarioRows);

  it("rules 頁籤預設狀態", () => {
    const tableState: TableState = { search: "", sortKey: "category", sortDir: "asc", page: 1 };
    const page = computeTablePage(configs.rules, tableState);
    const expectedHead = fixture.initial.dataTableHead.replace(
      "</tr>",
      '<th><button type="button" data-sort-key="sourceStatus">來源狀態</button></th></tr>',
    );
    expect(buildTableHead(configs.rules.columns, tableState)).toBe(expectedHead);
    // W07 的逐項文字修正由同一份修正表正規化，資料表結構維持 legacy。
    expect(withoutRuleSourceCells(buildTableBody(page.rows, configs.rules.columns))).toBe(
      withoutRuleSourceCells(
        withRowCellMarkup(
          withFixedTeachingCopy(withFixedSourceName(fixture.initial.dataTableBody)),
          configs.rules.columns,
        ),
      ),
    );
    expect(buildPageInfoText(page)).toBe(fixture.initial.pageInfo);
  });

  it("rules 表格與 CSV 使用 sidecar 的已核對或待核對來源狀態", () => {
    const byId = new Map(configs.rules.rows.map((row) => [row.id, row]));
    expect(byId.get("rule-registration-250")?.sourceName).toBe("交通部民用航空局：遙控無人機註冊業務");
    expect(byId.get("rule-privacy")?.sourceName).toContain("AC 107-008");
    expect(byId.get("rule-weather")?.sourceName).toContain("AC 107-008");
    expect(byId.get("rule-emergency")?.sourceName).toContain("AC 107-008");
    expect(byId.get("rule-record")?.sourceName).toContain("遙控無人機管理規則");
    expect(byId.get("rule-privacy")?.sourceStatus).toBe("已核對：官方安全指引");
    expect(byId.get("rule-record")?.sourceStatus).toBe("已核對：法規依據");

    const exported = buildTableExport("rules", configs.rules, {
      search: "",
      sortKey: "category",
      sortDir: "asc",
    });
    expect(exported.rows.filter((row) => row.sourceName === "來源細節待核對")).toHaveLength(0);
    expect(buildTableBody(configs.rules.rows, configs.rules.columns)).toContain("AC 107-008");
  });

  it("zones 頁籤預設狀態(sortKey=riskLevel desc)", () => {
    const tableState: TableState = { search: "", sortKey: "riskLevel", sortDir: "desc", page: 1 };
    const page = computeTablePage(configs.zones, tableState);
    expect(buildTableHead(configs.zones.columns, tableState)).toBe(
      withTeachingZoneLabel(fixture.afterTableTabZones.dataTableHead),
    );
    expect(buildTableBody(page.rows, configs.zones.columns)).toBe(
      withRowCellMarkup(fixture.afterTableTabZones.dataTableBody, configs.zones.columns),
    );
    expect(buildPageInfoText(page)).toBe(fixture.afterTableTabZones.pageInfo);
  });

  it("zones 搜尋「機場」", () => {
    const tableState: TableState = { search: "機場", sortKey: "riskLevel", sortDir: "desc", page: 1 };
    const page = computeTablePage(configs.zones, tableState);
    expect(buildTableBody(page.rows, configs.zones.columns)).toBe(
      withRowCellMarkup(fixture.afterTableSearch.dataTableBody, configs.zones.columns),
    );
    expect(buildPageInfoText(page)).toBe(fixture.afterTableSearch.pageInfo);
  });

  it("zones 依名稱排序(切換 sortKey → 預設 asc)", () => {
    const tableState: TableState = { search: "", sortKey: "name", sortDir: "asc", page: 1 };
    const page = computeTablePage(configs.zones, tableState);
    expect(buildTableHead(configs.zones.columns, tableState)).toBe(
      withTeachingZoneLabel(fixture.afterTableSortByName.dataTableHead),
    );
    expect(buildTableBody(page.rows, configs.zones.columns)).toBe(
      withRowCellMarkup(fixture.afterTableSortByName.dataTableBody, configs.zones.columns),
    );
  });

  it("scenarios 頁籤預設狀態(sortKey=computedScore desc)", () => {
    const tableState: TableState = { search: "", sortKey: "computedScore", sortDir: "desc", page: 1 };
    const page = computeTablePage(configs.scenarios, tableState);
    expect(buildTableHead(configs.scenarios.columns, tableState)).toBe(
      fixture.afterTableTabScenarios.dataTableHead,
    );
    expect(buildTableBody(page.rows, configs.scenarios.columns)).toBe(
      withRowCellMarkup(fixture.afterTableTabScenarios.dataTableBody, configs.scenarios.columns),
    );
    expect(buildPageInfoText(page)).toBe(fixture.afterTableTabScenarios.pageInfo);
  });

  it("scenarios 下一頁", () => {
    const tableState: TableState = { search: "", sortKey: "computedScore", sortDir: "desc", page: 2 };
    const page = computeTablePage(configs.scenarios, tableState);
    expect(buildTableBody(page.rows, configs.scenarios.columns)).toBe(
      withRowCellMarkup(fixture.afterTableNextPage.dataTableBody, configs.scenarios.columns),
    );
    expect(buildPageInfoText(page)).toBe(fixture.afterTableNextPage.pageInfo);
  });
});

describe("insights(初始狀態,8 則洞察)", () => {
  it("必要項目洞察只計算起飛前階段", () => {
    const insights = computeInsights({
      zones: demoZones,
      scenarios: scenarioRows,
      checklistItems,
      checkedIds: new Set(),
      droneRules,
      officialData: { monthLabel: "2026 年 7 月", zoneCount: 517 },
      lastRisk: null,
    });
    expect(insights).toHaveLength(8);
    expectInsightsMatchLegacyExceptFirst(insights, fixture.initial.insightList);
    expect(insights[4]).toBe("目前 checklist 還有 17 個起飛前必要項目未完成。");
  });
});

describe("重量級距圖資料來源", () => {
  it("droneTypes 存在且供 renderWeightChart 使用", () => {
    expect(droneTypes.length).toBeGreaterThan(0);
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("computeZoneDashboardCharts", { timeout: 20_000 }, () => {
  it("三張圖都有資料,zoneType 與 district 依數量遞減", async () => {
    const { computeZoneDashboardCharts } = await import("../src/sections/zoneAnalysis.ts");
    const { demoZones } = await import("../src/data/demoZones.ts");
    const charts = computeZoneDashboardCharts(demoZones);
    expect(charts.zoneType.length).toBeGreaterThan(0);
    expect(charts.district.length).toBeGreaterThan(0);
    for (let i = 1; i < charts.zoneType.length; i += 1) {
      expect(charts.zoneType[i - 1]!.value).toBeGreaterThanOrEqual(charts.zoneType[i]!.value);
    }
  });

  it("officialCheck 只有兩項,而且加起來等於總數", async () => {
    const { computeZoneDashboardCharts } = await import("../src/sections/zoneAnalysis.ts");
    const { demoZones } = await import("../src/data/demoZones.ts");
    const charts = computeZoneDashboardCharts(demoZones);
    expect(charts.officialCheck).toHaveLength(2);
    expect(charts.officialCheck[0]!.value + charts.officialCheck[1]!.value).toBe(demoZones.length);
  });
});
