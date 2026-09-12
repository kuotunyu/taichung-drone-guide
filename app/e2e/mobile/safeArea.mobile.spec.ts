// 計畫 24 Task 4:viewport-fit=cover 之後的安全區。
//
// **這不是真機驗收。** 模擬器裡 env(safe-area-inset-*) 永遠是 0,量不到瀏海與 home indicator 的
// 實際效果。這裡只守「有接上」:把四個 token 覆寫成非零值,看該讓開的東西有沒有跟著讓開。
// 真正的效果(加到主畫面後頁首會不會埋進狀態列、底部按鈕會不會壓在 home indicator 上)
// 標「待真機驗收」,由使用者的 iPhone 回報。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";

const INSETS = ":root { --safe-top: 44px; --safe-bottom: 34px; --safe-left: 20px; --safe-right: 20px; }";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 90_000 });

test("沒有安全區的環境:計算值與計畫 23 相同(頁首 56、抽屜 peek 132)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const metrics = await page.evaluate(() => ({
    headerVar: getComputedStyle(document.documentElement).getPropertyValue("--header-h").trim(),
    headerHeight: Math.round(document.querySelector(".site-header")!.getBoundingClientRect().height),
    sheetHeight: Math.round(document.querySelector("#mapDetailPanel")!.getBoundingClientRect().height),
  }));
  expect(metrics.headerHeight, "頁首高").toBe(56);
  expect(metrics.sheetHeight, "抽屜 peek 高").toBe(132);
});

test("四個 token 有接上:頁首讓開上緣與左右、頁尾讓開下緣", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.addStyleTag({ content: INSETS });

  const metrics = await page.evaluate(() => {
    const header = getComputedStyle(document.querySelector(".site-header")!);
    const footer = getComputedStyle(document.querySelector(".site-footer")!);
    return {
      headerPaddingTop: header.paddingTop,
      headerPaddingLeft: header.paddingLeft,
      headerPaddingRight: header.paddingRight,
      footerPaddingBottom: footer.paddingBottom,
      headerHeight: Math.round(document.querySelector(".site-header")!.getBoundingClientRect().height),
    };
  });
  // stage.css 的頁首:上內距就是安全區(內容區仍是下面那 56px)
  expect(metrics.headerPaddingTop).toBe("44px");
  // ≤820 的左右是 12px,加上 20px 的安全區
  expect(metrics.headerPaddingLeft).toBe("32px");
  expect(metrics.headerPaddingRight).toBe("32px");
  expect(metrics.footerPaddingBottom).toBe("70px");
  expect(metrics.headerHeight, "頁首整體跟著長高(--header-h 含安全區上緣)").toBe(100);
});

test("舞台:工具列與圖層鈕讓開左右,抽屜讓開下緣且高度跟著補回來", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.addStyleTag({ content: INSETS });
  // 版面重算(抽屜的高度是 CSS 算的,不需要等 JS,但等一格畫面比較穩)
  await page.waitForTimeout(120);

  const metrics = await page.evaluate(() => {
    const toolbar = getComputedStyle(document.querySelector(".map-toolbar")!);
    const layers = getComputedStyle(document.querySelector("#mapLayersPopover")!);
    const sheet = document.querySelector("#mapDetailPanel")!;
    return {
      toolbarLeft: toolbar.left,
      toolbarRight: toolbar.right,
      layersLeft: layers.left,
      sheetPaddingBottom: getComputedStyle(sheet).paddingBottom,
      sheetHeight: Math.round(sheet.getBoundingClientRect().height),
    };
  });
  expect(metrics.toolbarLeft, "16 + 20").toBe("36px");
  expect(metrics.toolbarRight).toBe("36px");
  expect(metrics.layersLeft).toBe("36px");
  expect(metrics.sheetPaddingBottom, "內容不貼著 home indicator").toBe("34px");
  expect(metrics.sheetHeight, "peek 132 + 34 的安全區").toBe(166);
});

test("四個子頁的內容區塊也讓開左右(橫向時瀏海在側邊)", async ({ page }) => {
  for (const path of ["/tables", "/rules", "/checklist", "/quiz"]) {
    await page.goto(path);
    await page.locator(".section-shell").first().waitFor();
    await page.addStyleTag({ content: INSETS });
    const padding = await page.evaluate(() => {
      const shell = getComputedStyle(document.querySelector(".section-shell")!);
      return { left: shell.paddingLeft, right: shell.paddingRight };
    });
    expect(padding.left, path + " 左內距").toBe("20px");
    expect(padding.right, path + " 右內距").toBe("20px");
  }
});
