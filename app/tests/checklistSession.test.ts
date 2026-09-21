import { describe, expect, it } from "vitest";
import {
  CHECKLIST_META_KEY,
  isPreviousDay,
  loadChecklistSessionMeta,
  saveChecklistSessionMeta,
  touchChecklistSessionMeta,
} from "../src/core/checklistSession.ts";

describe("checklist session metadata", () => {
  it("沒有 metadata 時回 null,不替舊勾選編造時間", () => {
    expect(loadChecklistSessionMeta()).toBeNull();
  });

  it("合法 ISO 時間與 schemaVersion 可完整往返", () => {
    const meta = {
      schemaVersion: 1 as const,
      startedAt: "2026-09-21T01:02:03.000Z",
      updatedAt: "2026-09-21T04:05:06.000Z",
    };
    saveChecklistSessionMeta(meta);
    expect(loadChecklistSessionMeta()).toEqual(meta);
    expect(JSON.parse(localStorage.getItem(CHECKLIST_META_KEY)!)).toEqual(meta);
  });

  it.each([
    "{oops",
    JSON.stringify({ schemaVersion: 2, startedAt: "2026-09-21T01:02:03.000Z", updatedAt: "2026-09-21T01:02:03.000Z" }),
    JSON.stringify({ schemaVersion: 1, startedAt: "not-an-iso", updatedAt: "2026-09-21T01:02:03.000Z" }),
    JSON.stringify({ schemaVersion: 1, startedAt: "2026-09-21", updatedAt: "2026-09-21T01:02:03.000Z" }),
  ])("損壞或不合約的 metadata 回 null: %s", (raw) => {
    localStorage.setItem(CHECKLIST_META_KEY, raw);
    expect(loadChecklistSessionMeta()).toBeNull();
  });

  it("依本地年月日判斷同日與跨日", () => {
    const now = new Date(2026, 8, 21, 0, 10);
    expect(isPreviousDay(new Date(2026, 8, 21, 0, 1).toISOString(), now)).toBe(false);
    expect(isPreviousDay(new Date(2026, 8, 20, 23, 59).toISOString(), now)).toBe(true);
  });

  it("fresh session 建立時間,後續更新保留 startedAt", () => {
    const started = touchChecklistSessionMeta(null, new Date("2026-09-21T01:02:03.000Z"));
    expect(started).toEqual({
      schemaVersion: 1,
      startedAt: "2026-09-21T01:02:03.000Z",
      updatedAt: "2026-09-21T01:02:03.000Z",
    });
    expect(touchChecklistSessionMeta(started, new Date("2026-09-21T04:05:06.000Z"))).toEqual({
      schemaVersion: 1,
      startedAt: "2026-09-21T01:02:03.000Z",
      updatedAt: "2026-09-21T04:05:06.000Z",
    });
  });
});
