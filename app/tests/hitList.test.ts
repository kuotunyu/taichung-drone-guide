// 「這一點適用 N 項範圍」清單的純函式(規格 §5.2)。
// 重點契約:排序、預設只展開第一項、關鍵事實只用資料裡有的東西、行政區是純文字不是膠囊、
// 免責聲明不在清單裡(它在側欄 foot 只出現一次)、任何情況不出現准駁用語。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { CaaAirspaceFeature, OfficialZoneFeature, RiskPointFeature } from "../src/data/schema.ts";
import { officialZoneCollectionSchema } from "../src/data/schema.ts";
import {
  airspaceKeyFact,
  buildAirspaceHitItem,
  buildHitListHtml,
  buildMarkerHitItem,
  buildZoneHitItem,
  CAA_UNAVAILABLE_NOTICE_HTML,
  firstSentence,
  HIT_LIST_EMPTY_HTML,
  OFFICIAL_MAP_LINK_TEXT,
  penaltyLines,
  sortHitItems,
  zoneKeyFact,
  ZONE_SOURCE_LINK_TEXT,
  countPhrase,
  HEAD_SUBTITLE_BY_KIND,
  zoneDisplayName,
} from "../src/map/hitList.ts";

const NL = String.fromCharCode(10);
const meta = (severity: 0 | 1 | 2 | 3 | 4, specificity: number) => ({
  severity,
  specificity,
  center: [120.6, 24.2] as [number, number],
});

const zone: OfficialZoneFeature["properties"] = {
  id: "中509-1",
  name: "中科超高壓變電所",
  seqs: [509],
  district: "西屯區",
  districts: ["龍井區", "大雅區", "沙鹿區"],
  restriction: "event-restricted",
  restrictionText: "經主管機關公告之演習期間或重大事件後，禁止從事遙控無人機活動。其餘時間不在此限。",
  coordSource: "inline",
  degenerate: false,
  vertexCount: 5,
} as OfficialZoneFeature["properties"];

const altitudeZone = {
  ...zone,
  id: "中9",
  name: "限高場域",
  restriction: "altitude",
  altitudeLimitFt: 200,
} as OfficialZoneFeature["properties"];

const airspace: CaaAirspaceFeature["properties"] = {
  name: "臺中清泉崗機場200呎以上禁止施放範圍",
  category: "機場四周距地面或水面200呎以上禁止施放範圍",
  color: "黃區",
  severity: "altitude",
  authority: "交通部民用航空局",
  coordAuthority: "交通部民用航空局臺中航空站",
  contact: "",
  description: "機場四周200呎以上禁止施放範圍",
  penalty: "罰款30萬-150萬" + NL + "危害飛航安全沒入遙控無人機",
  district: "沙鹿區",
  districts: ["龍井區", "大雅區"],
  vertexCount: 45,
} as CaaAirspaceFeature["properties"];

const point = {
  id: "map-001",
  title: "清泉崗機場周邊",
  district: "沙鹿區",
  category: "機場",
  level: "極高",
  reason: "航線密集",
  action: "改到別處",
} as RiskPointFeature["properties"];

