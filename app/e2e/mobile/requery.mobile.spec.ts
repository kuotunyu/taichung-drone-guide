// 計畫 27 Task 1(review 第二輪 N01,驗收 A01–A04):手動收合之後的每一次明確查詢都要回到 half。
// 改前(HEAD 336f035 的 dev build,390×844,2026-09-13):首次點圖 half → 按「收合結果」→ 點新位置 → 仍 peek、
// 只換標題;點市界外也一樣。來源是計畫 23 規格 S4 的 suppressAutoOpen,計畫 27 改規格拿掉。
import { expect, test } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "../helpers/mocks.ts";

// 中303 大甲淨水廠(市府公告場域)/ 只落在行政區的一點 / 和平區山區(市界內、零命中)/ 臺灣海峽(市界外)
const ZONE = { lon: 120.626902, lat: 24.339611, zoom: 15 };
const DISTRICT_ONLY = { lon: 120.72, lat: 24.05, zoom: 13 };
const NO_ZONE = { lon: 121.0, lat: 24.2, zoom: 13 };
const OUTSIDE = { lon: 120.3, lat: 24.25, zoom: 11 };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.describe.configure({ timeout: 120_000 });

type P = import("@playwright/test").Page;

/**
 * 跳到座標、等地圖停下,點在**那個座標投影到的畫面位置**(與 helpers/mapClick.ts 的 jumpAndClick 同一個做法)。
 * 第一版點畫布上緣三成處,對大甲淨水廠這種小多邊形會點到外面(落在民航局黃區裡)——
 * 幾何查詢是對點的,座標差幾十像素就是另一個答案。
 */
async function jumpAndTap(page: P, point: { lon: number; lat: number; zoom: number }): Promise<void> {
  await page.evaluate(
    ({ lon, lat, zoom }) => {
      (window as unknown as { __taichungMap: { jumpTo(o: unknown): void } }).__taichungMap.jumpTo({ center: [lon, lat], zoom });
    },
    point,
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
    point,
  );
  await page.mouse.click(canvas.x + px.x, canvas.y + px.y);
}

async function collapse(page: P): Promise<void> {
  await page.locator("#mapSheetToggle").tap();
  await expect(page.locator("#mapDetailPanel")).toHaveAttribute("data-sheet-state", "peek");
}

for (const [width, height] of [
  [375, 667],
  [390, 844],
  [430, 932],
] as [number, number][]) {
  test(`A01 ${width}×${height}:載入 → 點圖 → 收合 → 換新點 → 新結果且自動半開`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await installMapMocks(page);
    await page.goto("/");
    await waitForAppReady(page);
    const sheet = page.locator("#mapDetailPanel");
    const coordinates = page.locator("#mapHitList .query-coordinates");

    await jumpAndTap(page, DISTRICT_ONLY);
    await expect(sheet).toHaveAttribute("data-sheet-state", "half");
    const first = await coordinates.innerText();

    await collapse(page);
    await jumpAndTap(page, NO_ZONE);
    await expect(coordinates, "新點的座標結果").not.toHaveText(first);
    // Pointer coordinates snap to physical pixels on a 375px viewport.
    const coordinateText = await coordinates.innerText();
    const [, latitude, longitude] = coordinateText.match(/查詢座標:([\d.]+), ([\d.]+)/)!;
    expect(Number(latitude)).toBeCloseTo(NO_ZONE.lat, 4);
    expect(Number(longitude)).toBeCloseTo(NO_ZONE.lon, 4);
    await expect(sheet, "收合後的新查詢仍然半開").toHaveAttribute("data-sheet-state", "half");
    // 真的有高度,不是只改屬性(02 文件:不以只改 aria-expanded 冒充完成)
    const box = (await sheet.boundingBox())!;
    expect(box.height / height, "抽屜佔畫面比例").toBeGreaterThan(0.4);
    await expect(page.locator("#mapSheetToggle")).toHaveAttribute("aria-expanded", "true");
  });
}

