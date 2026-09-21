// 工具列(規格 §7):搜尋結果是搜尋框正下方的下拉、Esc 收起;視角在「⋯」選單裡且 DOM 常駐;
// 圖層浮窗預設收合、開合狀態跨 reload 持久。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { selectToolbarZone } from "./helpers/toolbar.ts";

test("搜尋下拉出現在搜尋框正下方,Esc 收起", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#mapSearchInput").fill("大");
  await page.locator("#mapSearchInput").press("Enter");
  const dropdown = page.locator("#mapSearchResults");
  await expect(dropdown.locator("button[data-search-result-index]").first()).toBeVisible();
  const [input, list] = await Promise.all([
    page.locator("#mapSearchInput").boundingBox(),
    dropdown.boundingBox(),
  ]);
  expect(list!.y, "下拉在輸入框下面").toBeGreaterThanOrEqual(input!.y + input!.height);
  expect(Math.abs(list!.x - input!.x), "下拉與輸入框左緣對齊(±8px)").toBeLessThanOrEqual(8);
  await page.locator("#mapSearchInput").press("Escape");
  await expect(dropdown).toBeEmpty();
});

test("「⋯」選單裡有 5 個視角按鈕(DOM 常駐),點「海線」會標成 active", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expect(page.locator("#mapViewFilter [data-map-view]")).toHaveCount(5);
  await page.locator(".map-toolbar__more > summary").click();
  await page.locator('#mapViewFilter [data-map-view="coast"]').click();
  await expect(page.locator('#mapViewFilter [data-map-view="coast"]')).toHaveAttribute("aria-pressed", "true");
});

test("圖層浮窗:預設收合;打開後 reload 仍是開的;圖例與四個開關都在裡面", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const popover = page.locator("#mapLayersPopover");
  await expect(popover).not.toHaveAttribute("open", "");
  await page.locator("#mapLayersPopover > summary").click();
  await expect(popover).toHaveAttribute("open", "");
  await expect(page.locator("#mapLayerToggles input")).toHaveCount(4);
  await expect(page.locator("#mapLegend li").first()).toBeVisible();
  // 計畫 23(02 文件 A04):面板第一行說開關只影響繪製——幾何比對不看圖層(計畫 21),使用者要知道
  await expect(page.locator(".map-layers__note")).toHaveText("圖層開關只影響地圖顯示,不影響查詢比對。");
  await page.reload();
  await waitForAppReady(page);
  await expect(page.locator("#mapLayersPopover")).toHaveAttribute("open", "");
});

test("工具列裡沒有任何控制項比 bar 高;下拉的 placeholder 不截字", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const barMetrics = await page.evaluate(() => {
    const bar = document.querySelector(".map-toolbar")!;
    const visible = Array.from(bar.children).filter((element) => getComputedStyle(element).display !== "none");
    return {
      barH: bar.getBoundingClientRect().height,
      tallest: Math.max(...visible.map((element) => element.getBoundingClientRect().height)),
    };
  });
  await page.locator(".map-toolbar__more > summary").click();
  const m = await page.evaluate(() => {
    const sel = document.getElementById("mapZoneSelect") as HTMLSelectElement;
    const c = document.createElement("canvas").getContext("2d")!;
    c.font = getComputedStyle(sel).font;
    const textW = c.measureText(sel.options[0]!.text).width;
    const cs = getComputedStyle(sel);
    const inner = sel.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return { textW, inner, appearance: cs.appearance, border: cs.borderTopWidth };
  });
  expect(barMetrics.tallest, "沒有控制項高過 bar").toBeLessThanOrEqual(barMetrics.barH);
  expect(m.textW, "placeholder 放得下").toBeLessThanOrEqual(m.inner);
  expect(m.appearance).toBe("none");
  expect(m.border).toBe("0px");
});

