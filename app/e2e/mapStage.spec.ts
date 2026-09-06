// 地圖是這個站最重要的內容(使用者 2026-09-06),版面要以它為主體。
// 這裡守的是「結構」不是「像素」:圖例與圖層開關必須在右欄 rail 裡、
// 而且必須是 #mapDetailPanel 的兄弟而不是子節點——後者會被 setHtml 清掉。
import { expect, test } from "@playwright/test";

import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";

test("圖例與圖層開關在右欄 rail 裡,而且不是詳情面板的子節點", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await expect(page.locator("#mapBoard > .map-side-rail > #mapDetailPanel")).toHaveCount(1);
  await expect(page.locator("#mapBoard > .map-side-rail > #mapLegend")).toHaveCount(1);
  await expect(page.locator("#mapBoard > .map-side-rail > #mapLayerToggles")).toHaveCount(1);
  // 放進 #mapDetailPanel 的話,點一下行政區就會被 setHtml 清掉
  await expect(page.locator("#mapDetailPanel #mapLegend")).toHaveCount(0);
  await expect(page.locator("#mapDetailPanel #mapLayerToggles")).toHaveCount(0);
});

test("地圖框是畫布欄的最後一塊,上方只剩標題、搜尋與控制列", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const classes = await page.evaluate(() => {
    const panel = document.querySelector("#mapBoard .map-canvas-panel");
    if (!panel) return [];
    return Array.from(panel.children).map((el) => el.id || el.className.split(" ")[0]);
  });
  expect(classes.length).toBeGreaterThan(0);
  // 取的是 el.id || className,地圖框有 id,所以這裡比的是 id 不是 class
  expect(classes[classes.length - 1]).toBe("mapFrame");
  expect(classes).not.toContain("mapLegend");
  expect(classes).not.toContain("mapLayerToggles");
});

test("詳情面板被重繪之後,圖例與圖層開關仍在", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.evaluate(() => {
    const panel = document.getElementById("mapDetailPanel");
    if (panel) panel.innerHTML = "<p>重繪</p>";
  });
  await expect(page.locator("#mapLegend")).toBeAttached();
  await expect(page.locator("#mapLayerToggles")).toBeAttached();
});

// 這三條守的就是「用 #mapBoard 提高特異度」會踩到的坑:它會蓋掉 @media 內用
// class 寫的單欄與直式比例規則。實測踩過一次——1024px 地圖從 940 縮到 582、
// 375px 被壓成 52x612,而當時全套 E2E 仍然全綠(既有測試只驗高度不驗寬度)。
for (const [width, height] of [
  [1440, 900],
  [1024, 800],
  [375, 812],
] as const) {
  test(`${width}px:地圖至少佔版面主體,且無水平溢出`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const m = await page.evaluate(() => {
      const map = document.querySelector("#map")?.getBoundingClientRect();
      const board = document.querySelector("#mapBoard")?.getBoundingClientRect();
      return {
        mapW: map?.width ?? 0,
        mapH: map?.height ?? 0,
        boardW: board?.width ?? 0,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(m.overflow, "整頁不得有水平捲軸").toBe(false);
    // 地圖寬度至少要吃到整塊 board 的一半以上(改前 1920 下只有 61%)
    expect(m.mapW / m.boardW, `map ${m.mapW} / board ${m.boardW}`).toBeGreaterThan(0.5);
    expect(m.mapH, `地圖高度 ${m.mapH}`).toBeGreaterThanOrEqual(380);
  });
}

test("寬螢幕:地圖區塊比其他區塊寬(full-bleed),窄螢幕則與其他區塊齊寬", async ({ page }) => {
  await installMapMocks(page);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  await waitForAppReady(page);
  const wide = await page.evaluate(() => ({
    mapSection: document.querySelector("#taichung-map")?.getBoundingClientRect().width ?? 0,
    other: document.querySelector("#risk-checker")?.getBoundingClientRect().width ?? 0,
    overflow: document.documentElement.scrollWidth > window.innerWidth,
  }));
  expect(wide.mapSection, `地圖 ${wide.mapSection} / 其他 ${wide.other}`).toBeGreaterThan(wide.other);
  expect(wide.overflow).toBe(false);

  // ≤1180px 不套 full-bleed:上一次把版面規則掛在 id 上,連帶蓋掉 @media 內用 class
  // 寫的窄螢幕規則,375px 的地圖被壓成 52x612。這裡守著「窄螢幕與其他區塊齊寬」。
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await waitForAppReady(page);
  const narrow = await page.evaluate(() => ({
    mapSection: document.querySelector("#taichung-map")?.getBoundingClientRect().width ?? 0,
    other: document.querySelector("#risk-checker")?.getBoundingClientRect().width ?? 0,
    overflow: document.documentElement.scrollWidth > window.innerWidth,
  }));
  expect(narrow.mapSection).toBe(narrow.other);
  expect(narrow.overflow).toBe(false);
});

// 2026-09-06 使用者回報:民航局黃區的詳情面板文字互相重疊。原因是 .map-detail-panel
// 是 display: grid 且帶 max-height(sticky 面板不能超過視窗),grid 容器有了確定的
// 高度上限之後,Chromium 會把 auto 列壓到裝得下的大小,內容更高的列不會長高,
// 文字就溢出蓋到下一列。守門的方式是直接量:任何兩個相鄰子元素都不得重疊。
test("詳情面板:長內容不得溢出蓋到下一列(民航局黃區的 22 個行政區)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  // 一定要選到那筆長內容的。用 index 選會挑到短的,測試就會在沒修的情況下也通過
  // (第一版就是這樣寫的,變異測試當場抓到)。
  const value = await page.evaluate(() => {
    const opt = Array.from(document.querySelectorAll("#mapZoneSelect option")).find((o) =>
      o.textContent?.includes("200呎"),
    );
    return opt instanceof HTMLOptionElement ? opt.value : null;
  });
  expect(value, "找不到民航局黃區那筆場域").not.toBeNull();
  await page.selectOption("#mapZoneSelect", value as string);
  await page.waitForTimeout(400);
  // 自我檢查:確認真的渲染出多行內容,否則這條守門會是空的
  await expect(page.locator("#mapDetailPanel")).toContainText("龍井區");

  const result = await page.evaluate(() => {
    const panel = document.getElementById("mapDetailPanel");
    if (!panel) return { overlaps: ["找不到面板"], count: 0 };
    const kids = Array.from(panel.children);
    const overlaps: string[] = [];
    for (let i = 0; i < kids.length - 1; i += 1) {
      const a = kids[i].getBoundingClientRect();
      const b = kids[i + 1].getBoundingClientRect();
      // scrollHeight 比 height 大代表內容溢出了自己的盒子
      const spill = kids[i].scrollHeight - Math.round(a.height);
      if (a.bottom > b.top + 0.5 || spill > 2) {
        overlaps.push(`${i}:${kids[i].tagName}.${kids[i].className} 溢出 ${spill}px`);
      }
    }
    return { overlaps, count: kids.length };
  });
  expect(result.count).toBeGreaterThan(0);
  expect(result.overlaps, JSON.stringify(result.overlaps)).toEqual([]);
});
