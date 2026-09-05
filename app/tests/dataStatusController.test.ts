// 資料橫幅的三種缺席情境。P0-1 的 race 修法(manifest 晚到時補繪)在這裡有單元層級的鎖,
// 不只靠 e2e/dataStatus.spec.ts。
import { describe, expect, it } from "vitest";
import { createDataStatusController } from "../src/map/controllers/dataStatus.ts";
import type { ZonesManifest } from "../src/data/schema.ts";

const zonesMeta = {
  schemaVersion: "2",
  jurisdiction: "臺中市",
  announcementVersion: "115年度第2次修正",
  announcedAt: "2026-07-23",
  effectiveAt: "2026-07-24",
  sourceUrl: "https://example.com",
  generatedAt: "2026-09-04T00:00:00Z",
  zoneCount: 517,
  featureCount: 514,
  groupedSeqs: [[6, 7, 8, 9]],
  sample: false,
  coverageNote: "note",
} as never;

const caa = {
  metadata: { layerTitle: "交通部民航局空域範圍", featureCount: 4, fetchedAt: "2026-09-04T00:00:00Z" },
} as never;

const manifest = {
  effectiveAt: "2026-07-24",
  updateCycleMonths: 6,
} as unknown as ZonesManifest;

function mount(getManifest: () => ZonesManifest | null, caaLayer: unknown = caa, now = new Date("2026-09-05T00:00:00Z")) {
  const element = document.createElement("div");
  const controller = createDataStatusController({
    element,
    zones: zonesMeta,
    caa: caaLayer as never,
    getManifest,
    now: () => now,
  });
  return { element, controller };
}

describe("createDataStatusController", () => {
  it("建構時就繪製一次,含版次與筆數", () => {
    const { element } = mount(() => manifest);
    expect(element.textContent).toContain("115年度第2次修正");
    expect(element.textContent).toContain("517");
    expect(element.textContent).toContain("交通部民航局空域範圍");
  });

  it("manifest 尚未到達:不顯示鮮度句,其餘照常", () => {
    const { element } = mount(() => null);
    expect(element.textContent).toContain("115年度第2次修正");
    expect(element.textContent).not.toContain("更新週期");
  });

  it("manifest 到達後 refresh():補上鮮度提示", () => {
    let current: ZonesManifest | null = null;
    const { element, controller } = mount(
      () => current,
      caa,
      new Date("2028-01-01T00:00:00Z"), // 遠超過 6 個月更新週期
    );
    expect(element.textContent).not.toContain("更新週期");
    current = manifest;
    controller.refresh();
    expect(element.textContent).toContain("更新週期");
  });

  it("民航局圖層缺席時明說未載入", () => {
    const { element } = mount(() => manifest, null);
    expect(element.textContent).toContain("民航局空域圖層未載入");
  });
});
