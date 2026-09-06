import { describe, expect, it } from "vitest";
import {
  buildCaaAirspacePanel,
  buildDataStatusHtml,
  buildDistrictPanel,
  buildGpsErrorHtml,
  buildGpsPromptHtml,
  buildGpsResultHtml,
  buildLayerTogglesHtml,
  buildLegendHtml,
  buildLevelFilterButtonsHtml,
  buildNoSelectionPanel,
  buildOfficialZonePanel,
  buildRiskPointPanel,
  buildSearchConfirmationHtml,
  buildSearchResultsHtml,
  buildViewButtonsHtml,
  buildZoneSelectOptionsHtml,
} from "../src/map/panel.ts";
import type { DemoZone } from "../src/types.ts";
import type { CaaAirspaceFeature, OfficialZoneCollection, RiskPointFeature } from "../src/data/schema.ts";

// 官方處數已改為由 manifest 注入,面板不再自行拼「515 處」這種寫死字串。
const ZONE_COUNT_PHRASE = "臺中市政府公告的 517 處禁限飛區";
import type { SearchResult } from "../src/map/search.ts";

const zone: DemoZone = {
  id: "zone-001",
  name: "清泉崗機場周邊示意帶",
  district: "沙鹿區",
  zoneType: "機場周邊",
  riskLevel: "極高",
  reason: "-",
  suggestedAction: "-",
  needOfficialCheck: true,
};

describe("buildNoSelectionPanel", () => {
  it("包含提示文字與地圖限制聲明", () => {
    const html = buildNoSelectionPanel();
    expect(html).toContain("尚未選取行政區");
    expect(html).toContain("不代表完整禁限區圖層");
  });
});

