// 計畫 25 Task 2(02 文件 W02):點臺中市界外要有明確狀態。
// 改前(正式站 d92b2a4 的 build,390×844,2026-09-12):縮小 5 級後點市界外三個點,
// data-sheet-state 維持 peek、標題維持「點地圖任一處查詢」、清單沒有任何變化——
// 使用者分不出「超出收錄範圍」與「網站壞了」。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";

// 臺灣海峽,清水外海(臺中市西岸約在 lon 120.52)
const OUTSIDE = { lon: 120.3, lat: 24.25 };
// 和平區山區:市界內、沒有任何公告場域(零命中,但有行政區)
const INSIDE_NO_ZONE = { lon: 121.0, lat: 24.2 };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 90_000 });

async function jumpAndClickCenter(
  page: import("@playwright/test").Page,
  point: { lon: number; lat: number },
  zoom: number,
): Promise<void> {
  await page.locator("#map").scrollIntoViewIfNeeded();
  await page.evaluate(
    ({ lon, lat, z }) => {
      (window as unknown as { __taichungMap: { jumpTo(o: unknown): void } }).__taichungMap.jumpTo({
        center: [lon, lat],
        zoom: z,
      });
    },
    { ...point, z: zoom },
  );
  // 幾何查詢不看圖層畫好了沒(core/pointQuery.ts),只要地圖停下來、點到的經緯度是對的
  await page.waitForFunction(
    () => !(window as unknown as { __taichungMap: { isMoving(): boolean } }).__taichungMap.isMoving(),
  );
  const box = (await page.locator("#map canvas").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test("點臺中市界外:抽屜自動半開,說明超出收錄範圍並指出下一步(不含准駁用語)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const sheet = page.locator("#mapDetailPanel");
  await expect(sheet).toHaveAttribute("data-sheet-state", "peek");

  await jumpAndClickCenter(page, OUTSIDE, 11);

  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
  await expect(page.locator(".map-sheet__title")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("超出本工具收錄範圍");
  await expect(page.locator("#mapHitList")).toContainText("臺中市界外");
  await expect(page.locator("#mapHitList")).toContainText("請改點臺中市內");
  await expect(page.locator("#mapHitList")).not.toContainText(/可以飛|合法|安全通過/);
});

test("市界內、沒有公告場域:行政區標題 + 副標說明這一點沒有命中,也一樣半開", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClickCenter(page, INSIDE_NO_ZONE, 13);

  const sheet = page.locator("#mapDetailPanel");
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
  await expect(page.locator(".map-sheet__title")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("和平區");
  // 點位結果說明零命中，行政區僅作位置資訊，不混入同區教學場域。
  await expect(page.locator("#mapHitList")).toContainText("此點位未查到已收錄的禁限飛範圍");
  await expect(page.locator("#mapSheetSubtitle")).not.toContainText(/可以飛|合法|安全通過/);
});

test("市界外點完之後,再點回市內仍然查得到(市界外不會卡住後續查詢)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClickCenter(page, OUTSIDE, 11);
  await expect(page.locator(".map-sheet__title")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("超出本工具收錄範圍");

  await jumpAndClickCenter(page, INSIDE_NO_ZONE, 13);
  await expect(page.locator(".map-sheet__title")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("和平區");
  await expect(page.locator("#mapHitList")).toContainText("此點位未查到已收錄的禁限飛範圍");
  await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "half");
});
