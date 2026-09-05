// axe 自動檢測。只擋 critical / serious;地圖 canvas(#map)排除——MapLibre 內部 DOM 不是我們的。
// KNOWN_VIOLATIONS 是「決定暫不修」的清單,每一筆都要在 docs/ROADMAP.md 第 4 節有對應列。
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

const KNOWN_VIOLATIONS: string[] = [];

// axe 對整頁(12 個區塊、資料表數百列)跑完 wcag2a/2aa/21a/21aa 全部規則,單獨跑約 6 秒;
// 全套 fullyParallel 時與其他 worker 搶 CPU 會超過預設的 30 秒 timeout。這不是效能瑕疵,
// 是這類檢測的固有成本——調高本檔 timeout,不縮減檢測範圍。
test.describe.configure({ timeout: 120_000 });

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("#map")
    .analyze();
  return results.violations
    .filter((v) => (v.impact === "critical" || v.impact === "serious") && !KNOWN_VIOLATIONS.includes(v.id))
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    }));
}

test("首屏(淺色)無 critical/serious 違規", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  expect(await seriousViolations(page)).toEqual([]);
});

test("深色主題與放大燈箱開啟時亦無 critical/serious 違規", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#themeToggle").click();
  // 燈箱會蓋掉整頁,開啟後 axe 只看得到燈箱內容——所以先在深色全頁掃一次。
  // 第一次跑就是這一掃抓到 .tab.active 白字配 --accent(#45d4ba)只有 1.85:1。
  expect(await seriousViolations(page)).toEqual([]);
  await page.locator("#mapEnlargeToggle").click();
  await expect(page.locator("#mapBoard")).toHaveClass(/is-enlarged/);
  expect(await seriousViolations(page)).toEqual([]);
});
