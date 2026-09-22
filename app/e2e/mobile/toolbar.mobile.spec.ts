// 計畫 23 Task 3(規格 S2):手機的工具列與抽屜控制項。
// 改前(正式站 375×812,2026-09-11):搜尋框 257×30、「⋯」30×30、GPS 30×30、圖層鈕 58×36、縮放鈕 29×29、
// 「帶入風險檢查器」91×20(文字連結);「⋯」按 Escape 不關;812×375 橫向時「⋯」選單被舞台裁掉,「重設視角」點不到。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

async function size(page: import("@playwright/test").Page, selector: string): Promise<[number, number]> {
  const b = await page.locator(selector).first().boundingBox();
  expect(b, selector + " 找不到").not.toBeNull();
  return [Math.round(b!.width), Math.round(b!.height)];
}

test("工具列與地圖上的主要控制項都 ≥44:搜尋框、搜尋鈕、⋯、定位、圖層鈕、縮放 +/−", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  expect((await size(page, "#mapSearchInput"))[1], "搜尋框高").toBeGreaterThanOrEqual(44);
  for (const sel of ["#mapSearchSubmit", ".map-toolbar__more > summary", "#gpsLocateButton", ".maplibregl-ctrl-zoom-in", ".maplibregl-ctrl-zoom-out"]) {
    const [w, h] = await size(page, sel);
    expect(w, sel + " 寬").toBeGreaterThanOrEqual(44);
    expect(h, sel + " 高").toBeGreaterThanOrEqual(44);
  }
  expect((await size(page, "#mapLayersPopover > summary"))[1], "圖層鈕高").toBeGreaterThanOrEqual(44);
  // 搜尋框字級 ≥16:iOS Safari 聚焦時才不會自動放大整頁(改前 17.1px,這條守住它)
  const fontSize = await page.locator("#mapSearchInput").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
  expect((await measureHorizontalOverflow(page)).wide).toEqual([]);
});

test("「⋯」:下拉搬進選單裡(不是藏掉)、有「教學標記等級」標籤;Escape 關閉且焦點回 summary", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const more = page.locator(".map-toolbar__more");
  await expect(more.locator("> summary")).toHaveAccessibleName(/更多地圖工具/);
  await more.locator("> summary").tap();
  await expect(more).toHaveAttribute("open", "");
  await expect(page.locator(".map-toolbar__menu #mapZoneSelect")).toBeVisible();
  await page.locator("#mapTeachingTools > summary").tap();
  await expect(page.locator(".map-toolbar__menu #mapLevelFilter > .map-filter-group__label")).toHaveText("教學標記等級");
  // 群組裡還有一顆「風險」子標籤(buildLevelFilterButtonsHtml),桌機藏著、手機也不該冒出來變成兩行標題
  await expect(page.locator(".map-toolbar__menu #mapLevelFilter > span:not(.map-filter-group__label)")).toBeHidden();
  expect((await size(page, ".map-toolbar__menu #mapZoneSelect"))[1], "選單裡的下拉高").toBeGreaterThanOrEqual(44);

  await page.locator("#mapResetView").focus();
  await page.keyboard.press("Escape");
  await expect(more).not.toHaveAttribute("open", "");
  await expect(more.locator("> summary")).toBeFocused();
});

test("812×375 橫向:「⋯」打開後能捲到最後一項「重設視角」並點到", async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator(".map-toolbar__more > summary").tap();
  const reset = page.locator("#mapResetView");
  await reset.scrollIntoViewIfNeeded();
  const b = (await reset.boundingBox())!;
  expect(b.y + b.height, "最後一項在視窗內").toBeLessThanOrEqual(375);
  // tap 會檢查命中目標:第一版選單被抽屜(同 z-index、DOM 在後)蓋住,「在視窗內」過了 tap 卻被 #mapDetailPanel 攔下
  await reset.tap();
  expect((await measureHorizontalOverflow(page)).wide).toEqual([]);
});

test("812×375 橫向:圖層面板留在舞台內(不撐出頁首),說明行仍看得到", async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#mapLayersPopover > summary").tap();
  const header = (await page.locator(".site-header").boundingBox())!;
  const panel = (await page.locator(".map-layers__panel").boundingBox())!;
  // 改前(60vh 上限)面板頂在 y=-44,頭兩列被頁首蓋住
  expect(panel.y, "面板頂在頁首之下").toBeGreaterThanOrEqual(header.y + header.height);
  await expect(page.locator(".map-layers__note")).toBeInViewport();
});

