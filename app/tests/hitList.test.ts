// 「這一點適用 N 項範圍」清單的純函式(規格 §5.2)。
// 重點契約:排序、預設只展開第一項、關鍵事實只用資料裡有的東西、行政區是純文字不是膠囊、
// 免責聲明不在清單裡(它在側欄 foot 只出現一次)、任何情況不出現准駁用語。
import { describe, expect, it } from "vitest";
import type { CaaAirspaceFeature, OfficialZoneFeature, RiskPointFeature } from "../src/data/schema.ts";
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
  it("民航局:罰則原文第一行;限高類加「· 限高」", () => {
    expect(penaltyLines(airspace.penalty)).toEqual(["罰款30萬-150萬", "危害飛航安全沒入遙控無人機"]);
    expect(airspaceKeyFact(airspace)).toBe("罰款30萬-150萬 · 限高");
    expect(airspaceKeyFact({ ...airspace, severity: "prohibited" })).toBe("罰款30萬-150萬");
    expect(airspaceKeyFact({ ...airspace, penalty: "" })).toBe(airspace.category + " · 限高");
  });
});

describe("build*HitItem", () => {
  it("市府項目:徽章、名稱含 id、適用範圍是純文字段落、官方原文收在 details、兩個連結、帶入檢查器", () => {
    const item = buildZoneHitItem(zone, meta(1, 99.6), "https://gov.example/announce", "https://caa.example/");
    expect(item.kind).toBe("zone");
    expect(item.badgeClass).toBe("badge medium");
    expect(item.badgeLabel).toBe("演習/重大事件期間限制");
    expect(item.name).toBe("中509-1 中科超高壓變電所");
    expect(item.severity).toBe(1);
    expect(item.bodyHtml).toContain('<p class="hit__districts">適用範圍:龍井區、大雅區、沙鹿區</p>');
    expect(item.bodyHtml).toContain("公告項次 509");
    expect(item.bodyHtml).toContain("<summary>官方原文</summary>");
    expect(item.bodyHtml).toContain("其餘時間不在此限");
    expect(item.bodyHtml).toContain(`>${ZONE_SOURCE_LINK_TEXT}</a>`);
    expect(item.bodyHtml).toContain(`>${OFFICIAL_MAP_LINK_TEXT}</a>`);
    expect(item.bodyHtml).toContain('data-apply-map-zone="中509-1"');
    expect(item.bodyHtml).not.toContain("meta-pill");
    expect(item.bodyHtml).not.toContain('class="notice"');
  });
  it("市府項目:圓形公告、本期異動、退化幾何各一行 muted 文字", () => {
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
    expect(item.bodyHtml).toContain('<p class="hit__meta">官方以圓心加半徑 5,000 公尺公告,界線為依此推導</p>');
    expect(item.bodyHtml).toContain('<p class="hit__meta">本期公告修正:115-2</p>');
    expect(item.bodyHtml).toContain('<p class="hit__meta">官方座標經自動修復處理(退化幾何),範圍為概略呈現</p>');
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
  it("計數列 + 每項一個 details.hit,只有第一項 open,data-hit 帶 kind:id", () => {
    const html = buildHitListHtml(items, { caaUnavailable: false });
    expect(html).toContain('<p class="hit-list__count">這一點適用 2 項範圍</p>');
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
