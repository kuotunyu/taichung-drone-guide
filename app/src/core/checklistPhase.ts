import type { ChecklistItem } from "../types.ts";

export type ChecklistPhase = "preflight" | "inflight" | "postflight";

export const CHECKLIST_PHASE_LABELS: Record<ChecklistPhase, string> = {
  preflight: "起飛前",
  inflight: "飛行中",
  postflight: "飛行後",
};

export function getChecklistPhase(item: ChecklistItem): ChecklistPhase {
  if (item.category === "飛行中") return "inflight";
  if (item.category === "飛行後") return "postflight";
  return "preflight";
}

export function itemsForPhase(items: ChecklistItem[], phase: ChecklistPhase): ChecklistItem[] {
  return items.filter((item) => getChecklistPhase(item) === phase);
}
