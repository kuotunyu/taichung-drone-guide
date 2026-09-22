// 計畫 21(U02):官方限制與教學分數分開呈現。
//
// 改前:側欄標著「禁止飛航」的場域帶入風險檢查器後,結果只剩教學分數;取消一個 checkbox
// 就變成 0 分「低風險」(2026-09-09 實測 中157 高美重要濕地 25 → 0)。官方公告與教學分數
// 是性質不同的兩種資訊,分數不能蓋掉公告——所以官方限制是**並列**的一段,不進 calculateRisk。
//
// 計畫 22(A01):再分成「此查詢點命中」(點地圖 / GPS,帶全部命中與座標)與
// 「已選場域資訊」(選單,只有那一項,不是實際起降點的比對)。
import { describe, expect, it } from "vitest";
import { calculateRisk } from "../src/core/rules.ts";
import {
  buildConditionLevelText,
  buildInvalidRiskResult,
  buildOfficialContextHtml,
  buildRiskResult,
} from "../src/sections/riskChecker.ts";
import { heroOfficialState } from "../src/sections/kpis.ts";
import { demoZones } from "../src/data/demoZones.ts";
import type { OfficialContext, OfficialContextEntry } from "../src/types.ts";

const GAOMEI_ENTRY: OfficialContextEntry = {
  source: "zone",
  label: "中157 高美重要濕地",
  restriction: "禁止飛航",
  badgeClass: "badge danger",
  sourceUrl: "https://traffic.taichung.gov.tw/example",
  sourceLabel: "臺中市政府公告",
  timing: "always",
};

/** 選單帶入:只有一項,不是實際起降點的比對 */
const GAOMEI: OfficialContext = {
  precision: "selected-zone",
  entries: [GAOMEI_ENTRY],
  capturedAt: "2026-09-09T04:00:00.000Z",
  district: "清水區",
};

/** 在中303 範圍內點地圖:2026-09-10 實測命中 2 項(市府 + 民航局 200 呎黃區) */
const DAJIA_POINT: OfficialContext = {
  precision: "point",
  point: [120.626902, 24.339611],
  entries: [
    {
      source: "zone",
      label: "中303 大甲淨水廠",
      restriction: "禁止飛航",
      badgeClass: "badge danger",
      sourceUrl: "https://traffic.taichung.gov.tw/example",
      sourceLabel: "臺中市政府公告",
      timing: "always",
    },
    {
      source: "airspace",
      label: "臺中清泉崗機場200呎以上禁止施放範圍",
      restriction: "黃區",
      badgeClass: "badge high",
      sourceUrl: "https://drone.caa.gov.tw/",
      sourceLabel: "民航局即時狀態",
      timing: "always",
    },
  ],
  capturedAt: "2026-09-10T06:23:00.000Z",
  district: "大甲區",
};

const QINGQUANGANG_POINT: OfficialContext = {
  precision: "point",
  point: [120.6217, 24.2647],
  entries: [
    {
      source: "airspace",
      label: "臺中清泉崗機場禁止施放範圍",
      restriction: "紅區",
      badgeClass: "badge danger",
      sourceUrl: "https://drone.caa.gov.tw/",
      sourceLabel: "民航局即時狀態",
      timing: "always",
    },
  ],
  capturedAt: "2026-09-21T03:00:00.000Z",
  district: "清水區",
};

/** 分數 0 的有效輸入:U02 的重點就是「0 分也不能遮蔽禁止資訊」。 */
const zeroRisk = calculateRisk({ district: "清水區", droneWeight: 249, altitude: 40 }, []);

