// scripts/extract-legacy-content.mjs 重跑會把 legacy 的寫死版次倒灌回 content.ts,
// 讓 tests/data.test.ts 的「officialSnapshot 不得含版次資訊」失敗。檔頭警語擋不住人,程式要擋。
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describe("extract-legacy-content.mjs 護欄", () => {
  it("沒有明確旗標時拒絕執行,exit 2,不寫任何檔案", () => {
    const result = spawnSync(process.execPath, ["scripts/extract-legacy-content.mjs"], {
      cwd: appRoot,
      encoding: "utf-8",
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("[stop]");
    expect(result.stderr).toContain("zones-manifest.json");
  });
});
