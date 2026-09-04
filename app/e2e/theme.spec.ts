// 主題切換:切換深/淺色 → html[data-theme] 與按鈕標籤/aria-label 同步 → reload 後持久
// (localStorage taichung-drone-theme,round-trip 契約已由 tests/store.test.ts 釘住,
// 這裡驗的是「真瀏覽器整條鏈」:點擊 → applyTheme → saveTheme → 重載 → loadTheme)。
import { expect, test } from "@playwright/test";
import { installMapMocks } from "./helpers/mocks.ts";

test("深淺色主題切換並跨 reload 持久", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");

  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.locator("#themeLabel")).toHaveText("深色模式");
  await expect(page.locator("#themeToggle")).toHaveAttribute("aria-label", "切換為深色模式");

  await page.locator("#themeToggle").click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#themeLabel")).toHaveText("淺色模式");
  await expect(page.locator("#themeToggle")).toHaveAttribute("aria-label", "切換為淺色模式");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.locator("#themeToggle").click();
  await expect(html).toHaveAttribute("data-theme", "light");
});
