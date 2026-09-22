import { describe, expect, it } from "vitest";
import { checklistItems } from "../src/data/content.ts";
import {
  buildChecklistGroups,
  filterChecklistItems,
  type ChecklistFilter,
} from "../src/sections/checklist.ts";

describe("checklist 篩選", () => {
  it.each<[ChecklistFilter, number]>([
    ["all", 34],
    ["unfinished", 32],
    ["required", 22],
  ])("%s 只改變可見項目，不改動原始勾選資料", (filter, visibleCount) => {
    const checked = new Set(["check-001", "check-006"]);

    const visible = filterChecklistItems(checklistItems, checked, filter);

    expect(visible).toHaveLength(visibleCount);
    expect(checked).toEqual(new Set(["check-001", "check-006"]));
    expect(checklistItems).toHaveLength(34);
  });

  it("未完成項目全數勾選時提供可理解的空狀態", () => {
    const checked = new Set(checklistItems.map((item) => item.id));
    const visible = filterChecklistItems(checklistItems, checked, "unfinished");

    expect(buildChecklistGroups(visible, checked)).toContain("目前沒有未完成項目");
  });

  it("官方查核連結位於核取方塊 label 外，避免開啟連結時切換勾選", () => {
    const html = buildChecklistGroups(checklistItems.slice(0, 2), new Set());

    expect(html).toContain('href="https://drone.caa.gov.tw/"');
    expect(html).toContain("https://www.traffic.taichung.gov.tw/form/");
    expect(html).toMatch(/<\/label><a class="checklist-source-link"/);
  });
});
