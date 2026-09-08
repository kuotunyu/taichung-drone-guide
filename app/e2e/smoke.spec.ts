// Smoke:外部資源(底圖 style/glyph/地形圖磚)全 mock 的情況下,整頁 shell 必須完整
// 渲染且零 console error——證明頁面對第三方可用性沒有硬依賴(上游掛掉時教學內容照常),
// 也是其餘 e2e spec 的前提健檢。
import { expect, test } from "@playwright/test";
import { installMapMocks, trackConsoleErrors, waitForAppReady } from "./helpers/mocks.ts";

test("外部底圖全 mock 下,shell 完整渲染且零 console error", async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await expect(page).toHaveTitle("臺中無人機飛行指南與風險檢查工具");

  // Hero 統計:三個數字都由 JS 從真資料計算後填入(初始 HTML 是 0)
  // 官方處數改由 public/data/zones-manifest.json 驅動:斷言「畫面數字 === manifest 數字」,
  // 換期(515 → 517)時不需要改測試,但兩者不一致就會失敗。
  const manifest = await page.evaluate(async () => {
    const response = await fetch("data/zones-manifest.json");
    return (await response.json()) as { zoneCount: number; featureCount: number; announcementVersion: string };
  });
  await expect(page.locator("#zoneCount")).toHaveText(String(manifest.zoneCount));
  await expect(page.locator("#checklistCount")).toHaveText("34");
  await expect(page.locator("#sourceCount")).not.toHaveText("0");

  // 官方資料鮮度橫幅:數字必須與 manifest 一致,且明說民航局圖層的狀態
  await expect(page.locator("#mapDataStatus")).toContainText("正式官方資料");
  await expect(page.locator("#mapDataStatus")).toContainText(manifest.announcementVersion);
  await expect(page.locator("#mapDataStatus")).toContainText(
    `共 ${manifest.zoneCount} 處 / ${manifest.featureCount} 個圖徵`,
  );
  // 民航局空域圖層:載入成功要標明,載入失敗也必須明說,不能靜默
  await expect(page.locator("#mapDataStatus")).toContainText(/民航局/);

  // 圖例:三組語彙(市府 / 民航局 / 教學標記)都要出現,否則使用者無從判讀顏色
  await expect(page.locator("#mapLegend")).toContainText("臺中市政府公告");
  await expect(page.locator("#mapLegend")).toContainText("交通部民航局空域");
  await expect(page.locator("#mapLegend")).toContainText("風險標記");

  // 圖層開關:四層都要有 checkbox
  await expect(page.locator("#mapLayerToggles input[data-map-layer]")).toHaveCount(4);

  // 導覽涵蓋主要區塊(接手時 12 個區塊只連 4 個)
  // 2026-09-06 計畫 18:「GPS 查詢」連結刪除(定位鈕在地圖工具列上,#gps-check 卡片不再存在)
  await expect(page.locator(".quick-nav a")).toHaveCount(6);

  // §charts 已移除(它是 §5/§6/§7 的重複渲染)
  await expect(page.locator("#charts")).toHaveCount(0);
  await expect(page.locator("#chartChecklistGauge")).toHaveCount(0);

  // 計畫 20:這四塊搬到各自的頁面了,首頁不該再有它們。漏刪的話首頁會長回 7886px,
  // 而「頁面長度」沒有任何其他關卡在守。
  for (const id of ["rule-brief", "checklist", "quiz", "data-tables"]) {
    await expect(page.locator("#" + id), id).toHaveCount(0);
  }

  // 首頁留下的 section 有實際內容
  expect((await page.locator("#kpiGrid").innerHTML()).length).toBeGreaterThan(0);
  await expect(page.locator("#gpsResult")).toContainText("尚未查詢");

  // footer 免責聲明改由 content.ts 單一來源渲染(原本 HTML 與 content.ts 各寫一份)
  await expect(page.locator("#footerDisclaimer")).toContainText("不代表正式核准");

  expect(errors).toEqual([]);
});

// 計畫 20 的四個子頁面。首頁的 smoke 管不到它們,而它們各自有獨立的 entry
// (src/pages/*.ts)——接線漏一支只會是那一頁空白,首頁完全正常。
const SUB_PAGES = [
  { path: "/rules", title: "法規懶人包 — 臺中無人機飛行指南", heading: "法規懶人包" },
  { path: "/checklist", title: "飛行前 checklist — 臺中無人機飛行指南", heading: "飛行前 checklist" },
  { path: "/quiz", title: "安全知識測驗 — 臺中無人機飛行指南", heading: "安全知識測驗" },
  { path: "/tables", title: "資料表 — 臺中無人機飛行指南", heading: "資料表" },
];

for (const { path, title, heading } of SUB_PAGES) {
  test(path + " 完整渲染且零 console error", async ({ page }) => {
    const errors = trackConsoleErrors(page);
    await page.goto(path);

    await expect(page).toHaveTitle(title);
    await expect(page.locator("main h2").first()).toHaveText(heading);

    // 共用外殼三件事:導覽六條、頁尾免責聲明、頁尾來源清單(後者要等 manifest 回來)
    await expect(page.locator(".quick-nav a")).toHaveCount(6);
    await expect(page.locator("#footerDisclaimer")).toContainText("不代表正式核准");
    await expect(page.locator("#sourceList li").first()).toBeAttached();

    // 導覽列標出目前這一頁,而且只標一個
    await expect(page.locator('.quick-nav a[aria-current="page"]')).toHaveCount(1);

    // 子頁不該把地圖也拖下來(地圖只在首頁,maplibre 是最大的那塊 chunk)
    await expect(page.locator("#map")).toHaveCount(0);

    expect(errors).toEqual([]);
  });
}

test("/rules 有重量級距圖(原本在首頁法規區)", async ({ page }) => {
  await page.goto("/rules");
  await expect(page.locator("#ruleCards .rule-card, #ruleCards .card").first()).toBeVisible();
  await expect(page.locator("#chartWeights svg, #chartWeights .weight-chart")).toHaveCount(1);
});

// 四塊搬走之後,首頁內文唯一指向它們的入口就是這條連結列。沒有斷言守著的話,
// 下一次整理版面很容易把它當成「多餘的區塊」刪掉,而首頁看起來完全正常。
test("首頁的「深入了解」連結列指向四個頁面,而且點得到", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  const links = page.locator("#more-links a");
  await expect(links).toHaveCount(4);
  await expect(links).toHaveText(["法規懶人包", "飛行前 checklist", "安全知識測驗", "資料表"]);

  await links.first().click();
  await expect(page).toHaveURL(/\/rules$/);
  await expect(page.locator("main h2").first()).toHaveText("法規懶人包");
});

test("/checklist 與 /tables 有實際資料列", async ({ page }) => {
  await page.goto("/checklist");
  expect(await page.locator("#checklistGroups .checklist-group").count()).toBeGreaterThan(0);
  await page.goto("/tables");
  await expect(page.locator("#dataTableBody tr")).toHaveCount(10);
});