describe("buildOfficialContextHtml:已選場域", () => {
  it("沒有 context 就是空字串(既有輸出一個位元都不變)", () => {
    expect(buildOfficialContextHtml(null)).toBe("");
    expect(buildOfficialContextHtml(undefined)).toBe("");
    expect(buildOfficialContextHtml({ ...GAOMEI, entries: [] })).toBe("");
  });

  it("場域名稱、徽章、來源連結與「不是實際起降座標的比對」的說明都在", () => {
    const html = buildOfficialContextHtml(GAOMEI);
    expect(html).toContain("官方限制(已選場域資訊)");
    expect(html).toContain("中157 高美重要濕地");
    expect(html).toContain('<span class="badge danger">禁止飛航</span>');
    expect(html).toContain(GAOMEI_ENTRY.sourceUrl);
    expect(html).toContain("不是實際起降座標的比對");
    expect(html).toContain("不代表官方限制已解除");
  });

  it("計畫 22:給出下一步——去地圖點實際起降點,才能比對所有重疊範圍", () => {
    const html = buildOfficialContextHtml(GAOMEI);
    expect(html).toContain("在地圖上點選實際起降點");
    // 已選場域不得冒充座標比對
    expect(html).not.toContain("此查詢點命中");
    expect(html).not.toContain("查詢座標");
  });

  it("不出現准駁用語——連否定句也不行(MAINTENANCE 規則 2 的守門測試逐字比對)", () => {
    expect(buildOfficialContextHtml(GAOMEI)).not.toMatch(/可以飛|合法|安全通過/);
  });

  it("逸出 HTML,場域名稱不會變成標記", () => {
    const html = buildOfficialContextHtml({
      ...GAOMEI,
      entries: [{ ...GAOMEI_ENTRY, label: '<img src=x onerror="alert(1)">' }],
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("buildOfficialContextHtml:此查詢點命中(計畫 22)", () => {
  it("CAA-only 也是有效的單項官方快照", () => {
    const html = buildOfficialContextHtml(QINGQUANGANG_POINT);
    expect(html).toContain("此查詢點命中 1 項公告");
    expect(html).toContain("臺中清泉崗機場禁止施放範圍");
    expect(html).toContain("查詢座標 24.26470, 120.62170");
  });

  it("標題說出命中幾項,並列出全部——市府與民航局各自的徽章與來源", () => {
    const html = buildOfficialContextHtml(DAJIA_POINT);
    expect(html).toContain("此查詢點命中 2 項公告");
    expect(html).toContain("中303 大甲淨水廠");
    expect(html).toContain("臺中清泉崗機場200呎以上禁止施放範圍");
    expect(html).toContain('<span class="badge high">黃區</span>');
    expect(html).toContain("臺中市政府公告");
    expect(html).toContain("民航局即時狀態");
    expect((html.match(/<li>/g) ?? []).length).toBe(2);
  });

  it("帶查詢座標(緯度在前,與 GPS 結果同一種寫法)與查詢時間", () => {
    const html = buildOfficialContextHtml(DAJIA_POINT);
    expect(html).toContain("查詢座標 24.33961, 120.62690");
    const local = new Date(DAJIA_POINT.capturedAt);
    const clock = `${String(local.getHours()).padStart(2, "0")}:${String(local.getMinutes()).padStart(2, "0")}`;
    expect(html).toContain(`查詢時間 ${clock}`);
  });

  it("不含「已選場域資訊」的說法,也不含准駁用語", () => {
    const html = buildOfficialContextHtml(DAJIA_POINT);
    expect(html).not.toContain("已選場域資訊");
    expect(html).not.toMatch(/可以飛|合法|安全通過/);
  });
});

describe("演習期間與有條件:說「待確認」,不改寫成已解除或永久禁止(02 文件 T03)", () => {
  it("event → 時段狀態待確認", () => {
    const html = buildOfficialContextHtml({
      ...GAOMEI,
      entries: [{ ...GAOMEI_ENTRY, label: "中509-1 中科超高壓變電所", restriction: "演習期間限制", timing: "event" }],
    });
    expect(html).toContain("時段狀態待確認");
    // 只看那段註記本身:共用的提醒句「…不代表官方限制已解除」也含這三個字,但意思相反
    const note = /<span class="official-context__timing">([^<]*)<\/span>/.exec(html)?.[1] ?? "";
    expect(note).toContain("待確認");
    expect(note).not.toMatch(/解除|可以飛|合法/);
  });

  it("conditional → 請確認公告適用條件", () => {
    const html = buildOfficialContextHtml({
      ...GAOMEI,
      entries: [{ ...GAOMEI_ENTRY, label: "中480 谷關公園", restriction: "有條件許可", timing: "conditional" }],
    });
    expect(html).toContain("有條件限制,請確認公告適用條件");
  });

  it("always 不加任何註記", () => {
    expect(buildOfficialContextHtml(GAOMEI)).not.toContain("official-context__timing");
  });
});

describe("buildRiskResult:第二個參數不傳時輸出不變", () => {
  it("不傳 / 傳 null / 傳 undefined 三者逐位元相同", () => {
    const base = buildRiskResult(zeroRisk);
    expect(buildRiskResult(zeroRisk, null)).toBe(base);
    expect(buildRiskResult(zeroRisk, undefined)).toBe(base);
    expect(base).not.toContain("official-context");
  });

  it("空狀態同理", () => {
    expect(buildRiskResult(null, null)).toBe(buildRiskResult(null));
  });
});

describe("buildRiskResult:有 context 時官方限制排在分數之前", () => {
  it("0 分也不能遮蔽禁止資訊(U02 的重現路徑)", () => {
    const html = buildRiskResult(zeroRisk, GAOMEI);
    expect(zeroRisk.score, "這一組輸入本來就是 0 分").toBe(0);
    expect(html).toContain("中157 高美重要濕地");
    expect(html).toContain("禁止飛航");
    expect(html.indexOf("official-context")).toBeLessThan(html.indexOf("score-ring"));
    expect(html).toMatch(/^<section class="official-context"/);
    expect(html).toContain("輸入條件提示分數");
    expect(html).toContain("輸入條件提示程度:少量提醒");
    expect(html).not.toContain("低風險");
    expect(html).toContain('<span class="badge">輸入條件提示程度:少量提醒</span>');
    expect(html).toContain("請先處理上方公告及適用條件");
    expect(html.indexOf("官方限制")).toBeLessThan(html.indexOf("輸入條件提示分數"));
  });

  it("點座標的多項命中同樣排在分數之前", () => {
    const html = buildRiskResult(zeroRisk, DAJIA_POINT);
    expect(html.indexOf("此查詢點命中")).toBeLessThan(html.indexOf("score-ring"));
    expect(html).toContain("中303 大甲淨水廠");
    expect(html).toContain("臺中清泉崗機場200呎以上禁止施放範圍");
  });

  it.each([
    ["event", "演習期間限制", "時段狀態待確認"],
    ["conditional", "有條件許可", "有條件限制,請確認公告適用條件"],
  ] as const)("%s 公告仍是結果的主訊息", (timing, restriction, timingNote) => {
    const context: OfficialContext = {
      ...GAOMEI,
      entries: [{ ...GAOMEI_ENTRY, timing, restriction }],
    };
    const html = buildRiskResult(zeroRisk, context);
    expect(html.indexOf(restriction)).toBeLessThan(html.indexOf("輸入條件提示分數"));
    expect(html).toContain(timingNote);
  });

  it("還沒算分數時也顯示(帶入之後、送出之前)", () => {
    const html = buildRiskResult(null, GAOMEI);
    expect(html).toContain("中157 高美重要濕地");
    expect(html).toContain("尚未產生結果");
  });

  it("輸入無效時照樣顯示:公告是事實,與使用者填了什麼無關", () => {
    const html = buildInvalidRiskResult(GAOMEI);
    expect(html).toContain("中157 高美重要濕地");
    expect(html).toContain("請先修正上面標示的欄位");
    expect(html).not.toMatch(/可以飛|合法/);
    expect(buildInvalidRiskResult(null)).not.toContain("official-context");
  });
});

describe("buildConditionLevelText", () => {
  it.each([
    ["低", "少量提醒"],
    ["中", "部分提醒"],
    ["高", "多項提醒"],
    ["極高", "大量提醒"],
  ])("將 legacy %s 等級改成中性條件提示 %s", (legacyLabel, expected) => {
    expect(buildConditionLevelText(legacyLabel)).toBe(`輸入條件提示程度:${expected}`);
  });
});

describe("buildRiskResult:尚未帶入位置查核", () => {
  it("分數前明示位置仍未查核，並提供返回地圖入口", () => {
    const html = buildRiskResult(zeroRisk);
    expect(html).toContain("尚未帶入位置查核結果");
    expect(html).toContain('<a href="#taichung-map">返回地圖查核實際起降點</a>');
    expect(html.indexOf("尚未帶入位置查核結果")).toBeLessThan(html.indexOf("輸入條件提示分數"));
  });

  it("低分建議不把整次任務說成較低風險", () => {
    const html = buildRiskResult(zeroRisk);
    expect(html).toContain("目前填寫條件未觸發主要加分項，仍需完成位置與現場查核");
    expect(html).not.toContain("風險較低");
    expect(html).not.toContain("低風險");
  });
});

describe("heroOfficialState", () => {
  it("已選場域:說出限制類型,不再停在「待查詢」", () => {
    expect(heroOfficialState(null, GAOMEI)).toBe("已選場域:禁止飛航");
    expect(heroOfficialState(zeroRisk, GAOMEI)).toBe("已選場域:禁止飛航");
  });

  it("點座標:說出命中幾項", () => {
    expect(heroOfficialState(null, DAJIA_POINT)).toBe("查詢點命中 2 項");
  });

  it("沒有 context 時與改前相同", () => {
    expect(heroOfficialState(null)).toBe("待查詢");
    expect(heroOfficialState(null, null)).toBe("待查詢");
  });
});

// ---- 計畫 22(A03):同區 demo 場域收合 ----
describe("同區 demo 場域:有選定地點時收合,並說明不描述選定的場域", () => {
  // 大甲區有兩筆 demo 場域,其中一筆是「大甲鎮瀾宮周邊活動區 極高」——改前它與「中303 大甲淨水廠
  // 禁止飛航」並排,看起來像在描述淨水廠(2026-09-10 評估 E09 / T22)。
  const dajiaRisk = calculateRisk({ district: "大甲區", droneWeight: 249, altitude: 40 }, demoZones);

  it("前提:大甲區真的會列出鎮瀾宮", () => {
    expect(dajiaRisk.matchedZones.map((zone) => zone.name)).toContain("大甲鎮瀾宮周邊活動區");
  });

  it("有 context:鎮瀾宮只出現在收合的「同區教學案例(不描述目前選定的場域)」裡", () => {
    const html = buildRiskResult(dajiaRisk, GAOMEI);
    expect(html).toContain('<details class="demo-zones"><summary>同區教學案例(不描述目前選定的場域)</summary>');
    expect(html).not.toContain("<h3>相關 demo 場域提示</h3>");
    const details = html.slice(html.indexOf('<details class="demo-zones">'));
    expect(details).toContain("大甲鎮瀾宮周邊活動區");
    // 收合區塊以外的地方不出現鎮瀾宮
    expect(html.slice(0, html.indexOf('<details class="demo-zones">'))).not.toContain("鎮瀾宮");
  });

  it("沒有 context:與 legacy 相同的「相關 demo 場域提示」,逐位元不變", () => {
    const html = buildRiskResult(dajiaRisk);
    expect(html).toContain("<h3>相關 demo 場域提示</h3>");
    expect(html).not.toContain("demo-zones");
    expect(buildRiskResult(dajiaRisk, null)).toBe(html);
  });
});
