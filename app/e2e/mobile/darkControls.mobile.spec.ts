// 計畫 23 Task 4(規格 S9):深色主題下的地圖控制項。改前:MapLibre 的縮放鈕、ⓘ 與署名框仍是白底黑字,
// 搜尋框 placeholder 是瀏覽器預設 #757575(對深色工具列約 4.2:1)。axe 對 canvas 上的元素算不出背景
// (a11y.spec.ts 因此 exclude #map),這裡用 computed style 算對比;縮放與 ⓘ 圖示是 background-image
// 的 SVG,只能截圖量像素。量到的數字寫在 test.info().annotations,commit 抄一次。
import { expect, test } from "@playwright/test";
import { contrastRatio, worstContrast } from "../helpers/contrast.ts";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";
import { samplePixels } from "../helpers/pixels.ts";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("深色:placeholder、⋯、定位、署名文字與連結對背景 ≥ 4.5;縮放與 ⓘ 圖示對按鈕底 ≥ 3(像素)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  const attrib = page.locator(".maplibregl-ctrl-attrib");
  await expect(attrib).toHaveClass(/maplibregl-compact-show/);
  await page.locator("#themeToggle").tap();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const colors = await page.evaluate(() => {
    const style = (el: Element, prop: string, pseudo?: string): string => getComputedStyle(el, pseudo).getPropertyValue(prop);
    const input = document.getElementById("mapSearchInput")!;
    const gps = document.getElementById("gpsLocateButton")!;
    const attribution = document.querySelector(".maplibregl-ctrl-attrib")!;
    return {
      placeholder: style(input, "color", "::placeholder"),
      toolbarBg: style(document.querySelector(".map-toolbar")!, "background-color"),
      more: style(document.querySelector(".map-toolbar__more > summary")!, "color"),
      gps: style(gps, "color"),
      gpsBg: style(gps, "background-color"),
      attribText: style(attribution.querySelector(".maplibregl-ctrl-attrib-inner")!, "color"),
      attribLink: style(attribution.querySelector("a")!, "color"),
      attribBg: style(attribution, "background-color"),
      groupBg: style(document.querySelector(".maplibregl-ctrl-group")!, "background-color"),
    };
  });
  const ratios = {
    placeholder: worstContrast(colors.placeholder, colors.toolbarBg),
    more: worstContrast(colors.more, colors.toolbarBg),
    gps: worstContrast(colors.gps, colors.gpsBg),
    attribText: worstContrast(colors.attribText, colors.attribBg),
    attribLink: worstContrast(colors.attribLink, colors.attribBg),
  };
  test.info().annotations.push({ type: "contrast", description: JSON.stringify({ colors, ratios }) });
  for (const [name, ratio] of Object.entries(ratios)) {
    expect(ratio, `${name} 對背景`).toBeGreaterThanOrEqual(4.5);
  }
  expect(colors.groupBg, "縮放鈕群組不再是白底").not.toBe("rgb(255, 255, 255)");

  await waitForAppReady(page);
  // 縮放鈕 44×44:「+」的交叉點在正中央,(4,4) 是按鈕底
  const zoomIn = page.locator(".maplibregl-ctrl-zoom-in");
  const [plus, plusGround] = await samplePixels(page, await zoomIn.screenshot({ scale: "css" }), [[22, 22], [4, 4]]);
  const zoomRatio = contrastRatio(plus!, plusGround!);

  // ⓘ 24×24:先點地圖讓署名收合。MapLibre 的圖示是一個實心圓盤,「i」是 evenodd 挖掉的負空間,
  // 露出按鈕底;要量的是圓盤對「i」的洞。(12,14) 是直筆的洞,(6,12) 與 (12,18) 在圓盤上;(2,2) 在圓外是地圖,不能拿來當底。
  await page.locator("#map canvas").tap({ position: { x: 60, y: 300 } });
  await expect(attrib).not.toHaveClass(/maplibregl-compact-show/);
  const info = attrib.locator(".maplibregl-ctrl-attrib-button");
  const infoPixels = await samplePixels(page, await info.screenshot({ scale: "css" }), [[12, 14], [6, 12], [12, 18]]);
  const infoHole = infoPixels[0]!;
  const infoRatio = Math.min(...infoPixels.slice(1).map((disc) => contrastRatio(disc, infoHole)));
  test.info().annotations.push({
    type: "pixels",
    description: JSON.stringify({ plus, plusGround, zoomRatio, infoPixels, infoRatio }),
  });
  expect(zoomRatio, "縮放圖示對按鈕底(WCAG 1.4.11 非文字 3:1)").toBeGreaterThanOrEqual(3);
  expect(infoRatio, "ⓘ 圓盤對挖空的「i」").toBeGreaterThanOrEqual(3);
});
