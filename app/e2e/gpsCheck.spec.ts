// GPS「我能在這裡飛嗎」:Playwright 的 context 級假定位 + 權限控制,配合真實
// no-fly-zones.geojson 幾何做 point-in-polygon 判定。
// 內點座標 (120.64059, 24.16261) 位於「中1 臺中國家歌劇院」禁航區內(對真實幾何
// ray-cast 驗證過);(120.42, 24.42) 則不落在任何一處(海上/市界外)。
// 文案斷言同時守住 A8 的保守用語契約:只說「落在/未落在公告範圍內」,不說「可以飛」。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

test.describe("已授權定位", () => {
  test.use({
    geolocation: { longitude: 120.64059, latitude: 24.16261 },
    permissions: ["geolocation"],
  });

  test("內點:回報落在 1 處禁限飛區(歌劇院,禁止飛航)", async ({ page }) => {
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);

    await page.locator("#gpsLocateButton").click();
    const result = page.locator("#gpsResult");
    await expect(result).toContainText("查詢座標:24.16261, 120.64059");
    await expect(result).toContainText("臺中市政府公告範圍");
    await expect(result).toContainText("落在 1 處公告範圍內");
    await expect(result.locator(".badge").first()).toHaveText("禁止飛航");
    await expect(result).toContainText("臺中國家歌劇院");
    // 兩個官方查詢連結必須都在(教學工具的免責動線)
    await expect(result).toContainText("查看臺中市政府官方公告");
    await expect(result).toContainText("前往民航局無人機資訊系統查詢即時狀態");
    // 定位查詢與點擊查詢共用側欄:head 換成「定位查詢」,點擊清單要被清掉(規格 §5.3)
    await expect(page.locator("#mapSheetTitle")).toHaveText("定位查詢");
    await expect(page.locator("#mapHitList")).toBeEmpty();
  });

  test("外點:兩段來源都回報未落在範圍內,處數取自 manifest", async ({ page, context }) => {
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);

    const manifest = await page.evaluate(async () => {
      const response = await fetch("data/zones-manifest.json");
      return (await response.json()) as { zoneCount: number };
    });

    await context.setGeolocation({ longitude: 120.42, latitude: 24.42 });
    await page.locator("#gpsLocateButton").click();
    const result = page.locator("#gpsResult");
    await expect(result).toContainText(
      `未落在臺中市政府公告的 ${manifest.zoneCount} 處禁限飛區範圍內`,
    );
    // 民航局那一段也必須有明確結論,不能因為沒命中就整段消失
    await expect(result).toContainText("交通部民航局空域");
    await expect(result).toContainText("未落在本工具收錄的民航局空域範圍內");
    // 免責聲明在側欄 foot 只出現一次(規格 §3 原則 4),不在結果裡
    await expect(page.locator("#mapDetailPanel .map-sheet__disclaimer")).toContainText(
      "不輸出「可以飛」或「合法」等結論",
    );
    await expect(result).not.toContainText("不輸出「可以飛」");
  });

  test("清泉崗跑道旁:市府圖層查無,但民航局紅區必須命中並顯示罰則", async ({ page, context }) => {
    // 這是本輪最重要的驗收點。接手前只比對市府公告,站在跑道邊會得到
    // 「未落在公告範圍內」——而該處罰則是 30 萬至 150 萬。
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);

    await context.setGeolocation({ longitude: 120.6217, latitude: 24.2647 });
    await page.locator("#gpsLocateButton").click();
    const result = page.locator("#gpsResult");
    await expect(result).toContainText("交通部民航局空域");
    await expect(result).toContainText("臺中清泉崗機場");
    await expect(result).toContainText("紅區");
    await expect(result).toContainText("罰款30萬-150萬");
    // 規則 2:結果裡不得出現准駁用語。計畫 18 起免責聲明不在結果內(它在側欄 foot),
    // 所以不必再先把那句切掉——整段直接掃。
    await expect(result).not.toContainText(/可以飛|合法/);
  });
});

test.describe("未授權定位", () => {
  test.use({ permissions: [] });

  test("拒絕權限:顯示改用點擊地圖的引導,不留下未處理錯誤", async ({ page }) => {
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);

    await page.locator("#gpsLocateButton").click();
    await expect(page.locator("#gpsResult")).toContainText("您拒絕了定位權限,請改用點擊地圖查詢。");
  });
});
