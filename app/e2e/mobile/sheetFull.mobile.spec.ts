// 計畫 27 Task 3(review 第二輪 Q01,驗收 A07):開「完整結果」之後,抽屜的兩顆控制鈕不能被 sticky 頁首蓋住。
// 改前診斷(HEAD 41bd384,390×844,每種方式都是新頁面;.mobile-measure/q01-before.txt):
//   座標點擊 / locator.click / 鍵盤 Enter → 抽屜 top 56 = 頁首底,正常
//   scrollIntoView 置中再點 → scrollY 57、抽屜 top −1、兩顆鈕的中心命中頁首 / 選單鈕   ✗(review 的情境)
//   先捲 30px 再點 → 抽屜 top 26 < 56,head 上半在頁首底下                              ✗(一般產品操作)
//   先捲 60px 再點 → 兩顆鈕的中心都命中頁首                                            ✗
// 結構性原因:抽屜是舞台內的 absolute,舞台在 sticky 頁首下方的一般流裡;視窗一捲動,舞台就滑到頁首底下。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";

type P = import("@playwright/test").Page;
const DISTRICT_ONLY = { lon: 120.72, lat: 24.05, zoom: 13 };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 120_000 });

/** 載入 → 點一個只命中行政區的點 → half */
async function openHalf(page: P): Promise<void> {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.evaluate(
    ({ lon, lat, zoom }) => {
      (window as unknown as { __taichungMap: { jumpTo(o: unknown): void } }).__taichungMap.jumpTo({ center: [lon, lat], zoom });
    },
    DISTRICT_ONLY,
  );
  await page.waitForFunction(
    () => !(window as unknown as { __taichungMap: { isMoving(): boolean } }).__taichungMap.isMoving(),
  );
  const canvas = (await page.locator("#map canvas").boundingBox())!;
  const px = await page.evaluate(
    ({ lon, lat }) => {
      const p = (window as unknown as { __taichungMap: { project(l: [number, number]): { x: number; y: number } } })
        .__taichungMap.project([lon, lat]);
      return { x: p.x, y: p.y };
    },
    DISTRICT_ONLY,
  );
  await page.mouse.click(canvas.x + px.x, canvas.y + px.y);
  await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "half");
}

async function expectControlsReachable(page: P, label: string): Promise<void> {
  await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "full");
  // 高度過場結束(reducedMotion 下是瞬間,但對齊捲動在 onLayoutChange 裡,等一格)
  await page.waitForTimeout(150);
  const m = await page.evaluate(() => {
    const sheet = document.querySelector("#mapDetailPanel")!.getBoundingClientRect();
    const header = document.querySelector(".site-header")!.getBoundingClientRect();
    const hit = (id: string): string | null => {
      const b = document.getElementById(id)!.getBoundingClientRect();
      const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return el ? (el.closest("button")?.id ?? el.id ?? el.tagName) : null;
    };
    return {
      scrollY: Math.round(window.scrollY),
      sheetTop: Math.round(sheet.top),
      headerBottom: Math.round(header.bottom),
      toggleHit: hit("mapSheetToggle"),
      sizeHit: hit("mapSheetSize"),
    };
  });
  expect(m.sheetTop, `${label}:抽屜上緣要貼在頁首下方(${JSON.stringify(m)})`).toBeGreaterThanOrEqual(m.headerBottom - 1);
  expect(m.toggleHit, `${label}:「收合結果」中心命中自己`).toBe("mapSheetToggle");
  expect(m.sizeHit, `${label}:「縮小結果」中心命中自己`).toBe("mapSheetSize");
}

const sizeBtn = (page: P) => page.locator("#mapSheetSize");

test("A07 座標點擊開完整結果:控制鈕中心命中自己", async ({ page }) => {
  await openHalf(page);
  const b = (await sizeBtn(page).boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expectControlsReachable(page, "座標點擊");
});

test("A07 locator.click(會先 scrollIntoViewIfNeeded)開完整結果", async ({ page }) => {
  await openHalf(page);
  await sizeBtn(page).click();
  await expectControlsReachable(page, "locator.click");
});

test("A07 自動化的 scrollIntoView 置中再點(review 的情境)", async ({ page }) => {
  await openHalf(page);
  await sizeBtn(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.scrollY), "置中捲動真的把頁面捲下去了(否則這條沒在測東西)").toBeGreaterThan(20);
  const b = (await sizeBtn(page).boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expectControlsReachable(page, "scrollIntoView 置中");
});

test("A07 鍵盤:focus + Enter 開完整結果", async ({ page }) => {
  await openHalf(page);
  await sizeBtn(page).focus();
  await page.keyboard.press("Enter");
  await expectControlsReachable(page, "鍵盤 Enter");
});

for (const offset of [30, 60]) {
  test(`A07 使用者先把頁面捲了 ${offset}px 再開完整結果:舞台被對齊回頁首下方`, async ({ page }) => {
    await openHalf(page);
    await page.evaluate((y) => window.scrollTo(0, y), offset);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(offset);
    const b = (await sizeBtn(page).boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expectControlsReachable(page, `先捲 ${offset}px`);
    expect(await page.evaluate(() => Math.round(window.scrollY)), "捲動位置被拉回舞台對齊值").toBe(0);
  });
}

test("A07 全開之後「縮小結果」回 half、「收合結果」回 peek 都仍點得到(對齊不會卡住後續操作)", async ({ page }) => {
  await openHalf(page);
  await page.evaluate(() => window.scrollTo(0, 60));
  await page.waitForTimeout(150);
  const b = (await sizeBtn(page).boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expectControlsReachable(page, "先捲 60px");
  await sizeBtn(page).tap();
  await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "half");
  await page.locator("#mapSheetToggle").tap();
  await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "peek");
});
