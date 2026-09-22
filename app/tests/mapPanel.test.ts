import { describe, expect, it } from "vitest";
import {
  buildDataStatusHtml,
  buildDistrictPanel,
  buildGpsErrorHtml,
  buildGpsPromptHtml,
  buildGpsResultHtml,
  buildLayerTogglesHtml,
  buildLegendHtml,
  buildLevelFilterButtonsHtml,
  buildSearchConfirmationHtml,
  buildSearchLocatedTitle,
  SEARCH_NEXT_STEP,
  buildSearchResultsHtml,
  buildViewButtonsHtml,
  buildZoneSelectOptionsHtml,
} from "../src/map/panel.ts";
import type { DemoZone } from "../src/types.ts";
import type { CaaAirspaceFeature, OfficialZoneCollection } from "../src/data/schema.ts";

// 官方處數已改為由 manifest 注入,面板不再自行拼「515 處」這種寫死字串。
// 計畫 18 起連場域面板都不需要處數了(免責搬到側欄 foot),只剩 GPS 提示還用它——
// 那個常數在下面的 GPS 段落自己宣告(ZONE_PHRASE)。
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

describe("buildDistrictPanel", () => {
  it("有相關場域時列出清單", () => {
    const html = buildDistrictPanel("沙鹿區", "coast", [zone]);
    expect(html).toContain(">沙鹿區</h3>"); // 計畫 23:<h3> 帶 class(手機抽屜藏它),文字不變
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

  // 計畫 19:摘要行必須一行。1440 側欄 358px 實測,加上「正式官方資料 」前綴會折成兩行
  // (foot 因此 110px)。前綴在展開的 <details> 裡仍在——smoke / pwaOffline 斷言它存在。
  // 樣本資料時前綴保留:那是「這不是正式資料」的警示,不能藏。
  it("摘要行:正式資料省略「正式官方資料」前綴;樣本資料保留", () => {
    const summaryOf = (html: string) => html.match(/map-sheet__status-line">([^<]*)</)![1];
    const official = buildDataStatusHtml({ zones: metadata, staleness: fresh, caa });
    expect(summaryOf(official)).toBe("115年度第2次修正 · 517 處 · 民航局 2026-09-04");
    expect(official).toContain("<strong>正式官方資料</strong>");
    const sample = buildDataStatusHtml({ zones: { ...metadata, sample: true }, staleness: fresh, caa });
    expect(summaryOf(sample)).toBe("樣本資料(非正式) 115年度第2次修正 · 517 處 · 民航局 2026-09-04");
  });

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

// ---- A8 GPS 查詢面板:文案不得出現「可以飛」「合法」等准駁用語(MAINTENANCE 規則 2) ----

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

describe("buildGpsResultHtml(計畫 18:與點擊共用清單)", () => {
  // 傳的是 Feature 不是 properties(清單項要 bbox 面積當 specificity),但 properties
  // 仍沿用上面那兩個照 schema 寫的工廠——手捏的形狀一旦與 schema 漂移,測試就在驗一個
  // 不存在的東西。方形涵蓋 (120.5, 24.1)-(120.7, 24.3)。
  const square = <T>(properties: T) =>
    ({
      type: "Feature" as const,
      geometry: {
        type: "Polygon" as const,
        coordinates: [
          [
            [120.5, 24.1],
            [120.7, 24.1],
            [120.7, 24.3],
            [120.5, 24.3],
            [120.5, 24.1],
          ],
        ] as [number, number][][],
      },
      properties,
    }) as never;
  const zone = square(zoneProps({ id: "中1", name: "臺中國家歌劇院", seqs: [1] }));
  const airspace = square(caaProps({ penalty: "罰款30萬-150萬" }));
  const base = {
    point: [120.64059, 24.16261] as [number, number],
    hasCaaLayer: true,
    zoneSourceUrl: "https://gov.example/",
    officialMapUrl: "https://caa.example/",
    zoneCountPhrase: ZONE_PHRASE,
  };

  it("命中市府 1 處:座標一行、市府一行說落在 1 處、清單第一個徽章是禁止飛航、兩個連結", () => {
    const html = buildGpsResultHtml({ ...base, zoneMatches: [zone], caaMatches: [] });
    expect(html).toContain("查詢座標:24.16261, 120.64059");
    expect(html).toContain("臺中市政府公告範圍");
    expect(html).toContain("落在 <strong>1</strong> 處公告範圍內");
    expect(html.indexOf('class="badge danger"')).toBeGreaterThan(html.indexOf("臺中市政府公告範圍"));
    expect(html).toContain("臺中國家歌劇院");
    // 場域項自己就帶兩個官方連結,結果底部不再重複列一次
    expect(html).toContain("臺中市政府公告");
    expect(html).toContain("民航局即時狀態");
    expect(html.split("民航局即時狀態")).toHaveLength(2);
    FORBIDDEN_VERDICT_WORDS.forEach((word) => expect(withoutDisclaimer(html)).not.toContain(word));
  });

  it("只命中民航局空域:空域項只帶民航局連結,所以底部補上市府連結(各一次)", () => {
    const html = buildGpsResultHtml({ ...base, zoneMatches: [], caaMatches: [airspace] });
    // 計畫 19 把連結文案縮短之後,「臺中市政府公告」同時是敘述句「臺中市政府公告範圍」
    // 與「臺中市政府公告的 517 處…」的子字串,直接數字串會多算。數錨點本身才準。
    expect(html.split(">民航局即時狀態</a>")).toHaveLength(2);
    expect(html.split(">臺中市政府公告</a>")).toHaveLength(2);
  });

  it("兩邊都沒命中:各自一行「未落在」,處數取自 phrase,沒有清單", () => {
    const html = buildGpsResultHtml({ ...base, zoneMatches: [], caaMatches: [] });
    expect(html).toContain(`查詢座標<strong>未落在</strong>${ZONE_PHRASE}範圍內`);
    expect(html).toContain("交通部民航局空域");
    expect(html).toContain("未落在</strong>本工具收錄的民航局空域範圍內");
    expect(html).not.toContain("hit-list");
    // 沒有清單時,兩個官方連結是使用者唯一的去處,必須都在
    expect(html).toContain("臺中市政府公告");
    expect(html).toContain("民航局即時狀態");
  });

  it("命中民航局紅區:徽章與關鍵事實先呈現禁止限制,罰則留在原文", () => {
    const html = buildGpsResultHtml({ ...base, zoneMatches: [], caaMatches: [airspace] });
    expect(html).toContain('class="badge danger">紅區</span>');
    expect(html).toContain('<span class="hit__fact">禁止飛航</span>');
    expect(html).toContain('<summary>罰則原文</summary>');
    expect(html).toContain("罰款30萬-150萬");
  });

  it("民航局圖層缺席:民航局那行寫「未能比對」,清單頂端有 notice", () => {
    const html = buildGpsResultHtml({ ...base, hasCaaLayer: false, zoneMatches: [zone], caaMatches: [] });
    expect(html).toContain("交通部民航局空域</strong>:未能比對");
    expect(html).toContain("民航局空域圖層未載入");
  });

  it("XSS:場域與空域名稱都轉義", () => {
    const html = buildGpsResultHtml({
      ...base,
      zoneMatches: [square(zoneProps({ name: "<script>x</script>" }))],
      caaMatches: [square(caaProps({ name: "<script>y</script>" }))],
    });
    expect(html).not.toContain("<script>x</script>");
    expect(html).not.toContain("<script>y</script>");
  });

  it("免責聲明不在結果裡(它在側欄 foot 只出現一次)", () => {
    const html = buildGpsResultHtml({ ...base, zoneMatches: [], caaMatches: [] });
    expect(html).not.toContain("不輸出「可以飛」");
  });
});

describe("buildSearchResultsHtml", () => {
  it("空查詢字串時不顯示任何內容(避免頁面一載入就顯示「找不到」)", () => {
    expect(buildSearchResultsHtml("", [])).toBe("");
    expect(buildSearchResultsHtml("   ", [])).toBe("");
  });

  it("查無結果時說明臺中市內無命中並提供下一步", () => {
    const html = buildSearchResultsHtml("不存在的地方", []);
    expect(html).toContain("找不到臺中市內的相符地點");
    expect(html).toContain("官方場域清單");
    expect(html).toContain("直接點地圖");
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

  it("候選以獨立元素呈現主名稱與來源,並轉義兩者", () => {
    const html = buildSearchResultsHtml("q", [
      { name: "<strong>逢甲</strong>", source: "landmark", lon: 120.6, lat: 24.1 },
    ]);
    expect(html).toContain('<span class="search-result__name">&lt;strong&gt;逢甲&lt;/strong&gt;</span>');
    expect(html).toContain('<span class="search-result__source">地標位置</span>');
    expect(html).not.toContain("<strong>逢甲</strong>");
  });

  it("外部長地址以第一個逗號拆成主名稱與地址,仍保留完整文字與來源", () => {
    const name = "秋紅谷景觀生態公園, 西屯區, 臺中市";
    const html = buildSearchResultsHtml("秋紅谷", [
      { name, source: "nominatim", lon: 120.6405, lat: 24.1651 },
    ]);
    expect(html).toContain('<span class="search-result__name">秋紅谷景觀生態公園</span>');
    expect(html).toContain('<span class="search-result__meta"><span class="search-result__source">外部地點 · OpenStreetMap</span><span class="search-result__address">西屯區, 臺中市</span></span>');
    expect(html).toContain(`aria-label="${name} · 外部地點 · OpenStreetMap"`);
  });

  it("官方場域結果顯示市府來源標籤", () => {
    const html = buildSearchResultsHtml("中303", [
      {
        name: "中303 大甲淨水廠",
        source: "official-zone",
        zoneId: "中303",
        lon: 120.627,
        lat: 24.3396,
      },
    ]);
    expect(html).toContain("官方公告");
    expect(html).toContain("中303 大甲淨水廠");
    expect(html).toContain('aria-label="中303 大甲淨水廠 · 官方公告"');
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
  // 計畫 25 Task 2(02 文件 W05):搜尋只移動地圖。文案要說清楚「已移到哪裡」與「下一步做什麼」,
  // 不能讓使用者以為定位成功就是查到結果(review M17)。
  it("顯示已移到的地點名稱、來源標籤與下一步", () => {
    const html = buildSearchConfirmationHtml({ name: "東海大學", source: "landmark", lon: 120.6013, lat: 24.1817 });
    expect(html).toContain("已移到");
    expect(html).toContain("東海大學");
    expect(html).toContain("地標");
    expect(html).toContain(SEARCH_NEXT_STEP);
    expect(html).not.toMatch(/可以飛|合法|安全通過/);
  });

  it("抽屜 head 的查詢前狀態標題帶地點名稱", () => {
    expect(buildSearchLocatedTitle("高美濕地")).toBe("已移到 高美濕地");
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

  it("計畫 22:id 與 name 相同的特殊場域,選項文字只出現一次(與側欄清單同一份 zoneDisplayName)", () => {
    const html = buildZoneSelectOptionsHtml(
      [{ properties: { id: "高鐵-臺中", name: "高鐵-臺中", district: "大雅區" } }] as never,
      [],
    );
    expect(html).toContain('<option value="高鐵-臺中">高鐵-臺中</option>');
    expect(html).not.toContain("高鐵-臺中 高鐵-臺中");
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
