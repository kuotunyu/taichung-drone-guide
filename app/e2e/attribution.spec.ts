// 計畫 23 Task 4:桌機的地圖署名不變(規則 20:同一個行為的另一個入口)。窄版的「不傳行政區界、
// 5 秒 / 互動後收合」只在 createMapEngine({ narrow: true }) 掛,1280 這裡要看到它沒掛。
import { expect, test } from "@playwright/test";
import { installMapMocks, MINIMAL_STYLE, waitForAppReady } from "./helpers/mocks.ts";

const PAYLOAD_MARKER = "maplibreAttributionPayload";

test("1280:署名含行政區界與底圖署名、載入 5 秒後仍展開;MapLibre 鈕中文名;頁尾含授權字樣", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const attrib = page.locator(".maplibregl-ctrl-attrib");
  await expect(attrib).toHaveClass(/maplibregl-compact-show/);
  const inner = attrib.locator(".maplibregl-ctrl-attrib-inner");
  await expect(inner).toContainText("行政區界 © 內政部國土測繪中心(政府資料開放授權第1版)");
  await expect(inner).toContainText("OpenStreetMap");

  await page.waitForTimeout(5_500);
  await expect(attrib, "桌機不掛 5 秒收合").toHaveClass(/maplibregl-compact-show/);

  await expect(page.locator(".maplibregl-ctrl-zoom-in")).toHaveAccessibleName("放大地圖");
  await expect(page.locator(".maplibregl-ctrl-zoom-out")).toHaveAccessibleName("縮小地圖");
  await expect(attrib.locator(".maplibregl-ctrl-attrib-button")).toHaveAccessibleName("顯示地圖資料來源");
  await expect(page.locator("#sourceList a", { hasText: "內政部國土測繪中心" })).toContainText("政府資料開放授權第1版");
});

test("第三方署名保留安全連結，並移除相鄰事件屬性而不執行內容", async ({ page }) => {
  const style = structuredClone(MINIMAL_STYLE);
  style.sources["e2e-attrib"].attribution = [
    '<a data-safe-attribution href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
    `<details open onload="document.documentElement.dataset.${PAYLOAD_MARKER}='loaded'" ontoggle="document.documentElement.dataset.${PAYLOAD_MARKER}='toggled'"><summary>來源細節</summary></details>`,
  ].join("");

  await installMapMocks(page, style);
  await page.goto("/");
  await waitForAppReady(page);

  const inner = page.locator(".maplibregl-ctrl-attrib-inner");
  await expect(inner.locator("[data-safe-attribution]")).toHaveAttribute(
    "href",
    "https://www.openstreetmap.org/copyright",
  );
  const details = inner.locator("details");
  await expect(details).not.toHaveAttribute("onload");
  await expect(details).not.toHaveAttribute("ontoggle");
  await expect
    .poll(() => page.evaluate((marker) => document.documentElement.dataset[marker] ?? null, PAYLOAD_MARKER))
    .toBeNull();
});