// 2026-09-08:使用者在正式站截圖回報搜尋框的 placeholder 被切成「搜尋地標、行政區或」。
// 上面那條在預設的 1280 下量,而 1280 剛好塞得下(可用 202px、需要 198px,只差 4px),
// 所以它一路綠燈卻擋不住這個問題。這條專門量會出事的那三個寬度。
for (const width of [1366, 1281, 1280, 1180, 1024, 900]) {
  test(width + "px:搜尋框的 placeholder 不截字,工具列仍是單列", async ({ page }) => {
    await page.setViewportSize({ width, height: 880 });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);

    const m = await page.evaluate(() => {
      const bar = document.querySelector(".map-toolbar")!;
      const input = document.querySelector(".map-toolbar__search input") as HTMLInputElement;
      const cs = getComputedStyle(input);
      const c = document.createElement("canvas").getContext("2d")!;
      c.font = cs.font;
      const barRect = bar.getBoundingClientRect();
      const kids = Array.from(bar.children).filter((e) => getComputedStyle(e).display !== "none");
      const rects = kids.map((element) => element.getBoundingClientRect()).sort((a, b) => a.left - b.left);
      return {
        need: c.measureText(input.placeholder).width,
        avail: input.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
        barH: bar.getBoundingClientRect().height,
        flexWrap: getComputedStyle(bar).flexWrap,
        insideBar: rects.every((rect) => rect.top >= barRect.top && rect.bottom <= barRect.bottom),
        noOverlap: rects.every((rect, index) => index === 0 || rect.left >= rects[index - 1]!.right),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    expect(m.need, "placeholder 放得下").toBeLessThanOrEqual(m.avail);
    expect(m.flexWrap, "工具列不折行").toBe("nowrap");
    expect(m.insideBar, "可見控制項都在工具列垂直邊界內").toBe(true);
    expect(m.noOverlap, "可見控制項沒有水平重疊").toBe(true);
    expect(m.barH, "工具列保持 52px").toBe(52);
    expect(m.overflow, "沒有水平溢出").toBe(false);
  });
}

test("1367px:official dropdown stays inline without clipping, and toolbar helper preserves a closed More menu", async ({ page }) => {
  await page.setViewportSize({ width: 1367, height: 880 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expect(page.locator(".map-toolbar > #mapZoneSelect")).toBeVisible();
  const fit = await page.locator("#mapZoneSelect").evaluate((select: HTMLSelectElement) => {
    const context = document.createElement("canvas").getContext("2d")!;
    const style = getComputedStyle(select);
    context.font = style.font;
    return {
      need: context.measureText(select.options[0]!.text).width,
      avail: select.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    };
  });
  const levelLayout = await page.evaluate(() => {
    const label = document.querySelector("#mapLevelFilter > .map-filter-group__label")!.getBoundingClientRect();
    const firstButton = document.querySelector("#mapLevelFilter [data-map-level]")!.getBoundingClientRect();
    return { labelBottom: label.bottom, firstButtonTop: firstButton.top };
  });
  expect(fit.need, "official placeholder fits immediately above compact breakpoint").toBeLessThanOrEqual(fit.avail);
  expect(levelLayout.labelBottom, "inline teaching label stays above the level buttons").toBeLessThanOrEqual(levelLayout.firstButtonTop);
  await selectToolbarZone(page, "中1");
  await expect(page.locator(".map-toolbar__more")).not.toHaveAttribute("open", "");
});

test("1280px:compact More menu shows the teaching-level label and all four buttons within its bounds", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 880 });
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator(".map-toolbar__more > summary").click();
  const metrics = await page.evaluate(() => {
    const menu = document.querySelector(".map-toolbar__menu")!.getBoundingClientRect();
    const label = document.querySelector("#mapLevelFilter > .map-filter-group__label")!;
    const buttons = Array.from(document.querySelectorAll<HTMLElement>("#mapLevelFilter [data-map-level]"));
    const inside = (rect: DOMRect) => rect.left >= menu.left && rect.right <= menu.right && rect.top >= menu.top && rect.bottom <= menu.bottom;
    return {
      labelVisible: getComputedStyle(label).display !== "none" && label.getBoundingClientRect().height > 0,
      labelText: label.textContent,
      buttonCount: buttons.length,
      allVisible: buttons.every((button) => getComputedStyle(button).display !== "none" && button.getBoundingClientRect().height > 0),
      allInside: inside(label.getBoundingClientRect()) && buttons.every((button) => inside(button.getBoundingClientRect())),
    };
  });
  expect(metrics.labelVisible).toBe(true);
  expect(metrics.labelText).toBe("教學標記等級");
  expect(metrics.buttonCount).toBe(4);
  expect(metrics.allVisible).toBe(true);
  expect(metrics.allInside).toBe(true);
});
