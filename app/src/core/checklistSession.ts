import { z } from "zod";

export const CHECKLIST_META_KEY = "taichung-drone-checklist-meta";

export interface ChecklistSessionMeta {
  schemaVersion: 1;
  startedAt: string;
  updatedAt: string;
}

const checklistSessionMetaSchema: z.ZodType<ChecklistSessionMeta> = z.object({
  schemaVersion: z.literal(1),
  startedAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});

type ChecklistMetaStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function localStore(): ChecklistMetaStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadChecklistSessionMeta(
  storage: ChecklistMetaStorage | null = localStore(),
): ChecklistSessionMeta | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CHECKLIST_META_KEY);
    if (!raw) return null;
    const parsed = checklistSessionMetaSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveChecklistSessionMeta(
  meta: ChecklistSessionMeta,
  storage: ChecklistMetaStorage | null = localStore(),
): void {
  try {
    storage?.setItem(CHECKLIST_META_KEY, JSON.stringify(meta));
  } catch {
    // storage 被封鎖或容量不足時,清單仍可在本頁使用。
  }
}

export function clearChecklistSessionMeta(storage: ChecklistMetaStorage | null = localStore()): void {
  try {
    storage?.removeItem(CHECKLIST_META_KEY);
  } catch {
    // 同上。
  }
}

export function touchChecklistSessionMeta(
  current: ChecklistSessionMeta | null,
  now = new Date(),
): ChecklistSessionMeta {
  const iso = now.toISOString();
  return {
    schemaVersion: 1,
    startedAt: current?.startedAt ?? iso,
    updatedAt: iso,
  };
}

export function isPreviousDay(iso: string, now = new Date()): boolean {
  const then = new Date(iso);
  return (
    then.getFullYear() !== now.getFullYear() ||
    then.getMonth() !== now.getMonth() ||
    then.getDate() !== now.getDate()
  );
}
