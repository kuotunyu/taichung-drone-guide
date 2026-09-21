// 鍵盤使用者選取官方場域的唯一路徑。原生 <select> 的 selectOption 等同鍵盤操作的語意結果
// (方向鍵/輸入首字都是改變 value + 觸發 change),所以不必模擬按鍵也能鎖住這條路徑。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { selectToolbarZone } from "./helpers/toolbar.ts";

test("官方場域下拉:選中1 → 面板顯示歌劇院;選民航局 → 面板顯示罰則", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  const select = page.locator("#mapZoneSelect");
  expect(await select.locator("optgroup").count()).toBeGreaterThanOrEqual(29);
  await selectToolbarZone(page, "中1");
  await expect(page.locator("#mapDetailPanel")).toContainText("臺中國家歌劇院");
  await expect(page.locator("#mapDetailPanel")).toContainText("帶入風險檢查器");

  await selectToolbarZone(page, "caa:臺中清泉崗機場禁止施放範圍");
  await expect(page.locator("#mapDetailPanel")).toContainText("罰款30萬-150萬");
  await expect(page.locator("#mapDetailPanel")).toContainText("紅區");
});

test("事件場域與民航局黃區:面板直接顯示時段狀態、換算與實際起降點提醒", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await selectToolbarZone(page, "中509-1");
  await expect(page.locator("#mapDetailPanel")).toContainText("本站無法得知目前是否在期間內");

  await selectToolbarZone(page, "caa:臺中清泉崗機場200呎以上禁止施放範圍");
  const panel = page.locator("#mapDetailPanel");
  await expect(panel).toContainText("200 呎約 60.96 公尺");
  await expect(panel).toContainText("地面或水面為基準");
  await expect(panel).toContainText("實際起降點");
  await expect(panel).not.toContainText(/低於.*(可以飛|可飛|准予)|61 公尺/);
});

test("純鍵盤路徑:Tab 從地標下拉走到場域下拉,方向鍵即可選到官方場域", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  // WCAG 2.1.1 的兩個半:先「到得了」(Tab 序列裡),再「選得到」(方向鍵能改值)。
  // 上一條測試用 selectOption 驗語意結果,這條用真實按鍵驗這兩件事,不碰滑鼠。
  const moreSummary = page.locator(".map-toolbar__more > summary");
  await moreSummary.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("mapPointSelect");
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("mapZoneSelect");

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#mapZoneSelect")).not.toHaveValue("");
  await expect(page.locator("#mapDetailPanel")).toContainText("官方原文");
});
