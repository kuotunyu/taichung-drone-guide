// 計畫 23(02 文件 T18、WCAG 1.4.10 Reflow):手機與平板的幾個尺寸,首頁都不得出現頁面級水平溢出。
//
// 只跑在 playwright.config.ts 的 mobile project(iPhone 13 描述檔:isMobile、hasTouch)。
// 320×568 是 iPhone SE 一代,也是 1.4.10 的門檻;375×667 是 SE 二/三代;390×844 是 T18 指定的手機尺寸;
// 768×1024 是 T18 的平板;812×375 是手機橫向——「⋯」選單在這個高度會被舞台裁掉(計畫 23 Task 3 修)。
// 200% 字體:iOS Safari 沒有純文字縮放(Page Zoom 是版面縮放,等同縮小 CSS 視窗寬),所以用
// `html { font-size: 36px }`(≤820 的 root 是 18px)近似,守的是「字放大兩倍也不會撐出水平捲軸」。
//
// 這批在計畫 23 開工前(基線 306fb33)就該綠。誰紅了,那是既有問題,記下來在對應的 task 修,不改預期。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

const SIZES: [number, number, string][] = [
  [320, 568, "iPhone SE 一代 / 1.4.10 門檻"],
  [375, 667, "iPhone SE 二、三代"],
  [390, 844, "T18 手機"],
  [430, 932, "T01 大型手機(計畫 25 / 02 文件 W06 的第三個尺寸)"],
  [768, 1024, "T18 平板直向"],
  [812, 375, "手機橫向"],
];

for (const [width, height, label] of SIZES) {
  test(`${width}×${height}(${label}):首頁無頁面級水平溢出`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const metrics = await measureHorizontalOverflow(page);
    expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
  });
}

// 計畫 24 Task 4:四個子頁的平板直向與手機。首頁的溢出契約從計畫 23 就守著,子頁到這一輪才有
// 各自的手機版面(卡片、密度、sticky 標題),768×1024 是 02 文件 T18 指定的平板尺寸。
const SUBPAGES = ["/tables", "/rules", "/checklist", "/quiz"];

for (const path of SUBPAGES) {
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
  ] as [number, number][]) {
    test(`${path} ${width}×${height}:無頁面級水平溢出`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await page.locator(".section-shell").first().waitFor();
      const metrics = await measureHorizontalOverflow(page);
      expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    });
  }
}

test("390×844 字體放大到 200%(html 36px):仍無頁面級水平溢出", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.addStyleTag({ content: "html { font-size: 36px !important; }" });
  await page.waitForTimeout(300);
  const metrics = await measureHorizontalOverflow(page);
  expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
});

// 探針:手機 project 的預設視窗(390)真的落在 MOBILE_QUERY 之內,而且描述檔帶著觸控能力。
// 計畫 23 的尺寸規則跟 max-width: 820px 走(規格 §2 原則 3),這條守住「手機 spec 量到的是窄版規則」。
test("手機 project 的環境:寬度落在 (max-width: 820px) 內、有觸控", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  const env = await page.evaluate(() => ({
    narrow: window.matchMedia("(max-width: 820px)").matches,
    touchPoints: navigator.maxTouchPoints,
    width: window.innerWidth,
  }));
  expect(env.narrow, JSON.stringify(env)).toBe(true);
  expect(env.touchPoints).toBeGreaterThan(0);
});
