// 地圖是這個站最重要的內容(使用者 2026-09-06),計畫 18 起它是 header 底下視窗高度的舞台。
// 這裡守的是「結構」與「尺寸契約」,不是像素:側欄三段式且 head/foot 是固定子節點、
// 圖例在浮窗裡而不在側欄裡、地圖佔滿舞台、首屏地圖可見高度(規格 §12 的驗收指標)。
import { expect, test } from "@playwright/test";

import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { selectToolbarZone } from "./helpers/toolbar.ts";

test("側欄三段式:head / body / foot 是 #mapDetailPanel 的直接子節點,圖例與開關在浮窗裡", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await expect(page.locator("#mapDetailPanel > .map-sheet__head")).toHaveCount(1);
  await expect(page.locator("#mapDetailPanel > .map-sheet__body > #mapHitList")).toHaveCount(1);
  await expect(page.locator("#mapDetailPanel > .map-sheet__body > #gpsResult")).toHaveCount(1);
  await expect(page.locator("#mapDetailPanel > .map-sheet__foot > #mapDataStatus")).toHaveCount(1);
  await expect(page.locator("#mapLayersPopover #mapLegend")).toHaveCount(1);
  await expect(page.locator("#mapLayersPopover #mapLayerToggles")).toHaveCount(1);
  await expect(page.locator("#mapDetailPanel #mapLegend")).toHaveCount(0);
  // 免責只在 foot 出現一次(規格 §3 原則 4)
  await expect(page.locator("#mapDetailPanel .map-sheet__disclaimer")).toHaveCount(1);
});

test("選了場域之後 head / foot 仍在,資料狀態一行摘要含版次", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await selectToolbarZone(page, "中1");
  // 計畫 19:head 標題是地點,名稱在清單裡(中1 的 district 是西屯區,對交付資料查證過)
  await expect(page.locator("#mapSheetTitle")).toHaveText("西屯區");
  await expect(page.locator("#mapHitList")).toContainText("臺中國家歌劇院");
  await expect(page.locator("#mapDetailPanel > .map-sheet__foot")).toBeVisible();
  const manifest = await page.evaluate(
    async () => (await (await fetch("data/zones-manifest.json")).json()) as { announcementVersion: string },
  );
  await expect(page.locator("#mapDataStatus .map-sheet__status-line")).toContainText(manifest.announcementVersion);
});

// 「可見高度」= 使用者真的看得到的地圖,要扣掉蓋在上面的浮層。桌機側欄浮在右側、
// 不遮上下,所以不扣;手機的抽屜橫跨整個寬度、蓋住下半部,必須扣掉——第一版用
// `min(map.bottom, innerHeight)` 量,375 下算出 715 通過,而使用者實際只看得到 351。
//
// 375 的門檻在 Task 4 暫時放寬成 340(抽屜當時還是 45vh);Task 9 把抽屜改成收合 132px
// 之後提高到規格 §12 的驗收值 500。計畫 18 實測 812 - 97(header)- 132(抽屜)= 583;
// 計畫 23 頁首縮成一列 56 之後是 812 - 56 - 132 = 624。
for (const [width, height, minVisible] of [
  [1920, 1080, 900],
  [1440, 900, 700],
  [1024, 800, 600],
  [375, 812, 500],
] as const) {
  test(`${width}px:地圖佔滿舞台、首屏可見高度 ≥ ${minVisible}、無水平溢出`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const m = await page.evaluate(() => {
      const map = document.querySelector("#map")!.getBoundingClientRect();
      const stage = document.querySelector("#taichung-map")!.getBoundingClientRect();
      const header = document.querySelector(".site-header")!.getBoundingClientRect();
      const sheet = document.querySelector("#mapDetailPanel")!.getBoundingClientRect();
      // 抽屜(手機)橫跨整個舞台寬度時才遮住地圖;桌機側欄只佔右側一條,不遮
      const sheetCoversBottom = sheet.width >= stage.width * 0.9;
      const visibleTop = Math.max(map.top, 0);
      const visibleBottom = Math.min(map.bottom, window.innerHeight, sheetCoversBottom ? sheet.top : Infinity);
      return {
        mapW: map.width,
        mapH: map.height,
        stageW: stage.width,
        stageTop: stage.top,
        headerBottom: header.bottom,
        visible: Math.max(0, visibleBottom - visibleTop),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(m.overflow, "整頁不得有水平捲軸").toBe(false);
    expect(m.mapW, "地圖寬 = 舞台寬(鋪滿)").toBe(m.stageW);
    expect(m.stageW, "舞台寬 = 視窗寬(full-bleed,所有尺寸都是)").toBe(width);
    expect(Math.round(m.stageTop), "舞台緊貼 header 底下").toBe(Math.round(m.headerBottom));
    expect(m.visible, `首屏地圖可見高度 ${m.visible}`).toBeGreaterThanOrEqual(minVisible);
    expect(m.mapH).toBeGreaterThanOrEqual(380);
  });
}

test("寬螢幕:地圖舞台比其他區塊寬", async ({ page }) => {
  await installMapMocks(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  await waitForAppReady(page);
  const w = await page.evaluate(() => ({
    stage: document.querySelector("#taichung-map")!.getBoundingClientRect().width,
    other: document.querySelector("#risk-checker")!.getBoundingClientRect().width,
  }));
  expect(w.stage).toBeGreaterThan(w.other);
});

// 2026-09-06 使用者回報:民航局黃區的詳情面板文字互相重疊(22 個行政區那顆膠囊)。
// 舊修法是 grid-auto-rows;新側欄的 body 是普通的 block 流,這條守著「沒有任何元素
// 內容溢出自己的盒子」,而且 foot 必須在視窗內(規格 §12)。
test("側欄:黃區的長內容不重疊,foot 永遠在視窗內", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const value = await page.evaluate(() => {
    const opt = Array.from(document.querySelectorAll("#mapZoneSelect option")).find((o) =>
      o.textContent?.includes("200呎"),
    );
    return opt instanceof HTMLOptionElement ? opt.value : null;
  });
  expect(value, "找不到民航局黃區那筆場域").not.toBeNull();
  await selectToolbarZone(page, value as string);
  await expect(page.locator("#mapHitList")).toContainText("龍井區");
  const result = await page.evaluate(() => {
    const body = document.getElementById("mapHitList")!;
    const kids = Array.from(body.querySelectorAll<HTMLElement>("p, details, ul, button"));
    const overlaps: string[] = [];
    for (const el of kids) {
      const spill = el.scrollHeight - Math.round(el.getBoundingClientRect().height);
      if (spill > 2 && getComputedStyle(el).overflowY === "visible") {
        overlaps.push(`${el.tagName}.${el.className} 溢出 ${spill}px`);
      }
    }
    const foot = document.querySelector("#mapDetailPanel > .map-sheet__foot")!.getBoundingClientRect();
    return { count: kids.length, overlaps, footInViewport: foot.bottom <= window.innerHeight && foot.top >= 0 };
  });
  expect(result.count).toBeGreaterThan(0);
  expect(result.overlaps, JSON.stringify(result.overlaps)).toEqual([]);
  expect(result.footInViewport).toBe(true);
});
