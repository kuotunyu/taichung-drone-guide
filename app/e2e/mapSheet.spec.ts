// 側欄 / 抽屜的可用性契約(規格 §4.2、§8、§12;計畫 23 規格 S4):
// 桌機——body 是唯一會捲的區域,超出時有捲動提示,foot 永遠在視窗內。
// 手機——抽屜三態:peek 132px 露出標題與第一項;查到結果自動 half(上半地圖 ≥240 可操作);
// 「完整結果」→ full(蓋滿舞台,foot 才出現);點 head 或「收合結果」→ peek 且內容 inert;首屏地圖 ≥500px。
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

  // 計畫 23(規格變更,02 文件 A04):原本「點把手展開 ≥60vh、再點 head 收回」的二態改成三態與兩顆具名鈕。
  // 「peek ≤140 且露出第一項」那半保留。
  test("抽屜三態:載入 peek;選場域自動 half(具名鈕);「完整結果」→ full 含 foot;點標題 → peek 且內容 inert", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const sheet = page.locator("#mapDetailPanel");
    const toggle = page.locator("#mapSheetToggle");
    const size = page.locator("#mapSheetSize");
    const height = async () => (await sheet.boundingBox())!.height;

    await expect(sheet).toHaveAttribute("data-sheet-state", "peek");
    let box = (await sheet.boundingBox())!;
    expect(box.y + box.height, "貼著視窗底").toBeCloseTo(812, 0);
    expect(box.height, "peek 高").toBeLessThanOrEqual(140);
    await expect(size).toBeHidden();

    await selectYellowZone(page);
    // half = clamp(132, 812 − 56 − 76 − 240 = 440, 0.45 × 812 = 365.4) = 365.4
    await expect(sheet).toHaveAttribute("data-sheet-state", "half");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveText(/收合結果/);
    await expect(size).toBeVisible();
    await expect(size).toHaveText("完整結果");
    await expect.poll(height).toBeGreaterThanOrEqual(361);
    expect(await height()).toBeLessThanOrEqual(369);
    box = (await sheet.boundingBox())!;
    await expect(page.locator("#mapHitList details.hit").first().locator("> summary")).toBeInViewport();
    const layers = (await page.locator("#mapLayersPopover > summary").boundingBox())!;
    expect(layers.y + layers.height, "圖層鈕跟著抽屜上緣").toBeLessThanOrEqual(box.y + 1);
    await expect(page.locator(".maplibregl-ctrl-zoom-in")).toBeVisible();
    expect(box.y - 120, "上半地圖可操作高(工具列下緣 120 到抽屜上緣)").toBeGreaterThanOrEqual(240);

    await size.click();
    await expect(sheet).toHaveAttribute("data-sheet-state", "full");
    await expect.poll(height).toBeGreaterThanOrEqual(812 * 0.85);
    await expect(page.locator("#mapDetailPanel > .map-sheet__foot")).toBeVisible();
    await expect(size).toHaveText("縮小結果");
    await expect(page.locator("#mapLayersPopover")).toBeHidden();
    await expect(page.locator(".map-toolbar")).toBeHidden();

    await page.locator("#mapSheetTitle").click();
    await expect(sheet).toHaveAttribute("data-sheet-state", "peek");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveText(/展開結果/);
    await expect(size).toBeHidden();
    await expect.poll(height).toBeLessThanOrEqual(140);
    expect(await page.locator("#mapSheetBody").evaluate((el) => (el as HTMLElement).inert), "peek 內容 inert").toBe(true);
    await expect(page.locator("#mapHitList details.hit").first().locator("> summary"), "peek 仍露出第一項").toBeVisible();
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

// 計畫 24 Task 4(R2-P3-11 結案):只選到行政區時,body 第一行的 <h3> 與 head 的標題是同一個字串。
// 計畫 23 只在 ≤820 藏起來(那一輪的原則是桌機零變化),桌機那一份記成 R2-P3-11;現在兩邊都收掉。
test("桌機:只選到行政區時,body 不再重複印一次行政區名", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.selectOption("#districtSelect", "沙鹿區").catch(() => undefined);
  // 沒有行政區下拉就走地圖:點一個只會命中行政區的點(與手機那條同一個座標)
  if ((await page.locator("#mapHitList .hit__district-title").count()) === 0) {
    await page.evaluate(() => {
      (window as unknown as { __taichungMap: { jumpTo(o: unknown): void } }).__taichungMap.jumpTo({
        center: [120.72, 24.05],
        zoom: 13,
      });
    });
    await page.waitForFunction(
      () => !(window as unknown as { __taichungMap: { isMoving(): boolean } }).__taichungMap.isMoving(),
    );
    const canvas = (await page.locator("#map canvas").boundingBox())!;
    await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  }
  const duplicate = page.locator("#mapHitList .hit__district-title");
  await expect(duplicate).toHaveCount(1);
  await expect(duplicate, "桌機也藏起來(R2-P3-11)").toBeHidden();
});