describe("關鍵事實取值規則(只用資料裡有的東西)", () => {
  it("firstSentence:到第一個「。」為止,最多 24 字,超過加「…」", () => {
    expect(firstSentence("本區禁止遙控無人機飛航活動。其餘略。")).toBe("本區禁止遙控無人機飛航活動");
    expect(firstSentence("一二三四五六七八九十一二三四五六七八九十一二三四五六七八")).toBe(
      "一二三四五六七八九十一二三四五六七八九十一二三四…",
    );
  });
  it("市府:有限高就顯示限高,否則官方原文第一句;絕不出現罰則金額(資料裡沒有)", () => {
    expect(zoneKeyFact(altitudeZone)).toBe("限高 200 呎");
    // 24 字上限逐字數過:經(1)…後(18)、全形逗號(19)、禁(20)止(21)從(22)事(23)遙(24),
    // 第 25 字「控」被截掉。第一版的期望值多寫了「控無」兩字,是預期值本身算錯(規則 4)。
    expect(zoneKeyFact(zone)).toBe("經主管機關公告之演習期間或重大事件後，禁止從事遙…");
    expect(zoneKeyFact(zone)).not.toMatch(/萬/);
  });
  it("民航局摘要先說限制,不把罰款當關鍵事實", () => {
    expect(penaltyLines(airspace.penalty)).toEqual(["罰款30萬-150萬", "危害飛航安全沒入遙控無人機"]);
    expect(airspaceKeyFact(airspace)).toBe("高度限制:200 呎以上禁止");
    expect(airspaceKeyFact({ ...airspace, severity: "prohibited" })).toBe("禁止飛航");
    expect(airspaceKeyFact(airspace)).not.toMatch(/罰款|萬/);
  });
  it("民航局 other 類別保留中性分類,即使原文提到 200 呎也不推論成高度限制", () => {
    const other = {
      ...airspace,
      name: "測試公告範圍",
      category: "其他公告範圍",
      description: "請查閱官方條件；附件提到 200 呎參考線",
      severity: "other",
    } as CaaAirspaceFeature["properties"];
    expect(airspaceKeyFact(other)).toBe("其他公告範圍");
    expect(airspaceKeyFact(other)).not.toMatch(/高度限制|200 呎以上禁止/);
  });
});

