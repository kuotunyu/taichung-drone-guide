// 地點搜尋:本地(地標/行政區)優先、Nominatim 只在本地查無時才出手(以請求計數證明),
// Nominatim 一律 route mock(絕不打真 API——測試不該對第三方限流服務施加流量)。
import { expect, test, type Page } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

/** 安裝 Nominatim mock,回傳計數器與最後一次請求 URL 的容器。 */
function installNominatimMock(
  page: Page,
  payload: unknown,
  status = 200,
): { count: () => number; lastUrl: () => string } {
  let calls = 0;
  let lastUrl = "";
  void page.route("https://nominatim.openstreetmap.org/**", (route) => {
    calls += 1;
    lastUrl = route.request().url();
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(payload) });
  });
  return { count: () => calls, lastUrl: () => lastUrl };
}

async function search(page: Page, query: string): Promise<void> {
  await page.locator("#mapSearchInput").fill(query);
  await page.locator("#mapSearchInput").press("Enter");
}

test("本地地標命中:不打 Nominatim", async ({ page }) => {
  await installMapMocks(page);
  const nominatim = installNominatimMock(page, []);
  await page.goto("/");
  await waitForAppReady(page);

  await search(page, "逢甲夜市");
  await expect(page.locator("#mapSearchResults")).toContainText("已移到:逢甲夜市(地標位置)");
  // 計畫 25 Task 2(02 文件 W05):定位 ≠ 查詢,提示要講下一步;抽屜 head 也要寫,peek 就看得到
  await expect(page.locator("#mapSearchResults")).toContainText("請點選地圖上的預計起降位置查看限制");
  await expect(page.locator(".map-sheet__title")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("概略座標");
  await expect(page.locator("#mapHitList")).toContainText("24.18040, 120.64690");
  expect(nominatim.count()).toBe(0);
});

test("官方場域命中:沿用場域選取流程且不是座標命中", async ({ page }) => {
  await installMapMocks(page);
  const nominatim = installNominatimMock(page, []);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await waitForAppReady(page);

  await search(page, "  大甲淨水廠  ");
  await expect(page.locator("#mapSearchResults")).toContainText("官方公告");
  await expect(page.locator("#mapHitList")).toContainText("中303 大甲淨水廠");
  expect(nominatim.count()).toBe(0);

  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  const official = page.locator("#riskResult .official-context");
  await expect(official.locator("h3")).toHaveText("官方限制(已選場域資訊)");
  await expect(official).toContainText("中303 大甲淨水廠");
  await expect(official).not.toContainText("查詢座標");
});

test("多筆本地結果:列出清單,點選後定位", async ({ page }) => {
  await installMapMocks(page);
  const nominatim = installNominatimMock(page, []);
  await page.goto("/");
  await waitForAppReady(page);

  await search(page, "大"); // 命中 大甲鎮瀾宮(地標)+ 大甲/大安/大肚/大里/大雅 等行政區
  const options = page.locator("#mapSearchResults button[data-search-result-index]");
  expect(await options.count()).toBeGreaterThanOrEqual(5);

  await options.first().click();
  await expect(page.locator("#mapSearchResults")).toContainText("已移到:");
  expect(nominatim.count()).toBe(0);
});

test("本地查無 → fallback Nominatim(mock):顯示外部地點與實際來源", async ({ page }) => {
  await installMapMocks(page);
  const nominatim = installNominatimMock(page, [
    { display_name: "秋紅谷景觀生態公園, 西屯區, 臺中市", lon: "120.6405", lat: "24.1651" },
  ]);
  await page.goto("/");
  await waitForAppReady(page);

  await search(page, "秋紅谷");
  await expect(page.locator("#mapSearchResults")).toContainText("秋紅谷景觀生態公園");
  await expect(page.locator("#mapSearchResults")).toContainText("外部地點 · OpenStreetMap");
  await expect(page.locator("#mapSearchResults")).not.toContainText("已移到:");
  await page.locator("#mapSearchResults [data-search-result-index]").click();
  await expect(page.locator("#mapSearchResults")).toContainText("已移到:秋紅谷景觀生態公園");
  expect(nominatim.count()).toBe(1);
  // 守住對 Nominatim 的呼叫契約(jsonv2 + 台灣限定),避免悄悄改壞上游相容性
  expect(nominatim.lastUrl()).toContain("format=jsonv2");
  expect(nominatim.lastUrl()).toContain("countrycodes=tw");
});

test("Nominatim 也查無:顯示找不到", async ({ page }) => {
  await installMapMocks(page);
  installNominatimMock(page, []);
  await page.goto("/");
  await waitForAppReady(page);

  await search(page, "zzz不存在的地名zzz");
  await expect(page.locator("#mapSearchResults")).toContainText("找不到臺中市內的相符地點");
});

test("長外部候選將名稱與來源地址分行,仍可選取", async ({ page }) => {
  await installMapMocks(page);
  installNominatimMock(page, [
    { display_name: "秋紅谷景觀生態公園, 西屯區, 臺中市", lon: "120.6405", lat: "24.1651" },
  ]);
  await page.goto("/");
  await waitForAppReady(page);

  await search(page, "秋紅谷長地址");
  const option = page.locator("#mapSearchResults [data-search-result-index]");
  await expect(option.locator(".search-result__name")).toHaveText("秋紅谷景觀生態公園");
  await expect(option.locator(".search-result__source")).toHaveText("外部地點 · OpenStreetMap");
  await expect(option.locator(".search-result__address")).toHaveText("西屯區, 臺中市");
  await option.click();
  await expect(page.locator("#mapSearchResults")).toContainText("已移到:秋紅谷景觀生態公園, 西屯區, 臺中市");
});

test("Escape before a delayed response keeps the dismissed search empty", async ({ page }) => {
  await installMapMocks(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let started = false;
  let delivered = false;
  await page.route("https://nominatim.openstreetmap.org/**", async (route) => {
    started = true;
    await gate;
    await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    delivered = true;
  });
  await page.goto("/");
  await waitForAppReady(page);
  await search(page, "筏子溪迎賓水岸廊道");
  await expect.poll(() => started).toBe(true);
  await page.locator("#mapSearchInput").press("Escape");
  await expect(page.locator("#mapSearchResults")).toBeEmpty();
  release();
  await expect.poll(() => delivered).toBe(true);
  await expect(page.locator("#mapSearchResults")).toBeEmpty();
  await expect(page.locator("#mapSearchInput")).toBeFocused();
});

test("Nominatim 503:保留關鍵字與官方場域選單,顯示服務失敗而非查無", async ({ page }) => {
  await installMapMocks(page);
  installNominatimMock(page, { controlledNetworkFailure: true }, 503);
  await page.goto("/");
  await waitForAppReady(page);

  await search(page, "受控503地址");
  await expect(page.locator("#mapSearchResults")).toContainText(
    "地址搜尋服務暫時無法使用,可重試或改用官方場域清單",
  );
  await expect(page.locator("#mapSearchResults")).not.toContainText("找不到臺中市內");
  await expect(page.locator("#mapSearchInput")).toHaveValue("受控503地址");
  await expect(page.locator("#mapZoneSelect")).toBeAttached();
});

test("service failure offers explicit retry which recovers without public API traffic", async ({ page }) => {
  await installMapMocks(page);
  let calls = 0;
  await page.route("https://nominatim.openstreetmap.org/**", (route) => {
    calls += 1;
    return route.fulfill(calls === 1
      ? { status: 503, body: "unavailable" }
      : { status: 200, contentType: "application/json", body: JSON.stringify([
          { display_name: "秋紅谷景觀生態公園", lon: "120.6405", lat: "24.1651" },
        ]) });
  });
  await page.goto("/");
  await waitForAppReady(page);
  await search(page, "秋紅谷");
  const results = page.locator("#mapSearchResults");
  await expect(results).toContainText("地址搜尋服務暫時無法使用");
  await results.getByRole("button", { name: "重試搜尋" }).click();
  await expect(results).toContainText("秋紅谷景觀生態公園");
  expect(calls).toBe(2);
});
