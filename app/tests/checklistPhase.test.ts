import { expect, it } from "vitest";
import { checklistItems } from "../src/data/content.ts";
import { itemsForPhase } from "../src/core/checklistPhase.ts";
import { computeChecklistSummary } from "../src/sections/checklist.ts";

it("起飛前完成不需要提前勾飛行後", () => {
  const preflight = itemsForPhase(checklistItems, "preflight");
  expect(preflight).toHaveLength(26);
  expect(preflight.filter((item) => item.required)).toHaveLength(17);
  expect(itemsForPhase(checklistItems, "inflight")).toHaveLength(4);
  expect(itemsForPhase(checklistItems, "postflight")).toHaveLength(4);

  const checked = new Set(preflight.map((item) => item.id));
  expect(computeChecklistSummary(preflight, checked).percent).toBe(100);
  expect(computeChecklistSummary(checklistItems, checked).percent).toBe(76);
});
