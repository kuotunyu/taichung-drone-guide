// data/manifest.ts:資料版次的唯一真相來源。
//
// 接手前這些值被寫死在 content.ts / panel.ts / kpis.ts / insights.ts / index.html 十餘處,
// 而 pipeline 早就產出了 zones-manifest.json 卻從沒被 fetch 過。官方在 2026-07-24 把
// 515 改成 517,舊做法要手改十幾個檔案才會一致。這裡把推導邏輯全部釘住。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  assessStaleness,
  buildCaaSourceRef,
  buildOfficialSourceRef,
  formatCompactMonth,
  formatMonthLabel,
  formatVersionSummary,
  monthsBetween,
  officialZonePhrase,
} from "../src/data/manifest.ts";
import { caaManifestSchema, zonesManifestSchema } from "../src/data/schema.ts";

const here = dirname(fileURLToPath(import.meta.url));
const zonesManifest = zonesManifestSchema.parse(
  JSON.parse(readFileSync(resolve(here, "../public/data/zones-manifest.json"), "utf-8")),
);
const caaManifest = caaManifestSchema.parse(
  JSON.parse(readFileSync(resolve(here, "../public/data/caa-manifest.json"), "utf-8")),
);

describe("交付 manifest 通過 schema 且自洽", () => {
  it("zones-manifest 的 restrictionCounts 加總等於 featureCount", () => {
    const total = Object.values(zonesManifest.restrictionCounts).reduce((sum, n) => sum + n, 0);
    expect(total).toBe(zonesManifest.featureCount);
  });

  it("zoneCount 不小於 featureCount(聯合幾何讓項次多於圖徵)", () => {
    expect(zonesManifest.zoneCount).toBeGreaterThanOrEqual(zonesManifest.featureCount);
  });

  it("caa-manifest 的 colorCounts 加總等於 featureCount", () => {
    const total = Object.values(caaManifest.colorCounts).reduce((sum, n) => sum + n, 0);
    expect(total).toBe(caaManifest.featureCount);
  });

  it("民航局圖層不得含綠區——本工具只標示限制,不表示任何地點可以飛行", () => {
    expect(Object.keys(caaManifest.colorCounts)).not.toContain("綠區");
  });
});

describe("日期格式化", () => {
  it("formatMonthLabel:2026-07-24 → 2026 年 7 月(取代寫死的 mapMonth)", () => {
    expect(formatMonthLabel("2026-07-24")).toBe("2026 年 7 月");
    expect(formatMonthLabel("2026-12-01")).toBe("2026 年 12 月");
  });

  it("formatCompactMonth:2026-07-24 → 2026.07(取代 KPI 標籤裡寫死的 2026.06)", () => {
    expect(formatCompactMonth("2026-07-24")).toBe("2026.07");
  });

  it("格式不符時原樣回傳,不猜測", () => {
    expect(formatMonthLabel("unknown")).toBe("unknown");
  });
});

describe("monthsBetween", () => {
  it("同月為 0", () => {
    expect(monthsBetween("2026-07-24", new Date("2026-07-30T00:00:00Z"))).toBe(0);
  });

  it("未滿整月不進位", () => {
    expect(monthsBetween("2026-07-24", new Date("2026-08-23T00:00:00Z"))).toBe(0);
    expect(monthsBetween("2026-07-24", new Date("2026-08-24T00:00:00Z"))).toBe(1);
  });

  it("跨年計算正確", () => {
    expect(monthsBetween("2026-07-24", new Date("2027-01-24T00:00:00Z"))).toBe(6);
  });
});

describe("assessStaleness(資料鮮度)", () => {
  it("週期內不標示逾期,但仍提醒可能有增修公告", () => {
    const state = assessStaleness(zonesManifest, new Date(`${zonesManifest.effectiveAt}T00:00:00Z`));
    expect(state.overdue).toBe(false);
    expect(state.message).toContain("增修公告");
  });

  it("超過官方更新週期即標示逾期", () => {
    const later = new Date("2027-06-01T00:00:00Z");
    const state = assessStaleness(zonesManifest, later);
    expect(state.overdue).toBe(true);
    expect(state.message).toContain("更新週期");
  });

  it("週期取自 manifest,不是寫死在程式碼裡", () => {
    const custom = { ...zonesManifest, updateCycleMonths: 1 };
    const oneMonthLater = new Date("2026-08-24T00:00:00Z");
    expect(assessStaleness(custom, oneMonthLater).overdue).toBe(true);
    expect(assessStaleness(zonesManifest, oneMonthLater).overdue).toBe(false);
  });
});

describe("文案與來源條目由 manifest 生成", () => {
  it("officialZonePhrase 帶入實際處數", () => {
    expect(officialZonePhrase(zonesManifest)).toContain(String(zonesManifest.zoneCount));
  });

  it("formatVersionSummary 同時帶版次、生效日與處數", () => {
    const summary = formatVersionSummary(zonesManifest);
    expect(summary).toContain(zonesManifest.announcementVersion);
    expect(summary).toContain(zonesManifest.effectiveAt);
    expect(summary).toContain(String(zonesManifest.zoneCount));
  });

  it("buildOfficialSourceRef 指向 manifest 的公告連結,並帶本期異動摘要", () => {
    const ref = buildOfficialSourceRef(zonesManifest);
    expect(ref.url).toBe(zonesManifest.sourceUrl);
    expect(ref.note).toContain(zonesManifest.announcementVersion);
    if (zonesManifest.changeSummary) {
      expect(ref.note).toContain(`新增 ${zonesManifest.changeSummary.added}`);
    }
  });

  it("buildCaaSourceRef 在圖層缺席時回 null,不憑空宣稱有這份資料", () => {
    expect(buildCaaSourceRef(null)).toBeNull();
    const ref = buildCaaSourceRef(caaManifest);
    expect(ref?.note).toContain(String(caaManifest.featureCount));
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("loadDataVersions", { timeout: 20_000 }, () => {
  it("zones 必須成功;caa 取不到時降級為 null,不讓整個地圖失敗", async () => {
    const { readFileSync } = await import("node:fs");
    const { dirname, resolve } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const dir = dirname(fileURLToPath(import.meta.url));
    // 用真的交付檔當假回應:手捏一份會在 schema 加欄位時漂移
    const zonesJson = readFileSync(resolve(dir, "../public/data/zones-manifest.json"), "utf-8");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("zones-manifest")
          ? new Response(zonesJson, { headers: { "content-type": "application/json" } })
          : new Response("nope", { status: 404 }),
      ),
    );
    const { loadDataVersions } = await import("../src/data/manifest.ts");
    const bundle = await loadDataVersions();
    expect(bundle.zones.zoneCount).toBeGreaterThan(0);
    expect(bundle.caa).toBeNull();
    vi.unstubAllGlobals();
  });

  it("兩份都取得時都回傳", async () => {
    const { readFileSync } = await import("node:fs");
    const { dirname, resolve } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const dir = dirname(fileURLToPath(import.meta.url));
    const zonesJson = readFileSync(resolve(dir, "../public/data/zones-manifest.json"), "utf-8");
    const caaJson = readFileSync(resolve(dir, "../public/data/caa-manifest.json"), "utf-8");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        new Response(url.includes("caa-manifest") ? caaJson : zonesJson, {
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const { loadDataVersions } = await import("../src/data/manifest.ts");
    const bundle = await loadDataVersions();
    expect(bundle.caa).not.toBeNull();
    vi.unstubAllGlobals();
  });
});