describe("build*HitItem", () => {
  it("市府項目:徽章、名稱含 id、適用範圍是純文字段落、官方原文收在 details、兩個連結、帶入檢查器", () => {
    const item = buildZoneHitItem(zone, meta(1, 99.6), "https://gov.example/announce", "https://caa.example/");
    expect(item.kind).toBe("zone");
    expect(item.badgeClass).toBe("badge medium");
    expect(item.badgeLabel).toBe("演習期間限制");
    expect(item.name).toBe("中509-1 中科超高壓變電所");
    expect(item.severity).toBe(1);
    expect(item.bodyHtml).toContain('<p class="hit__districts">適用範圍:龍井區、大雅區、沙鹿區</p>');
    expect(item.bodyHtml).toContain("公告項次 509");
    expect(item.bodyHtml).toContain("<summary>官方原文</summary>");
    expect(item.bodyHtml).toContain("其餘時間不在此限");
    expect(item.bodyHtml).toContain("本站無法得知目前是否在期間內");
    expect(item.bodyHtml).not.toMatch(/已解除|全天禁止/);
    expect(item.bodyHtml).toContain(`>${ZONE_SOURCE_LINK_TEXT}</a>`);
    expect(item.bodyHtml).toContain(`>${OFFICIAL_MAP_LINK_TEXT}</a>`);
    expect(item.bodyHtml).toContain('data-apply-map-zone="中509-1"');
    expect(item.bodyHtml).not.toContain("meta-pill");
    expect(item.bodyHtml).not.toContain('class="notice"');
  });
  // 計畫 19:四段來歷合成一行(改前各佔 23–25px 獨立段落,四段就是 94px 的空白階梯)。
  it("市府項目:公告項次 / 圓形公告 / 本期異動 / 退化幾何合成一行 muted 文字", () => {
    const item = buildZoneHitItem(
      {
        ...zone,
        geometrySource: "circle",
        radiusM: 5000,
        changeAction: "修正",
        sourceVersion: "115-2",
        degenerate: true,
      },
      meta(1, 99.6),
      "https://gov.example/",
      "https://caa.example/",
    );
    expect(item.bodyHtml.match(/class="hit__meta"/g)).toHaveLength(1);
    expect(item.bodyHtml).toContain(
      '<p class="hit__meta">公告項次 509 · 圓心加半徑 5,000 m · 本期修正:115-2 · 座標經自動修復,範圍為概略呈現</p>',
    );
  });
  it("民航局項目:徽章是顏色、主管/會商機關一行、官方原文與罰則原文各一個 details、只有民航局連結", () => {
    const item = buildAirspaceHitItem(airspace, meta(3, 479.7), "https://caa.example/");
    expect(item.badgeClass).toBe("badge high");
    expect(item.badgeLabel).toBe("黃區");
    expect(item.bodyHtml).toContain("主管機關:交通部民用航空局 · 會商機關:交通部民用航空局臺中航空站");
    expect(item.bodyHtml).toContain("<summary>官方原文</summary>");
    expect(item.bodyHtml).toContain("<summary>罰則原文</summary>");
    expect(item.bodyHtml).toContain("<li>危害飛航安全沒入遙控無人機</li>");
    expect(item.bodyHtml).not.toContain(ZONE_SOURCE_LINK_TEXT);
    expect(item.bodyHtml).toContain(OFFICIAL_MAP_LINK_TEXT);
  });
  it("民航局限高項目:說明呎與公尺換算、離地基準及實際起降點,不推論低於門檻即可飛", () => {
    const item = buildAirspaceHitItem(airspace, meta(3, 479.7), "https://caa.example/");
    expect(item.bodyHtml).toContain("200 呎約 60.96 公尺");
    expect(item.bodyHtml).toContain("地面或水面為基準");
    expect(item.bodyHtml).toContain("返航高度與路線");
    expect(item.bodyHtml).toContain("實際起降點");
    expect(item.bodyHtml).toContain(airspace.description);
    expect(item.bodyHtml).not.toMatch(/低於.*(可以飛|可飛|准予)|61 公尺/);
  });
  it("民航局限高項目:官方文字沒有 200 呎時不套用 200 呎換算", () => {
    const item = buildAirspaceHitItem(
      {
        ...airspace,
        name: "測試高度限制範圍",
        category: "機場四周高度限制範圍",
        description: "依公告高度限制辦理",
      },
      meta(3, 100),
      "https://caa.example/",
    );
    expect(item.keyFact).toBe("高度限制");
    expect(item.bodyHtml).not.toContain("200 呎約 60.96 公尺");
    expect(item.bodyHtml).toContain("地面或水面為基準");
    expect(item.bodyHtml).toContain("返航高度與路線");
  });
  it("時段提示只套用對應限制:conditional 保留條件提示,一般 prohibited 不出現", () => {
    const conditional = buildZoneHitItem(
      { ...zone, restriction: "conditional" } as OfficialZoneFeature["properties"],
      meta(2, 99.6), "https://g/", "https://c/",
    );
    const prohibited = buildZoneHitItem(
      { ...zone, restriction: "prohibited" } as OfficialZoneFeature["properties"],
      meta(0, 99.6), "https://g/", "https://c/",
    );
    expect(conditional.bodyHtml).toContain("有條件限制,請確認公告適用條件");
    expect(prohibited.bodyHtml).not.toMatch(/本站無法得知目前是否在期間內|有條件限制/);
  });
  it("教學標記項目:標「教學示意」、嚴重度 4、帶入檢查器", () => {
    const item = buildMarkerHitItem(point);
    expect(item.severity).toBe(4);
    expect(item.badgeLabel).toBe("極高風險");
    expect(item.keyFact).toBe("教學示意,非官方範圍");
    expect(item.bodyHtml).toContain('data-apply-map-point="map-001"');
  });
});