describe("buildDistrictPanel", () => {
  it("有相關場域時列出清單", () => {
    const html = buildDistrictPanel("沙鹿區", "coast", [zone]);
    expect(html).toContain("<h3>沙鹿區</h3>");
    expect(html).toContain("海線");
    expect(html).toContain("相關 demo 場域(1 筆)");
    expect(html).toContain("清泉崗機場周邊示意帶");
    expect(html).toContain('data-apply-map-district="沙鹿區"');
    expect(html).toContain("badge danger"); // 極高風險 badgeClass
  });

  it("無相關場域時顯示提示而非空清單", () => {
    const html = buildDistrictPanel("和平區", "mountain", []);
    expect(html).toContain("相關 demo 場域(0 筆)");
    expect(html).toContain("本區目前無 demo 場域資料");
    expect(html).not.toContain("<ul");
  });

  it("HTML escape 行政區名稱防 XSS(即使目前資料是內建常數,仍保持一致的輸出安全性)", () => {
    const html = buildDistrictPanel('<script>alert(1)</script>', "urban", []);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

const point: RiskPointFeature["properties"] = {
  id: "map-001",
  title: "清泉崗機場周邊與航線注意帶",
  district: "沙鹿區 / 清水區 / 大雅區 / 神岡區",
  level: "極高",
  category: "機場與飛行場周邊",
  reason: "涉及航機起降安全與機場周邊空域。",
  action: "飛行前務必查詢民航局遙控無人機管理資訊系統。",
};

describe("buildRiskPointPanel", () => {
  it("包含標題/等級/類別/原因/建議與帶入按鈕", () => {
    const html = buildRiskPointPanel(point);
    expect(html).toContain("清泉崗機場周邊與航線注意帶");
    expect(html).toContain("badge danger"); // 極高
    expect(html).toContain("機場與飛行場周邊");
    expect(html).toContain("涉及航機起降安全");
    expect(html).toContain("飛行前務必查詢民航局");
    expect(html).toContain('data-apply-map-point="map-001"');
  });

  it("HTML escape 防 XSS", () => {
    const html = buildRiskPointPanel({ ...point, title: "<script>x</script>" });
    expect(html).not.toContain("<script>x</script>");
  });
});

const zoneProperties: OfficialZoneCollection["features"][number]["properties"] = {
  seqs: [1],
  id: "中1",
  name: "測試場域",
  district: "西屯區",
  districts: ["西屯區"],
  restriction: "prohibited",
  restrictionText: "本區禁止遙控無人機飛航活動。",
  altitudeLimitFt: null,
  coordSource: "inline",
  degenerate: false,
  vertexCount: 12,
};

describe("buildOfficialZonePanel", () => {
  it("含名稱/限制類別徽章/官方原文/兩個外部連結/帶入按鈕", () => {
    const html = buildOfficialZonePanel(zoneProperties, "https://example.com/announce", "https://drone.caa.gov.tw/", ZONE_COUNT_PHRASE);
    expect(html).toContain("<h3>測試場域</h3>");
    expect(html).toContain("badge danger"); // prohibited
    expect(html).toContain("禁止飛航");
    expect(html).toContain("本區禁止遙控無人機飛航活動。");
    expect(html).toContain('href="https://example.com/announce"');
    expect(html).toContain('href="https://drone.caa.gov.tw/"');
    expect(html).toContain('data-apply-map-zone="中1"');
  });

  it("限高場域顯示限高呎數;無限高則不顯示該行", () => {
    const withAltitude = buildOfficialZonePanel(
      { ...zoneProperties, restriction: "altitude", altitudeLimitFt: 300 },
      "https://example.com",
      "https://drone.caa.gov.tw/",
      ZONE_COUNT_PHRASE,
    );
    expect(withAltitude).toContain("限高 300 呎");
    expect(withAltitude).toContain("badge high");

    const withoutAltitude = buildOfficialZonePanel(
      zoneProperties,
      "https://example.com",
      "https://drone.caa.gov.tw/",
      ZONE_COUNT_PHRASE,
    );
    expect(withoutAltitude).not.toContain("限高");
  });

  it("聯合場域(seqs 多筆)標示涵蓋多項次", () => {
    const html = buildOfficialZonePanel(
      { ...zoneProperties, seqs: [6, 7, 8, 9] },
      "https://example.com",
      "https://drone.caa.gov.tw/",
      ZONE_COUNT_PHRASE,
    );
    expect(html).toContain("公告項次 6、7、8、9");
  });

  it("degenerate 場域顯示座標修復提示", () => {
    const html = buildOfficialZonePanel(
      { ...zoneProperties, degenerate: true },
      "https://example.com",
      "https://drone.caa.gov.tw/",
      ZONE_COUNT_PHRASE,
    );
    expect(html).toContain("自動修復處理");
  });

  it("HTML escape 防 XSS", () => {
    const html = buildOfficialZonePanel(
      { ...zoneProperties, name: "<script>x</script>" },
      "https://example.com",
      "https://drone.caa.gov.tw/",
      ZONE_COUNT_PHRASE,
    );
    expect(html).not.toContain("<script>x</script>");
  });
});

describe("buildDataStatusHtml", () => {
  const metadata: OfficialZoneCollection["metadata"] = {
    schemaVersion: "2",
    jurisdiction: "臺中市",
    announcementVersion: "115年度第2次修正",
    announcedAt: "2026-07-23",
    effectiveAt: "2026-07-24",
    sourceUrl: "https://example.com",
    generatedAt: "2026-09-04T17:08:57.412820+00:00",
    zoneCount: 517,
    featureCount: 514,
    groupedSeqs: [[6, 7, 8, 9]],
    sample: false,
    coverageNote: "測試涵蓋範圍聲明",
    changeSummary: { added: 2, modified: 2, removed: 0 },
  };
  const fresh = { overdue: false, message: "" };
  const caa = { layerTitle: "交通部民航局空域範圍", featureCount: 4, fetchedAt: "2026-09-04T17:00:00+00:00" };

  it("正式資料顯示「正式官方資料」與筆數,不誤植 sample 字樣", () => {
    const html = buildDataStatusHtml({ zones: metadata, staleness: fresh, caa });
    expect(html).toContain("正式官方資料");
    expect(html).not.toContain("樣本資料(非正式)");
    expect(html).toContain("517");
    expect(html).toContain("514");
    expect(html).toContain("115年度第2次修正");
    expect(html).toContain("2026-07-23");
    expect(html).toContain("2026-07-24");
    expect(html).toContain("6+7+8+9");
  });

  it("增修公告顯示本期異動摘要", () => {
    const html = buildDataStatusHtml({ zones: metadata, staleness: fresh, caa });
    expect(html).toContain("本期新增 2");
    expect(html).toContain("修正 2");
  });

  it("民航局圖層有載入時標明筆數與取得日期", () => {
    const html = buildDataStatusHtml({ zones: metadata, staleness: fresh, caa });
    expect(html).toContain("交通部民航局空域範圍");
    expect(html).toContain("2026-09-04");
  });

  it("民航局圖層缺席時必須明說,不能讓使用者以為已涵蓋機場空域", () => {
    const html = buildDataStatusHtml({ zones: metadata, staleness: fresh, caa: null });
    expect(html).toContain("民航局空域圖層未載入");
  });

  it("資料逾更新週期時顯示落後提示", () => {
    const html = buildDataStatusHtml({
      zones: metadata,
      staleness: { overdue: true, message: "本資料生效於 2026-07-24,距今已逾官方 6 個月的更新週期" },
      caa,
    });
    expect(html).toContain("已逾官方 6 個月的更新週期");
  });

  it("sample:true 時誠實標示為樣本資料", () => {
    const html = buildDataStatusHtml({ zones: { ...metadata, sample: true }, staleness: fresh, caa });
    expect(html).toContain("樣本資料(非正式)");
  });
});

describe("buildLevelFilterButtonsHtml", () => {
  it("輸出 4 個按鈕:全部/極高/高/中", () => {
    const html = buildLevelFilterButtonsHtml();
    expect((html.match(/data-map-level=/g) ?? []).length).toBe(4);
    expect(html).toContain('data-map-level="all"');
    expect(html).toContain('data-map-level="極高"');
    expect(html).toContain('data-map-level="高"');
    expect(html).toContain('data-map-level="中"');
  });

  it("每顆按鈕都是 toggle:帶 aria-pressed(初始 false)", () => {
    const html = buildLevelFilterButtonsHtml();
    expect((html.match(/aria-pressed="false"/g) ?? []).length).toBe((html.match(/<button/g) ?? []).length);
  });
});

describe("buildViewButtonsHtml", () => {
  it("輸出 5 個視角按鈕,含全臺中/海線/都會/山城/和平", () => {
    const html = buildViewButtonsHtml();
    expect((html.match(/data-map-view=/g) ?? []).length).toBe(5);
    expect(html).toContain('data-map-view="all"');
    expect(html).toContain("全臺中");
    expect(html).toContain("海線");
    expect(html).toContain("都會");
    expect(html).toContain("山城");
    expect(html).toContain("和平");
  });

  it("每顆按鈕都是 toggle:帶 aria-pressed(初始 false)", () => {
    const html = buildViewButtonsHtml();
    expect((html.match(/aria-pressed="false"/g) ?? []).length).toBe((html.match(/<button/g) ?? []).length);
  });
});

describe("buildLegendHtml", () => {
  it("依群組輸出色塊、標籤與筆數;空群組不輸出", () => {
    const html = buildLegendHtml([
      {
        title: "臺中市政府公告",
        items: [
          { swatchClass: "swatch-official-prohibited", label: "禁止飛航", count: 506 },
          { swatchClass: "swatch-official-event", label: "演習/重大事件期間限制", count: 2 },
        ],
      },
      { title: "空群組", items: [] },
    ]);
    expect(html).toContain("臺中市政府公告");
    expect(html).toContain("swatch-official-prohibited");
    expect(html).toContain("演習/重大事件期間限制");
    expect(html).toContain("506");
    expect(html).not.toContain("空群組");
  });

  it("count 為 null 時不輸出數字(教學標記沒有筆數意義)", () => {
    const html = buildLegendHtml([
      { title: "風險標記", items: [{ swatchClass: "swatch-marker-high", label: "高", count: null }] },
    ]);
    expect(html).toContain("swatch-marker-high");
    expect(html).not.toContain("legend-count");
  });
});

describe("buildLayerTogglesHtml", () => {
  it("每個圖層一個 checkbox,checked/disabled 如實反映", () => {
    const html = buildLayerTogglesHtml([
      { key: "official", label: "市府公告禁限區", checked: true },
      { key: "caa", label: "民航局空域", checked: false, disabled: true, hint: "未載入" },
    ]);
    expect((html.match(/data-map-layer=/g) ?? []).length).toBe(2);
    expect(html).toContain('data-map-layer="official" checked');
    expect(html).toContain("disabled");
    expect(html).toContain("未載入");
  });
});

// ---- A8 GPS 查詢面板:文案不得出現「可以飛」「合法」等准駁用語(ACCEPTANCE.md A8) ----

const FORBIDDEN_VERDICT_WORDS = ["可以飛", "合法"];

// 結果卡片結尾有一句「本工具不會輸出『可以飛』或『合法』等結論」——那是聲明,不是結論。
// 檢查准駁用語時把這句拿掉再驗,避免免責聲明本身把測試弄成永遠失敗。
function withoutDisclaimer(html: string): string {
  return html.replace(/本工具不會輸出「可以飛」或「合法」等結論[^<]*/g, "");
}
const ZONE_PHRASE = "臺中市政府公告的 517 處禁限飛區";

describe("buildGpsPromptHtml", () => {
  it("提示尚未查詢,且說明比對範圍涵蓋兩個來源", () => {
    const html = buildGpsPromptHtml(ZONE_PHRASE, true);
    expect(html).toContain("尚未查詢");
    expect(html).toContain("517");
    expect(html).toContain("機場周邊與限航空域");
  });

  it("民航局圖層未載入時,提示要說出來", () => {
    const html = buildGpsPromptHtml(ZONE_PHRASE, false);
    expect(html).toContain("民航局空域圖層未載入");
  });
});

describe("buildGpsErrorHtml", () => {
  it("原樣顯示錯誤訊息並 escape", () => {
    const html = buildGpsErrorHtml("您拒絕了定位權限,請改用點擊地圖查詢。");
    expect(html).toContain("您拒絕了定位權限");
    const xss = buildGpsErrorHtml("<script>x</script>");
    expect(xss).not.toContain("<script>x</script>");
  });
});

const zoneProps = (overrides: Partial<OfficialZoneCollection["features"][number]["properties"]> = {}) => ({
  seqs: [157],
  id: "中157",
  name: "高美重要濕地",
  district: "清水區",
  districts: ["大安區", "清水區"],
  restriction: "prohibited" as const,
  restrictionText: "本區禁止遙控無人機飛航活動。",
  altitudeLimitFt: null,
  coordSource: "inline" as const,
  degenerate: false,
  vertexCount: 75,
  ...overrides,
});

const caaProps = (overrides: Partial<CaaAirspaceFeature["properties"]> = {}): CaaAirspaceFeature["properties"] => ({
  name: "臺中清泉崗機場禁止施放範圍",
  category: "機場四周禁止施放範圍",
  color: "紅區",
  severity: "prohibited",
  authority: "交通部民用航空局",
  coordAuthority: "交通部民用航空局臺中航空站",
  contact: "",
  description: "臺中清泉崗機場禁止施放範圍",
  penalty: "罰款30萬-150萬\n危害飛航安全\n沒入遙控無人機",
  district: "清水區",
  districts: ["清水區", "大雅區"],
  vertexCount: 25,
  ...overrides,
});

const gpsInputs = (overrides: Partial<Parameters<typeof buildGpsResultHtml>[0]> = {}) => ({
  point: [120.71, 24.17] as [number, number],
  zoneMatches: [],
  caaMatches: [],
  hasCaaLayer: true,
  zoneSourceUrl: "https://example.com",
  officialMapUrl: "https://drone.caa.gov.tw/",
  zoneCountPhrase: ZONE_PHRASE,
  ...overrides,
});

describe("buildGpsResultHtml", () => {
  it("兩段都無命中時分別說明,且不誤植准駁用語", () => {
    const html = buildGpsResultHtml(gpsInputs());
    expect(html).toContain("臺中市政府公告範圍");
    expect(html).toContain("交通部民航局空域");
    expect(html).toContain("未落在");
    FORBIDDEN_VERDICT_WORDS.forEach((word) => expect(withoutDisclaimer(html)).not.toContain(word));
  });

  it("命中市府場域時列出名稱/限制徽章/官方原文", () => {
    const html = buildGpsResultHtml(gpsInputs({ zoneMatches: [zoneProps()] }));
    expect(html).toContain("落在 <strong>1</strong> 處公告範圍內");
    expect(html).toContain("高美重要濕地");
    expect(html).toContain("badge danger");
    expect(html).toContain("本區禁止遙控無人機飛航活動。");
  });

  it("event-restricted 顯示為演習/重大事件期間限制,不得被當成絕對禁飛", () => {
    const html = buildGpsResultHtml(
      gpsInputs({
        zoneMatches: [
          zoneProps({
            id: "中509-1",
            name: "中科超高壓變電所",
            restriction: "event-restricted",
            restrictionText: "經主管機關公告之演習期間或重大事件後,禁止從事遙控無人機活動。",
          }),
        ],
      }),
    );
    expect(html).toContain("演習/重大事件期間限制");
    expect(html).not.toContain("badge danger");
  });

  it("命中民航局空域時列出顏色分級與罰則原文(清泉崗跑道旁的關鍵案例)", () => {
    const html = buildGpsResultHtml(gpsInputs({ caaMatches: [caaProps()] }));
    expect(html).toContain("臺中清泉崗機場禁止施放範圍");
    expect(html).toContain("紅區");
    expect(html).toContain("罰款30萬-150萬");
    FORBIDDEN_VERDICT_WORDS.forEach((word) => expect(withoutDisclaimer(html)).not.toContain(word));
  });

  it("民航局圖層未載入時必須說「未能比對」,不能讓沒命中被讀成安全", () => {
    const html = buildGpsResultHtml(gpsInputs({ hasCaaLayer: false }));
    expect(html).toContain("未能比對");
    expect(html).toContain("另行查詢民航局系統");
  });

  it("命中多筆場域時全部列出", () => {
    const html = buildGpsResultHtml(
      gpsInputs({ zoneMatches: [zoneProps(), zoneProps({ id: "中158", name: "第二場域" })] }),
    );
    expect(html).toContain("落在 <strong>2</strong> 處公告範圍內");
    expect(html).toContain("高美重要濕地");
    expect(html).toContain("第二場域");
  });

  it("查詢座標顯示為緯度,經度,小數 5 位", () => {
    const html = buildGpsResultHtml(gpsInputs({ point: [120.528633, 24.313761] }));
    expect(html).toContain("24.31376, 120.52863");
  });

  it("兩段都會 escape,防 XSS", () => {
    const html = buildGpsResultHtml(
      gpsInputs({
        zoneMatches: [zoneProps({ name: "<script>x</script>" })],
        caaMatches: [caaProps({ name: "<script>y</script>" })],
      }),
    );
    expect(html).not.toContain("<script>x</script>");
    expect(html).not.toContain("<script>y</script>");
  });

  it("永遠列出兩份資料都未涵蓋的項目", () => {
    const html = buildGpsResultHtml(gpsInputs());
    expect(html).toContain("臨時管制區");
    expect(html).toContain("演習期間公告");
  });
});

describe("buildCaaAirspacePanel", () => {
  it("列出分級、類別、主管與會商機關,罰則逐行呈現", () => {
    const html = buildCaaAirspacePanel(caaProps(), "https://drone.caa.gov.tw/");
    expect(html).toContain("紅區");
    expect(html).toContain("機場四周禁止施放範圍");
    expect(html).toContain("交通部民用航空局臺中航空站");
    expect(html).toContain("罰款30萬-150萬");
    expect(html).toContain("危害飛航安全");
    expect(html).toContain("沒入遙控無人機");
  });

  it("明說是抓取當下的快照,不含臨時管制", () => {
    const html = buildCaaAirspacePanel(caaProps(), "https://drone.caa.gov.tw/");
    expect(html).toContain("快照");
    expect(html).toContain("臨時管制");
  });
});

// ---- A10 地點搜尋面板 ----

describe("buildSearchResultsHtml", () => {
  it("空查詢字串時不顯示任何內容(避免頁面一載入就顯示「找不到」)", () => {
    expect(buildSearchResultsHtml("", [])).toBe("");
    expect(buildSearchResultsHtml("   ", [])).toBe("");
  });

  it("查無結果時顯示查無資料訊息,含查詢字串", () => {
    const html = buildSearchResultsHtml("不存在的地方", []);
    expect(html).toContain("找不到「不存在的地方」");
  });

  it("不使用 listbox/option 語意(<li> 夾在中間會破壞父子關係);用原生清單 + 按鈕", () => {
    const results: SearchResult[] = [{ name: "逢甲夜市", source: "landmark", lon: 120.6469, lat: 24.1804 }];
    const html = buildSearchResultsHtml("逢甲", results);
    expect(html).not.toContain('role="listbox"');
    expect(html).not.toContain('role="option"');
    expect(html).toContain('aria-label="搜尋結果"');
  });

  it("有結果時列出每筆結果與來源標籤,附可點擊 index", () => {
    const results: SearchResult[] = [
      { name: "逢甲夜市", source: "landmark", lon: 120.6469, lat: 24.1804 },
      { name: "西屯區", source: "district", lon: 120.65, lat: 24.17, bounds: [[120.6, 24.1], [120.7, 24.2]] },
    ];
    const html = buildSearchResultsHtml("逢甲", results);
    expect(html).toContain("逢甲夜市");
    expect(html).toContain("地標");
    expect(html).toContain("西屯區");
    expect(html).toContain("行政區");
    expect(html).toContain('data-search-result-index="0"');
    expect(html).toContain('data-search-result-index="1"');
  });

  it("HTML escape 查詢字串與結果名稱防 XSS", () => {
    expect(buildSearchResultsHtml("<script>x</script>", [])).not.toContain("<script>x</script>");
    const html = buildSearchResultsHtml("q", [
      { name: "<script>y</script>", source: "nominatim", lon: 0, lat: 0 },
    ]);
    expect(html).not.toContain("<script>y</script>");
  });
});

describe("buildSearchConfirmationHtml", () => {
  it("顯示已定位到的地點名稱與來源標籤", () => {
    const html = buildSearchConfirmationHtml({ name: "東海大學", source: "landmark", lon: 120.6013, lat: 24.1817 });
    expect(html).toContain("已定位到");
    expect(html).toContain("東海大學");
    expect(html).toContain("地標");
  });

  it("HTML escape 防 XSS", () => {
    const html = buildSearchConfirmationHtml({ name: "<script>x</script>", source: "district", lon: 0, lat: 0 });
    expect(html).not.toContain("<script>x</script>");
  });
});

describe("buildZoneSelectOptionsHtml", () => {
  const zones = [
    { properties: { id: "中2", name: "乙場域", district: "北屯區" } },
    { properties: { id: "中1", name: "甲場域", district: "西屯區" } },
    { properties: { id: "中3", name: "丙場域", district: "北屯區" } },
  ] as never;
  const airspace = [{ properties: { name: "臺中清泉崗機場禁止施放範圍", color: "紅區" } }] as never;

  it("依行政區分組(optgroup),組內依 id 數字排序,民航局另成一組並加前綴", () => {
    const html = buildZoneSelectOptionsHtml(zones, airspace);
    expect((html.match(/<optgroup/g) ?? []).length).toBe(3);
    expect(html.indexOf('label="北屯區"')).toBeLessThan(html.indexOf('label="西屯區"'));
    expect(html).toContain('<option value="中2">中2 乙場域</option><option value="中3">中3 丙場域</option>');
    expect(html).toContain('<optgroup label="交通部民航局空域">');
    expect(html).toContain('<option value="caa:臺中清泉崗機場禁止施放範圍">紅區 臺中清泉崗機場禁止施放範圍</option>');
  });

  it("民航局圖層缺席時沒有那一組", () => {
    const html = buildZoneSelectOptionsHtml(zones, []);
    expect(html).not.toContain("交通部民航局空域");
  });

  it("HTML escape", () => {
    const html = buildZoneSelectOptionsHtml(
      [{ properties: { id: "中9", name: "<b>x</b>", district: "西屯區" } }] as never,
      [],
    );
    expect(html).not.toContain("<b>x</b>");
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("buildOtherHitsHtml", { timeout: 20_000 }, () => {
  it("列出主選取以外的法律範圍,每項一顆可切換的按鈕", async () => {
    const { buildOtherHitsHtml } = await import("../src/map/panel.ts");
    const html = buildOtherHitsHtml([
      { kind: "zone", id: "中2", label: "中2 乙場域" },
      { kind: "airspace", id: "臺中清泉崗機場禁止施放範圍", label: "紅區 臺中清泉崗機場禁止施放範圍" },
    ]);
    expect(html).toContain("此點另有 2 項");
    expect(html).toContain('data-map-hit="zone:中2"');
    expect(html).toContain('data-map-hit="airspace:臺中清泉崗機場禁止施放範圍"');
    expect(html).not.toMatch(/可以飛|合法/);
  });

  it("空陣列回空字串", async () => {
    const { buildOtherHitsHtml } = await import("../src/map/panel.ts");
    expect(buildOtherHitsHtml([])).toBe("");
  });
});