test("圖層面板:第一行說明「只影響地圖顯示」;開關列 ≥44 高;字串不含准駁用語", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#mapLayersPopover > summary").tap();
  const panel = page.locator(".map-layers__panel");
  await expect(panel.locator(".map-layers__note")).toHaveText("圖層開關只影響地圖顯示,不影響查詢比對。");
  expect((await size(page, "#mapLayerToggles label"))[1], "開關列高").toBeGreaterThanOrEqual(44);
  await expect(panel).not.toContainText(/可以飛|合法|安全通過/);
});

test("選場域後,抽屜裡的「帶入風險檢查器」是滿寬 ≥44 的按鈕;「官方原文」等 summary ≥24", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator(".map-toolbar__more > summary").tap();
  await page.locator("#mapZoneSelect").selectOption("中303");
  await page.keyboard.press("Escape");
  const apply = page.locator("#mapDetailPanel [data-apply-map-zone]").first();
  await expect(apply).toBeVisible();
  const [w, h] = await size(page, "#mapDetailPanel [data-apply-map-zone]");
  expect(h, "帶入鈕高").toBeGreaterThanOrEqual(44);
  const sheetWidth = (await page.locator("#mapDetailPanel").boundingBox())!.width;
  expect(w, "帶入鈕滿寬").toBeGreaterThanOrEqual(sheetWidth - 48);
  const source = page.locator("#mapHitList .hit__source > summary").first();
  if (await source.count()) expect((await size(page, "#mapHitList .hit__source > summary"))[1]).toBeGreaterThanOrEqual(24);
});

test("320×568:工具列三個控制項放得下,無頁面級水平溢出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const toolbar = (await page.locator(".map-toolbar").boundingBox())!;
  const gps = (await page.locator("#gpsLocateButton").boundingBox())!;
  expect(gps.x + gps.width, "定位鈕右緣在工具列內").toBeLessThanOrEqual(toolbar.x + toolbar.width + 1);
  expect((await measureHorizontalOverflow(page)).wide).toEqual([]);
});

// 計畫 27 Task 2(review 第二輪 N02,驗收 A05 / A06)。改前(390×844):全部 49×30 | 極高 49×30 | 高 33×30 |
// 中 33×30 | 全臺中 64×30 | 海線 / 都會 / 山城 / 和平 49×30,相鄰只隔 2px。計畫 23 的 ≤820 規則 (0,1,1) 輸給
// 基礎規則 (0,2,1),篩選鈕一直沒拿到 44;「3D 地形 / 重設視角」不在群組裡才有 44。
test("A05 「⋯」內的等級與區域篩選鈕:每顆 ≥44×44、相鄰不重疊,tap 後有選取回饋", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator(".map-toolbar__more > summary").tap();
  await page.locator("#mapTeachingTools > summary").tap();
  const buttons = page.locator("#mapLevelFilter button, #mapViewFilter button");
  await expect(buttons).toHaveCount(9);
  const boxes = await buttons.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent!.trim(), x: r.left, y: r.top, w: r.width, h: r.height };
    }),
  );
  for (const b of boxes) {
    expect(Math.round(b.w), `「${b.text}」寬`).toBeGreaterThanOrEqual(44);
    expect(Math.round(b.h), `「${b.text}」高`).toBeGreaterThanOrEqual(44);
  }
  // 相鄰不重疊:任兩顆的矩形沒有交集(留 1px 容差給次像素)
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlap = a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
      expect(overlap, `「${a.text}」與「${b.text}」重疊`).toBe(false);
    }
  }
  // 選取回饋:區域鈕用 aria-pressed(viewControls.ts),等級鈕用 .active
  await page.locator('#mapViewFilter button[data-map-view="coast"]').tap();
  await expect(page.locator('#mapViewFilter button[data-map-view="coast"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#mapLevelFilter button").nth(2).tap();
  await expect(page.locator("#mapLevelFilter button").nth(2)).toHaveClass(/active/);
});

test("A06 375×667:篩選鈕放大後面板變長,仍捲得到最後一顆與「重設視角」並 tap 得到", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator(".map-toolbar__more > summary").tap();
  await page.locator("#mapTeachingTools > summary").tap();
  const last = page.locator("#mapViewFilter button").last();
  await last.scrollIntoViewIfNeeded();
  await last.tap();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  const reset = page.locator("#mapResetView");
  await reset.scrollIntoViewIfNeeded();
  await expect(reset).toBeInViewport();
  await reset.tap(); // tap 會做命中檢查(規則 22):被裁掉或被抽屜蓋住會直接失敗
  // 文字沒被裁切:每顆鈕的捲動寬度不大於可見寬度
  const clipped = await page.locator("#mapLevelFilter button, #mapViewFilter button").evaluateAll((els) =>
    els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent!.trim()),
  );
  expect(clipped, "文字被裁切的鈕").toEqual([]);
});