describe("buildHitListHtml", () => {
  const items = [
    buildAirspaceHitItem(airspace, meta(3, 479.7), "https://caa.example/"),
    buildZoneHitItem(zone, meta(1, 99.6), "https://gov.example/", "https://caa.example/"),
  ];
  it("sortHitItems:嚴重度 → 面積,不改變輸入陣列", () => {
    const sorted = sortHitItems(items);
    expect(sorted.map((i) => i.kind)).toEqual(["zone", "airspace"]);
    expect(items[0]!.kind).toBe("airspace");
  });
  // 計畫 19:計數搬到 head 的副標(#mapSheetSubtitle),清單自己不再印——那是與 head 重複的第三層。
  it("每項一個 details.hit,只有第一項 open,data-hit 帶 kind:id;清單本身沒有計數列", () => {
    const html = buildHitListHtml(items, { caaUnavailable: false });
    expect(html).not.toContain("hit-list__count");
    expect((html.match(/<details class="hit"/g) ?? []).length).toBe(2);
    expect((html.match(/<details class="hit" open/g) ?? []).length).toBe(1);
    expect(html.indexOf('data-hit="zone:中509-1"')).toBeLessThan(html.indexOf('data-hit="airspace:'));
    expect(html).toContain('<details class="hit" open data-hit="zone:中509-1">');
  });
  it("民航局未載入:清單頂端一條 notice;這是清單裡唯一允許的 notice", () => {
    const html = buildHitListHtml(items, { caaUnavailable: true });
    expect(html.startsWith(CAA_UNAVAILABLE_NOTICE_HTML)).toBe(true);
    expect((html.match(/class="notice"/g) ?? []).length).toBe(1);
    expect(buildHitListHtml(items, { caaUnavailable: false })).not.toContain('class="notice"');
  });
  it("空清單:預設顯示「不在任何公告範圍內」,可用 emptyHtml 覆寫成空字串", () => {
    expect(buildHitListHtml([], { caaUnavailable: false })).toBe(HIT_LIST_EMPTY_HTML);
    expect(buildHitListHtml([], { caaUnavailable: false, emptyHtml: "" })).toBe("");
  });
  it("規則 2:整份輸出不含准駁用語", () => {
    const html = buildHitListHtml(items, { caaUnavailable: true });
    expect(html).not.toMatch(/可以飛|合法/);
  });
});

describe("計畫 19:清單的密度", () => {
  const m = meta(0, 1);
  const prohibited = {
    ...zone,
    id: "中509",
    restriction: "prohibited",
    restrictionText: "本區禁止遙控無人機飛航活動。因執行業務得經臺中市政府同意。",
  } as OfficialZoneFeature["properties"];

  it("prohibited 且第一句是通用文:summary 不印關鍵事實(徽章已經寫了禁止飛航)", () => {
    const item = buildZoneHitItem(prohibited, m, "https://g/", "https://c/");
    expect(item.keyFact).toBe("");
    expect(buildHitListHtml([item], { caaUnavailable: false })).not.toContain('class="hit__fact"');
  });

  it("prohibited 但第一句不是通用文:照印", () => {
    const item = buildZoneHitItem(
      { ...prohibited, restrictionText: "跑道端 3 公里內禁止。" } as OfficialZoneFeature["properties"],
      m, "https://g/", "https://c/",
    );
    expect(item.keyFact).toBe("跑道端 3 公里內禁止");
  });

  it("meta 合成一行,用 · 分隔,只有一個 .hit__meta", () => {
    const item = buildZoneHitItem(
      { ...prohibited, seqs: [461], geometrySource: "circle", radiusM: 250, changeAction: "修正", sourceVersion: "115年度第2次修正" } as OfficialZoneFeature["properties"],
      m, "https://g/", "https://c/",
    );
    expect(item.bodyHtml.match(/class="hit__meta"/g)).toHaveLength(1);
    expect(item.bodyHtml).toContain("公告項次 461 · 圓心加半徑 250 m · 本期修正:115年度第2次修正");
  });

  it("適用範圍只有一個行政區且等於 head 的行政區:不印;跨區照印", () => {
    const one = buildZoneHitItem(
      { ...prohibited, districts: ["西屯區"] } as OfficialZoneFeature["properties"],
      m, "https://g/", "https://c/", { headDistrict: "西屯區" },
    );
    expect(one.bodyHtml).not.toContain("適用範圍");
    const many = buildZoneHitItem(prohibited, m, "https://g/", "https://c/", { headDistrict: "龍井區" });
    expect(many.bodyHtml).toContain("適用範圍:龍井區、大雅區、沙鹿區");
  });

  it("長適用行政區清單收合,短清單維持直接顯示", () => {
    const long = buildAirspaceHitItem(
      { ...airspace, districts: ["龍井區", "大雅區", "沙鹿區", "西屯區"] },
      m,
      "https://c/",
    );
    expect(long.bodyHtml).toContain('<details class="hit__districts-details"><summary>適用行政區（4 區）</summary>');
    expect(long.bodyHtml).toContain("龍井區、大雅區、沙鹿區、西屯區");
    const short = buildAirspaceHitItem({ ...airspace, districts: ["龍井區", "大雅區"] }, m, "https://c/");
    expect(short.bodyHtml).toContain('<p class="hit__districts">適用範圍:龍井區、大雅區</p>');
    expect(short.bodyHtml).not.toContain("hit__districts-details");
  });

  it("連結一列是短文案", () => {
    const item = buildZoneHitItem(prohibited, m, "https://g/", "https://c/");
    expect(item.bodyHtml).toContain(">臺中市政府公告</a>");
    expect(item.bodyHtml).toContain(">民航局即時狀態</a>");
  });

  it("空域項:category 與主管機關合成一行;適用範圍同樣可抑制", () => {
    const item = buildAirspaceHitItem(airspace, m, "https://c/", { headDistrict: "龍井區" });
    expect(item.bodyHtml.match(/class="hit__meta"/g)).toHaveLength(1);
    expect(item.bodyHtml).toContain("機場四周距地面或水面200呎以上禁止施放範圍 · 主管機關:交通部民用航空局");
  });

  it("清單不再自帶計數行(計數搬到 head 副標)", () => {
    const html = buildHitListHtml([buildZoneHitItem(prohibited, m, "https://g/", "https://c/")], { caaUnavailable: false });
    expect(html).not.toContain("hit-list__count");
    expect(countPhrase(4)).toBe("這一點適用 4 項範圍");
    expect(HEAD_SUBTITLE_BY_KIND.zone).toBe("市府公告場域");
  });
});

