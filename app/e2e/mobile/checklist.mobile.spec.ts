// 計畫 24 Task 2:/checklist 的手機版。
// 改前(正式站 index-CLaalEml.js,390×844,2026-09-12):整頁 7,763px(375 寬 7,996)——全站最長;
// 34 個項目每個 149–178px 高(字級 18.9、padding 16),「必要」徽章 66×42 夾在標題中間;
// 分組標題隨內容捲走;重設 143×40、匯出 182×40。
import { expect, test } from "@playwright/test";
import { measureHorizontalOverflow } from "../helpers/overflow.ts";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("整頁高度與項目密度:篩選與官方連結加入後頁高 ≤6,450、每項仍 ≥44、整塊 label 都是命中範圍", async ({ page }) => {
  await page.goto("/checklist");
  await page.locator(".checklist-item").first().waitFor();

  const metrics = await page.evaluate(() => {
    const items = [...document.querySelectorAll(".checklist-item")].map((el) =>
      Math.round(el.getBoundingClientRect().height),
    );
    return {
      pageHeight: Math.round(document.documentElement.scrollHeight),
      count: items.length,
      min: Math.min(...items),
      max: Math.max(...items),
    };
  });
  expect(metrics.count, "項目數不該因為樣式改動而變").toBe(34);
  // Task 3 新增兩組具標籤的原生 select、狀態提示與兩個官方來源連結；仍守住 6,450px。
  expect(metrics.pageHeight, `頁高 ${metrics.pageHeight}`).toBeLessThanOrEqual(6450);
  expect(metrics.min, "最矮的項目仍要 ≥44").toBeGreaterThanOrEqual(44);
  expect(metrics.max, `最高的項目 ${metrics.max}`).toBeLessThanOrEqual(120);

  // 勾選框只有 22px 寬,但命中範圍是整個 label——點正中央要能勾起來
  const first = page.locator(".checklist-item").first();
  const checkbox = first.locator("input[type=checkbox]");
  await expect(checkbox).not.toBeChecked();
  await first.tap();
  await expect(checkbox).toBeChecked();
  await first.tap();
  await expect(checkbox).not.toBeChecked();
});

test("分組標題捲動時停在頁首下方,不被頁首蓋住", async ({ page }) => {
  await page.goto("/checklist");
  await page.locator(".checklist-group").first().waitFor();

  const result = await page.evaluate(async () => {
    const card = document.querySelector(".checklist-group")!;
    const top = card.getBoundingClientRect().top + window.scrollY;
    // 捲到這張卡的中段:標題應該被釘在頁首下方
    window.scrollTo({ top: top + 200, behavior: "instant" });
    await new Promise((resolve) => setTimeout(resolve, 250));
    const h3 = card.querySelector("h3")!;
    const header = document.querySelector(".site-header")!.getBoundingClientRect();
    const rect = h3.getBoundingClientRect();
    return {
      h3Top: Math.round(rect.top),
      headerBottom: Math.round(header.bottom),
      opaque: getComputedStyle(h3).backgroundColor,
      // 卡片有 overflow: hidden 時會變成 sticky 的捲動容器,標題反而被往下推去蓋住第一項
      groupOverflow: getComputedStyle(card).overflow,
    };
  });
  expect(result.groupOverflow, "≤820 要拿掉 overflow,否則 sticky 會失效").toBe("visible");
  expect(result.h3Top, "標題釘在頁首下方").toBeGreaterThanOrEqual(result.headerBottom - 1);
  expect(result.h3Top).toBeLessThanOrEqual(result.headerBottom + 4);
  expect(result.opaque, "釘住時要不透明,否則底下的文字會透出來").not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
});

test("摘要與兩顆動作鈕:摘要 ≤150、重設與匯出 ≥44、無水平溢出", async ({ page }) => {
  await page.goto("/checklist");
  await page.locator(".checklist-summary").waitFor();

  const summary = (await page.locator(".checklist-summary").boundingBox())!;
  expect(Math.round(summary.height), "摘要卡高").toBeLessThanOrEqual(150);
  for (const id of ["#resetChecklist", "#exportChecklist"]) {
    const box = (await page.locator(id).boundingBox())!;
    expect(Math.round(box.height), id + " 高").toBeGreaterThanOrEqual(44);
  }
  const metrics = await measureHorizontalOverflow(page);
  expect(metrics.wide, JSON.stringify(metrics)).toEqual([]);
});

test("勾選之後完成率與必要項目數會更新(密度改動不影響既有行為)", async ({ page }) => {
  await page.goto("/checklist");
  await page.locator(".checklist-item").first().waitFor();
  const percent = page.locator("#checklistPercentText");
  await expect(percent).toHaveText("0% 完成");
  const warningBefore = await page.locator("#checklistWarning").innerText();

  await page.locator(".checklist-item").first().tap();
  await expect(percent).not.toHaveText("0% 完成");
  await expect(page.locator("#checklistWarning")).not.toHaveText(warningBefore);

  await page.locator("#resetChecklist").tap();
  await page.locator("#confirmResetChecklist").tap();
  await expect(percent).toHaveText("0% 完成");
  await expect(page.locator("#checklistTotalProgress")).toHaveText("總任務進度 0% (0/34)");
});

test("新檢查確認區在手機可取消並保留勾選", async ({ page }) => {
  await page.goto("/checklist");
  const first = page.locator(".checklist-item").first();
  await first.tap();
  await page.locator("#resetChecklist").tap();
  await expect(page.locator("#resetChecklistConfirm")).toBeVisible();
  await page.locator("#cancelResetChecklist").tap();
  await expect(first.locator("input")).toBeChecked();
});

test("手機可切換未完成與必要項目且保留勾選", async ({ page }) => {
  await page.goto("/checklist");
  const first = page.locator('[data-check-id="check-001"]');
  await first.check();
  await page.locator("#checklistFilter").selectOption("unfinished");
  await expect(first).toBeHidden();
  await expect(page.locator(".checklist-row:visible")).toHaveCount(33);

  await page.locator("#checklistFilter").selectOption("required");
  await expect(first).toBeChecked();
  await expect(page.locator(".checklist-row:visible")).toHaveCount(22);
});
