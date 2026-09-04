import { describe, expect, it } from "vitest";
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
} from "../src/map/panel.ts";
import type { DemoZone } from "../src/types.ts";
import type { OfficialZoneCollection, RiskPointFeature } from "../src/data/schema.ts";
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
    const html = buildOfficialZonePanel(zoneProperties, "https://example.com/announce", "https://drone.caa.gov.tw/");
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
    );
    expect(withAltitude).toContain("限高 300 呎");
    expect(withAltitude).toContain("badge high");

    const withoutAltitude = buildOfficialZonePanel(zoneProperties, "https://example.com", "https://drone.caa.gov.tw/");
    expect(withoutAltitude).not.toContain("限高");
  });

  it("聯合場域(seqs 多筆)標示涵蓋多項次", () => {
    const html = buildOfficialZonePanel(
      { ...zoneProperties, seqs: [6, 7, 8, 9] },
      "https://example.com",
      "https://drone.caa.gov.tw/",
    );
    expect(html).toContain("公告項次 6、7、8、9");
  });

  it("degenerate 場域顯示座標修復提示", () => {
    const html = buildOfficialZonePanel({ ...zoneProperties, degenerate: true }, "https://example.com", "https://drone.caa.gov.tw/");
    expect(html).toContain("自動修復處理");
  });

  it("HTML escape 防 XSS", () => {
    const html = buildOfficialZonePanel(
      { ...zoneProperties, name: "<script>x</script>" },
      "https://example.com",
      "https://drone.caa.gov.tw/",
    );
    expect(html).not.toContain("<script>x</script>");
  });
});

describe("buildDataStatusHtml", () => {
  const metadata: OfficialZoneCollection["metadata"] = {
    schemaVersion: "1",
    jurisdiction: "臺中市",
    announcementVersion: "115年度第1次修正",
    announcedAt: "2026-06-15",
    effectiveAt: "2026-06-24",
    sourceUrl: "https://example.com",
    generatedAt: "2026-07-02T19:45:44.611138+00:00",
    zoneCount: 515,
    featureCount: 512,
    groupedSeqs: [[6, 7, 8, 9]],
    sample: false,
    coverageNote: "測試涵蓋範圍聲明",
  };

  it("正式資料顯示「正式官方資料」與筆數,不誤植 sample 字樣", () => {
    const html = buildDataStatusHtml(metadata);
    expect(html).toContain("正式官方資料");
    expect(html).not.toContain("樣本資料(非正式)");
    expect(html).toContain("515");
    expect(html).toContain("512");
    expect(html).toContain("115年度第1次修正");
    expect(html).toContain("2026-06-15");
    expect(html).toContain("2026-06-24");
    expect(html).toContain("6+7+8+9");
  });

  it("sample:true 時誠實標示為樣本資料", () => {
    const html = buildDataStatusHtml({ ...metadata, sample: true });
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
});

// ---- A8 GPS 查詢面板:文案不得出現「可以飛」「合法」等准駁用語(ACCEPTANCE.md A8) ----

const FORBIDDEN_VERDICT_WORDS = ["可以飛", "合法"];

describe("buildGpsPromptHtml", () => {
  it("提示尚未查詢,且說明不涵蓋機場/限航空域", () => {
    const html = buildGpsPromptHtml();
    expect(html).toContain("尚未查詢");
    expect(html).toContain("不含機場周邊、限航空域");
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

describe("buildGpsResultHtml", () => {
  it("無命中場域時顯示未落在範圍內,且不誤植准駁用語", () => {
    const html = buildGpsResultHtml([120.71, 24.17], [], "https://example.com", "https://drone.caa.gov.tw/");
    expect(html).toContain("未落在臺中市政府公告的 515 處禁限飛區範圍內");
    expect(html).toContain("不含機場周邊、限航空域");
    FORBIDDEN_VERDICT_WORDS.forEach((word) => expect(html).not.toContain(word));
  });

  it("命中場域時列出名稱/限制徽章/官方原文,且不誤植准駁用語", () => {
    const html = buildGpsResultHtml(
      [120.528633, 24.313761],
      [zoneProps()],
      "https://example.com",
      "https://drone.caa.gov.tw/",
    );
    expect(html).toContain("落在 1 處臺中市政府公告禁限飛區範圍內");
    expect(html).toContain("高美重要濕地");
    expect(html).toContain("badge danger");
    expect(html).toContain("本區禁止遙控無人機飛航活動。");
    FORBIDDEN_VERDICT_WORDS.forEach((word) => expect(html).not.toContain(word));
  });

  it("命中多筆場域時全部列出", () => {
    const html = buildGpsResultHtml(
      [120.6, 24.1],
      [zoneProps(), zoneProps({ id: "中158", name: "第二場域" })],
      "https://example.com",
      "https://drone.caa.gov.tw/",
    );
    expect(html).toContain("落在 2 處臺中市政府公告禁限飛區範圍內");
    expect(html).toContain("高美重要濕地");
    expect(html).toContain("第二場域");
  });

  it("查詢座標顯示為緯度,經度,小數 5 位", () => {
    const html = buildGpsResultHtml([120.528633, 24.313761], [], "https://example.com", "https://drone.caa.gov.tw/");
    expect(html).toContain("24.31376, 120.52863");
  });

  it("HTML escape 防 XSS", () => {
    const html = buildGpsResultHtml(
      [120.6, 24.1],
      [zoneProps({ name: "<script>x</script>" })],
      "https://example.com",
      "https://drone.caa.gov.tw/",
    );
    expect(html).not.toContain("<script>x</script>");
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