// 計畫 22:8 個特殊場域的 name 本身就以 id 開頭,原本拼成「高鐵-臺中 高鐵-臺中」
describe("zoneDisplayName", () => {
  it("一般場域:id 與 name 以空格相接", () => {
    expect(zoneDisplayName("中303", "大甲淨水廠")).toBe("中303 大甲淨水廠");
  });
  it("id 與 name 相同的特殊場域:只出現一次", () => {
    expect(zoneDisplayName("高鐵-臺中", "高鐵-臺中")).toBe("高鐵-臺中");
    expect(zoneDisplayName("高速公路兩側範圍(中區)5", "高速公路兩側範圍(中區)5")).toBe("高速公路兩側範圍(中區)5");
  });
  it("name 以 id 開頭再加註:只顯示 name", () => {
    expect(
      zoneDisplayName("高速公路兩側範圍(中區)1-4", "高速公路兩側範圍(中區)1-4(官方檔案未區分個別項次範圍)"),
    ).toBe("高速公路兩側範圍(中區)1-4(官方檔案未區分個別項次範圍)");
  });
  it("id 後面緊接數字不算:中1 + 中10號公園 保留 id,免得被看成中10", () => {
    expect(zoneDisplayName("中1", "中10號公園")).toBe("中1 中10號公園");
  });
});

describe("zoneDisplayName 對全部 514 個真實場域", () => {
  const zones = officialZoneCollectionSchema.parse(
    JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../public/data/no-fly-zones.geojson"), "utf-8")),
  ).features.map((feature) => feature.properties);

  it("沒有任何顯示名稱把同一段字重複兩次", () => {
    const repeated = zones
      .map((zone) => zoneDisplayName(zone.id, zone.name))
      .filter((text) => {
        const [head = "", ...rest] = text.split(" ");
        return rest.length > 0 && rest.join(" ").startsWith(head);
      });
    expect(repeated).toEqual([]);
  });

  it("「中」編號的場域一律保留編號(2026-09-10 實測 506 個)", () => {
    const numbered = zones.filter((zone) => zone.id.startsWith("中"));
    expect(numbered.length).toBeGreaterThan(500);
    for (const zone of numbered) {
      expect(zoneDisplayName(zone.id, zone.name).startsWith(`${zone.id} `), zone.id).toBe(true);
    }
  });
});
