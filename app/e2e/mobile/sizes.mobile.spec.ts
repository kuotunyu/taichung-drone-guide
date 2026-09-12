// 計畫 25 Task 4(02 文件 W06 / T01、T02、T05):三個指定直向尺寸都要過「頁首單列 + 選單六入口」
// 與「點圖後抽屜半開」。375×667 與 430×932 用 setViewportSize 在 mobile project 內量,不另外開一個
// project——整套 mobile 再複製一遍要多花一倍時間,而這兩個尺寸要驗的是版面公式,不是所有行為。
//
// 改前(正式站 d92b2a4 的 build,2026-09-12 實測):三個尺寸都已經通過;這裡把它釘住,
// 以後改 header 或抽屜高度公式時大尺寸不會悄悄破掉(01 文件的 F01/F02 就是在大尺寸上被判未通過)。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

const NAV_LINKS = ["地圖", "風險檢查", "法規", "Checklist", "測驗", "資料表"];
const SIZES: [number, number][] = [
  [375, 667],
  [390, 844],
  [430, 932],
];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 90_000 });

for (const [width, height] of SIZES) {
  test(`${width}×${height}:頁首單列 56、選單六入口都在畫面內、Escape 關閉回到選單鈕`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);

    const header = (await page.locator(".site-header").boundingBox())!;
    expect(Math.round(header.height), "頁首高").toBe(56);
    const toggle = (await page.locator("#navToggle").boundingBox())!;
    expect(Math.round(toggle.height), "選單鈕高").toBeGreaterThanOrEqual(44);
    expect(Math.round(toggle.x + toggle.width), "選單鈕在畫面內").toBeLessThanOrEqual(width);
    await expect(page.locator("#siteNav")).toBeHidden();

    await page.locator("#navToggle").tap();
    await expect(page.locator("#navToggle")).toHaveAttribute("aria-expanded", "true");
    const links = page.locator("#siteNav a");
    await expect(links).toHaveCount(NAV_LINKS.length);
    for (let i = 0; i < NAV_LINKS.length; i += 1) {
      const link = links.nth(i);
      await expect(link).toHaveText(NAV_LINKS[i]!);
      const box = (await link.boundingBox())!;
      expect(Math.round(box.height), `${NAV_LINKS[i]} 高`).toBeGreaterThanOrEqual(44);
      expect(Math.round(box.x + box.width), `${NAV_LINKS[i]} 右緣`).toBeLessThanOrEqual(width);
      expect(Math.round(box.y + box.height), `${NAV_LINKS[i]} 下緣`).toBeLessThanOrEqual(height);
    }
    const metrics = await measureHorizontalOverflow(page);
    expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);

    await page.locator("#siteNav a").first().press("Escape");
    await expect(page.locator("#navToggle")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#navToggle")).toBeFocused();
  });

  test(`${width}×${height}:點圖後 half 佔 40–55%,工具列下方仍有 ≥240px 可操作的地圖`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const sheet = page.locator("#mapDetailPanel");
    await expect(sheet).toHaveAttribute("data-sheet-state", "peek");

    // 市界內、沒有公告場域的一點:不依賴圖層畫好(幾何查詢走 core/pointQuery.ts)
    await page.evaluate(() => {
      (window as unknown as { __taichungMap: { jumpTo(o: unknown): void } }).__taichungMap.jumpTo({
        center: [121.0, 24.2],
        zoom: 13,
      });
    });
    await page.waitForFunction(
      () => !(window as unknown as { __taichungMap: { isMoving(): boolean } }).__taichungMap.isMoving(),
    );
    const canvas = (await page.locator("#map canvas").boundingBox())!;
    await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height * 0.3);

    await expect(sheet).toHaveAttribute("data-sheet-state", "half");
    const box = (await sheet.boundingBox())!;
    const ratio = box.height / height;
    expect(ratio, `抽屜佔畫面比例(${Math.round(box.height)} / ${height})`).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(0.55);
    const toolbar = (await page.locator(".map-toolbar").boundingBox())!;
    const operable = box.y - (toolbar.y + toolbar.height);
    expect(Math.round(operable), "工具列下緣到抽屜上緣").toBeGreaterThanOrEqual(240);
  });
}