test("A02 收合後依序:命中 / 市界內零命中 / 市界外——都半開、訊息各自正確、沒有准駁用語", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const sheet = page.locator("#mapDetailPanel");
  const hits = page.locator("#mapHitList");

  await jumpAndTap(page, DISTRICT_ONLY);
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");

  await collapse(page);
  await jumpAndTap(page, ZONE);
  await expect(sheet, "命中場域").toHaveAttribute("data-sheet-state", "half");
  await expect(hits).toContainText("大甲淨水廠");

  await collapse(page);
  await jumpAndTap(page, NO_ZONE);
  await expect(sheet, "市界內零命中").toHaveAttribute("data-sheet-state", "half");
  await expect(page.locator("#mapHitList")).toContainText("此點位未查到已收錄的禁限飛範圍");
  await expect(hits).not.toContainText("大甲淨水廠");

  await collapse(page);
  await jumpAndTap(page, OUTSIDE);
  await expect(sheet, "市界外").toHaveAttribute("data-sheet-state", "half");
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  await expect(hits).toContainText("超出本工具收錄範圍");
  await expect(hits).not.toContainText(/可以飛|合法|安全通過/);
});

test("A03 收合後搜尋地標:以來源座標查詢並半開，再點圖查詢新的起降位置", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const sheet = page.locator("#mapDetailPanel");

  await jumpAndTap(page, DISTRICT_ONLY);
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
  await collapse(page);

  await page.locator("#mapSearchInput").fill("逢甲夜市");
  await page.locator("#mapSearchInput").press("Enter");
  await expect(page.locator("#mapSearchResults")).toContainText("已移到:逢甲夜市");
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
  await expect(page.locator("#mapHitList")).toContainText("24.18040, 120.64690");
  await expect(page.locator("#mapHitList")).toContainText("概略座標");
  await expect(sheet, "座標查詢會升起").toHaveAttribute("data-sheet-state", "half");

  // 逢甲夜市在西屯區:點地圖中央(搜尋已把地圖移過去)
  await page.waitForFunction(
    () => !(window as unknown as { __taichungMap: { isMoving(): boolean } }).__taichungMap.isMoving(),
  );
  const canvas = (await page.locator("#map canvas").boundingBox())!;
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height * 0.3);
  await expect(sheet, "真的點圖才半開").toHaveAttribute("data-sheet-state", "half");
  await expect(page.locator("#mapSheetTitle")).toHaveText("查詢位置");
});

test("A04 面板開著點外側、再縮放:關面板與地圖操作都不是查詢,抽屜不升起", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  const sheet = page.locator("#mapDetailPanel");

  await jumpAndTap(page, DISTRICT_ONLY);
  await expect(sheet).toHaveAttribute("data-sheet-state", "half");
  await collapse(page);
  const titleBefore = await page.locator("#mapSheetTitle").innerText();

  // 面板開著點地圖:只關面板(計畫 25)。
  // 規則 22:不能用固定比例——計畫 27 Task 2 把「⋯」裡的篩選鈕放大到 44 之後,展開的面板在 390×844 長到 y≈526,
  // 原本點在 55%(y≈489)的那一下落在面板裡,面板當然不關(第一次整套跑就是這樣紅的)。
  // 與 panels.mobile.spec.ts 同一做法:用 elementFromPoint 由下往上找一個真的打在地圖上、又在抽屜上方的點。
  await page.locator(".map-toolbar__more > summary").tap();
  const spot = (await page.evaluate(() => {
    const canvas = document.querySelector("#map canvas")!.getBoundingClientRect();
    const panel = document.querySelector("#mapDetailPanel")!.getBoundingClientRect();
    for (let frac = 0.9; frac > 0.05; frac -= 0.05) {
      const y = canvas.top + canvas.height * frac;
      if (y > panel.top - 12) continue;
      const x = canvas.left + canvas.width * 0.5;
      const el = document.elementFromPoint(x, y);
      if (el?.closest("#map") && !el.closest(".maplibregl-ctrl")) return { x, y };
    }
    return null;
  }))!;
  expect(spot, "找不到一個沒有被面板蓋住的地圖點").not.toBeNull();
  await page.mouse.click(spot.x, spot.y);
  await expect(page.locator(".map-toolbar__more")).not.toHaveAttribute("open", "");
  await expect(sheet, "關面板那一下不是查詢").toHaveAttribute("data-sheet-state", "peek");

  // 縮放鈕:地圖操作
  await page.locator(".maplibregl-ctrl-zoom-in").tap();
  await page.waitForTimeout(600);
  await expect(sheet, "縮放不是查詢").toHaveAttribute("data-sheet-state", "peek");
  await expect(page.locator("#mapSheetTitle")).toHaveText(titleBefore);
});
