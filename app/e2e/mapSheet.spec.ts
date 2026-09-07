// 側欄 / 抽屜的可用性契約(規格 §4.2、§8、§12):
// 桌機——body 是唯一會捲的區域,超出時有捲動提示,foot 永遠在視窗內。
// 手機——抽屜收合 132px 露出標題與第一項,點 head 或把手展開到 ≥60vh,再點收回;首屏地圖 ≥500px。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

async function selectYellowZone(page: import("@playwright/test").Page) {
  const value = await page.evaluate(() => {
    const opt = Array.from(document.querySelectorAll("#mapZoneSelect option")).find((o) =>
      o.textContent?.includes("200呎"),
    );
    return opt instanceof HTMLOptionElement ? opt.value : null;
  });
  expect(value).not.toBeNull();
  // 窄螢幕時場域下拉被搬進「⋯」選單(規格 §8),要先展開才點得到
  if (!(await page.locator("#mapZoneSelect").isVisible())) {
    await page.locator(".map-toolbar__more > summary").click();
  }
  await page.selectOption("#mapZoneSelect", value as string);
  await expect(page.locator("#mapHitList")).toContainText("龍井區");
}

test("桌機:黃區內容超出 body 時出現底緣捲動提示;捲到底後換成上緣提示;foot 一直在視窗內", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await selectYellowZone(page);
  // 把官方原文與罰則原文都展開,確保內容真的超出
  await page.evaluate(() =>
    document.querySelectorAll<HTMLDetailsElement>("#mapHitList details").forEach((d) => (d.open = true)),
  );
  const sheet = page.locator("#mapDetailPanel");
  const body = page.locator("#mapSheetBody");
  await body.evaluate((el) => el.dispatchEvent(new Event("scroll")));
  const overflowing = await body.evaluate((el) => el.scrollHeight > el.clientHeight + 1);
  expect(overflowing, "測試前提:內容要超出 body").toBe(true);
  await expect(sheet).toHaveClass(/can-scroll-down/);
  await expect(sheet).not.toHaveClass(/is-scrolled-top/);
  await body.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event("scroll"));
  });
  await expect(sheet).toHaveClass(/is-scrolled-top/);
  await expect(sheet).not.toHaveClass(/can-scroll-down/);
  const foot = await page.locator("#mapDetailPanel > .map-sheet__foot").boundingBox();
  expect(foot!.y + foot!.height).toBeLessThanOrEqual(800);
});

test.describe("手機 375x812", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("抽屜停在底部、收合 ≤140px、露出標題與第一項;點把手展開 ≥60vh、再點 head 收回", async ({ page }) => {
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    await selectYellowZone(page);
    const sheet = page.locator("#mapDetailPanel");
    const toggle = page.locator("#mapSheetToggle");
    const box = await sheet.boundingBox();
    expect(box!.y + box!.height, "貼著視窗底").toBeCloseTo(812, 0);
    expect(box!.height, "收合高").toBeLessThanOrEqual(140);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#mapHitList details.hit").first().locator("> summary")).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect
      .poll(async () => (await sheet.boundingBox())!.height)
      .toBeGreaterThanOrEqual(812 * 0.6);

    await page.locator("#mapSheetTitle").click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  test("首屏:地圖可見高度 ≥ 500,工具列與圖層鈕都看得到、不被抽屜蓋住", async ({ page }) => {
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const m = await page.evaluate(() => {
      const map = document.querySelector("#map")!.getBoundingClientRect();
      const sheet = document.querySelector("#mapDetailPanel")!.getBoundingClientRect();
      const layers = document.querySelector("#mapLayersPopover")!.getBoundingClientRect();
      const toolbar = document.querySelector(".map-toolbar")!.getBoundingClientRect();
      return {
        visible: Math.min(map.bottom, sheet.top) - Math.max(map.top, 0),
        layersBottom: layers.bottom,
        sheetTop: sheet.top,
        toolbarTop: toolbar.top,
        mapTop: map.top,
      };
    });
    expect(m.visible).toBeGreaterThanOrEqual(500);
    expect(m.layersBottom).toBeLessThanOrEqual(m.sheetTop);
    expect(m.toolbarTop).toBeGreaterThanOrEqual(m.mapTop);
  });
});
