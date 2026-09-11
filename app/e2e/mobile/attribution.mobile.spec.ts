// 計畫 23 Task 4(規格 S3):窄版的地圖署名。OSMF 署名指引:不用互動就看得到署名;允許互動後或約 5 秒後收合。
// 改前(正式站 375×812,2026-09-11):載入時三行 64px 浮在地圖中段、拖曳前不縮;MapLibre 內建鈕是英文
// Zoom in / Toggle attribution。mock 的 style 帶一筆 OpenStreetMap 署名(helpers/mocks.ts 說明為什麼要有)。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";

const ATTRIB = ".maplibregl-ctrl-attrib";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 60_000 });

test("載入後署名展開可見(compact-show)、一行、只有底圖署名;load 後 5 秒收成 ⓘ", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  const attrib = page.locator(ATTRIB);
  // style 到齊 MapLibre 才加 compact-show;在 waitForAppReady 之前量——慢機器上等到就緒時 5 秒可能已經到了
  await expect(attrib).toHaveClass(/maplibregl-compact-show/);
  const inner = attrib.locator(".maplibregl-ctrl-attrib-inner");
  await expect(inner).toBeVisible();
  await expect(inner).toContainText("OpenStreetMap");
  await expect(inner, "行政區界那一份搬到頁尾,窄版不進地圖署名").not.toContainText("內政部");
  const expanded = (await attrib.boundingBox())!;
  expect(expanded.height, "一行").toBeLessThanOrEqual(30);

  await waitForAppReady(page);
  await expect(attrib).not.toHaveClass(/maplibregl-compact-show/, { timeout: 8_000 });
  await expect(attrib, "只拿 compact-show,compact 留著").toHaveClass(/maplibregl-compact/);
  const collapsed = (await attrib.boundingBox())!;
  expect(collapsed.width, "收成 ⓘ").toBeLessThanOrEqual(30);
  expect(collapsed.height).toBeLessThanOrEqual(30);
});

test("點地圖立刻收合;ⓘ 的名稱是「顯示地圖資料來源」,點它再展開、署名齊全", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  const attrib = page.locator(ATTRIB);
  await expect(attrib).toHaveClass(/maplibregl-compact-show/);
  await waitForAppReady(page);
  await page.locator("#map canvas").tap({ position: { x: 60, y: 300 } });
  await expect(attrib).not.toHaveClass(/maplibregl-compact-show/, { timeout: 2_000 });

  const button = attrib.locator(".maplibregl-ctrl-attrib-button");
  await expect(button).toHaveAccessibleName("顯示地圖資料來源");
  await button.tap();
  await expect(attrib).toHaveClass(/maplibregl-compact-show/);
  await expect(attrib.locator(".maplibregl-ctrl-attrib-inner")).toContainText("OpenStreetMap");
});

test("縮放鈕的名稱是中文;署名連結有底線(Lighthouse 的 link-in-text-block)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expect(page.locator(".maplibregl-ctrl-zoom-in")).toHaveAccessibleName("放大地圖");
  await expect(page.locator(".maplibregl-ctrl-zoom-out")).toHaveAccessibleName("縮小地圖");
  const decoration = await page
    .locator(`${ATTRIB} a`)
    .first()
    .evaluate((link) => getComputedStyle(link).textDecorationLine);
  expect(decoration).toContain("underline");
});

test("812×375 橫向:縮放鈕收起,ⓘ 在工具列與抽屜之間、點得到並展開署名", async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await installMapMocks(page);
  await page.goto("/");
  const attrib = page.locator(ATTRIB);
  await expect(attrib).toHaveClass(/maplibregl-compact-show/);
  await waitForAppReady(page);
  await expect(page.locator(".maplibregl-ctrl-group"), "矮視窗收掉縮放鈕(雙指縮放仍在)").toBeHidden();
  const box = (await attrib.boundingBox())!;
  const toolbar = (await page.locator(".map-toolbar").boundingBox())!;
  const sheet = (await page.locator("#mapDetailPanel").boundingBox())!;
  expect(box.y, "署名在工具列下面").toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
  expect(box.y + box.height, "署名在抽屜上面").toBeLessThanOrEqual(sheet.y);
  // 改前 ⓘ 被推到工具列後面(控制項容器 z-index 2 < 工具列 5),tap 會被 .map-toolbar 攔下
  await page.locator("#map canvas").tap({ position: { x: 300, y: 180 } });
  await expect(attrib).not.toHaveClass(/maplibregl-compact-show/);
  await attrib.locator(".maplibregl-ctrl-attrib-button").tap();
  await expect(attrib).toHaveClass(/maplibregl-compact-show/);
});

// 計畫 23 Task 7:署名要等 style 載完才有字,出現時 MapLibre 右下角容器長大、左上角移動,Lighthouse 算成版面位移
// (CLS 0.006 → 0.051,layout-shifts 稽核指名這個容器)。平常用看不出來——容器透明、縮放鈕沒動——所以要有一條守著(規則 19)。
test("署名出現時舞台內沒有版面位移(CLS)", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __stageShift: number };
    w.__stageShift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
        sources?: { node?: Node | null }[];
      }[]) {
        if (entry.hadRecentInput) continue;
        const inStage = (entry.sources ?? []).some((source) => {
          // 文字節點沒有 closest,取它的父元素
          const el = source.node instanceof Element ? source.node : source.node?.parentElement;
          return Boolean(el?.closest(".map-stage"));
        });
        if (inStage) w.__stageShift += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await installMapMocks(page);
  await page.goto("/");
  await expect(page.locator(ATTRIB)).toHaveClass(/maplibregl-compact-show/);
  await waitForAppReady(page);
  await page.waitForTimeout(500);
  const shift = await page.evaluate(() => (window as unknown as { __stageShift: number }).__stageShift);
  expect(shift, "舞台內的 layout shift 總和").toBeLessThan(0.001);
});

test("頁尾來源清單:內政部那一筆的名稱含「政府資料開放授權第1版」(窄版只剩這裡有授權字樣)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await expect(page.locator("#sourceList a", { hasText: "內政部國土測繪中心" })).toContainText("政府資料開放授權第1版");
});
