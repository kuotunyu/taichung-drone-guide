// 資料橫幅的鮮度提示來自 zones-manifest.json,而 manifest 與地圖是兩條非同步路徑。
// 接手時的 bug:manifest 晚到時橫幅永遠停在沒有鮮度提示的版本。
// 用 route 延遲 manifest 1.5 秒並把生效日改成 2020,逼出「已逾更新週期」的訊息。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

test("manifest 晚於地圖到達時,資料橫幅仍會補上鮮度提示", async ({ page }) => {
  await installMapMocks(page);
  await page.route("**/data/zones-manifest.json", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const response = await route.fetch();
    const json = (await response.json()) as { effectiveAt: string };
    json.effectiveAt = "2020-01-01"; // 任何「現在」都逾期,測試不依賴真實時鐘
    await route.fulfill({ json });
  });
  await page.goto("/");
  await waitForAppReady(page);

  const banner = page.locator("#mapDataStatus");
  await expect(banner).toContainText("更新週期", { timeout: 10_000 });
  await expect(banner).toContainText("2020-01-01");
  // KPI 標籤也要跟著 manifest 走(這條原本就會過,放這裡當對照)
  await expect(page.locator("#kpiGrid")).toContainText("2020.01 官方禁限區");
});
