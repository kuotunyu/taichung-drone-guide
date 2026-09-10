// axe 自動檢測。只擋 critical / serious;地圖 canvas(#map)排除——MapLibre 內部 DOM 不是我們的。
// KNOWN_VIOLATIONS 是「決定暫不修」的清單,每一筆都要在 docs/ROADMAP.md 第 4 節有對應列。
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { jumpAndClick } from "./helpers/mapClick.ts";

const KNOWN_VIOLATIONS: string[] = [];

// axe 對整頁跑完 wcag2a/2aa/21a/21aa 全部規則,單獨跑約 6 秒(計畫 20 之前首頁有 12 個
// 區塊含資料表數百列,現在是 7 個區塊,資料表在 /tables);
// 全套 fullyParallel 時與其他 worker 搶 CPU 會超過預設的 30 秒 timeout。這不是效能瑕疵,
// 是這類檢測的固有成本——調高本檔 timeout,不縮減檢測範圍。
test.describe.configure({ timeout: 120_000 });

// axe 量的是「靜止狀態」的可及性,不是動畫途中的每一格——所以先關掉過場動畫。
// 不關的話掃描會跟 CSS transition 賽跑:.map-filter-group button 帶
// `transition: ... color 0.16s ease`,而測試點完 #themeToggle 就立刻掃,
// 機器夠快時量到的是深淺主題之間的中間色。實測那條軌跡:1ms 還是深色字、
// 84ms 變成 rgb(141,149,147) 疊在同樣中間調的背景上、124ms 才到淺色字;
// axe 若落在中段就報 button[data-map-level="all"] 色彩對比 serious。
// 那不是任何使用者會停留的狀態,是量測時機的問題(docs/ROADMAP.md R2-P1-6)。
//
// base.css 的 prefers-reduced-motion 區塊只壓 scroll-behavior 與 animation /
// transition-duration,不碰顏色、版面與可見性,所以關掉動畫不會遮蔽真的違規。
// 開了之後實測 3ms 就已經是最終色,中間色完全消失。
//
// 必須用指令式的 page.emulateMedia:在本檔用 test.use({ reducedMotion: "reduce" })
// 實測不生效(頁面內 matchMedia 仍回 false),別改回去。
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("#map")
    .analyze();
  return results.violations
    .filter((v) => (v.impact === "critical" || v.impact === "serious") && !KNOWN_VIOLATIONS.includes(v.id))
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    }));
}

test("首屏(淺色)無 critical/serious 違規", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  expect(await seriousViolations(page)).toEqual([]);
});

// 計畫 18 把放大燈箱刪了(舞台預設就是放大的樣子),所以這條只掃深色全頁。
test("深色主題亦無 critical/serious 違規", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await page.locator("#themeToggle").click();
  // 第一次跑就是這一掃抓到 .tab.active 白字配 --accent(#45d4ba)只有 1.85:1。
  expect(await seriousViolations(page)).toEqual([]);
});

// 收合的內容不在無障礙樹裡,上面兩條掃不到那三個區塊(2026-09-06 起預設收合;
// 計畫 20 起 checklist 與 quiz 搬出首頁,所以從五個剩三個)。
// 收合本身沒問題,但不能因此失去對那些內容的 a11y 覆蓋——否則哪天收合區塊裡出現
// 對比不足或缺 label,測試會安靜地放行。
test("全部展開後仍無 critical/serious 違規(收合不能變成 a11y 的擋箭牌)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  // 直接設 open,不逐一點擊——這裡要驗的是內容本身,不是展開互動
  const opened = await page.evaluate(() => {
    const folds = document.querySelectorAll("details.section-fold");
    folds.forEach((d) => d.setAttribute("open", ""));
    return folds.length;
  });
  expect(opened).toBe(3);
  expect(await seriousViolations(page)).toEqual([]);
});

// 計畫 20 的四個子頁面同樣要掃。上面三條只掃首頁——四頁拆出去之後,那些內容
// 從「首頁裡收合的區塊」變成「別的網址上的整頁」,首頁的掃描完全碰不到它們。
// 這些頁面沒有地圖,所以不需要 installMapMocks 也不需要 waitForAppReady;
// 等頁尾來源清單出現就代表 shell 與該頁的 render 都跑完了。
for (const path of ["/rules", "/checklist", "/quiz", "/tables"]) {
  test(path + " 無 critical/serious 違規(深淺兩色)", async ({ page }) => {
    await page.goto(path);
    await page.waitForSelector("#sourceList li", { state: "attached" });
    expect(await seriousViolations(page), path + " 淺色").toEqual([]);

    await page.locator("#themeToggle").click();
    expect(await seriousViolations(page), path + " 深色").toEqual([]);
  });
}

// 計畫 21(U03)新增的欄位錯誤樣式:上面那些掃描量的是**預設狀態**,那時錯誤訊息是
// hidden 的,等於完全沒被掃到。錯誤狀態的顏色對比、aria-invalid 與 aria-describedby
// 的關聯,要在它真的出現時才驗得到。
test("風險表單的欄位錯誤狀態無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#weightInput").fill("");
  await page.locator("#altitudeInput").fill("");
  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#weightInputError")).toBeVisible();

  expect(await seriousViolations(page), "淺色").toEqual([]);

  await page.locator("#themeToggle").click();
  await expect(page.locator("#weightInputError")).toBeVisible();
  expect(await seriousViolations(page), "深色").toEqual([]);
});

// 計畫 21(U02)的官方限制區塊同理:預設狀態下它不存在,上面那些掃描碰不到它。
// 帶入之後才有標題階層、徽章對比與連結可辨識性可以驗。
test("帶入官方場域後的結果區無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中157");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await expect(page.locator("#riskResult .official-context")).toBeVisible();

  expect(await seriousViolations(page), "淺色").toEqual([]);

  await page.locator("#themeToggle").click();
  await expect(page.locator("#riskResult .official-context")).toBeVisible();
  expect(await seriousViolations(page), "深色").toEqual([]);
});

// 計畫 22(A01):「此查詢點命中」的多項清單、查詢座標、演習期間的「待確認」註記——
// 都只在點座標帶入之後才存在(規則 19 的 (c):條件式 UI 要先觸發再掃)。
test("點座標帶入後的多項命中清單無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClick(page, { lon: 120.626902, lat: 24.339611 }, 15, [
    { layer: "official-zones-fill", min: 1 },
    { layer: "caa-airspace-fill", min: 1 },
  ]);
  await page.locator('#mapHitList details.hit[data-hit="zone:中303"] [data-apply-map-zone]').click();
  await expect(page.locator("#riskResult .official-context__list li")).toHaveCount(2);

  expect(await seriousViolations(page), "淺色").toEqual([]);
  await page.locator("#themeToggle").click();
  await expect(page.locator("#riskResult .official-context__list")).toBeVisible();
  expect(await seriousViolations(page), "深色").toEqual([]);
});

test("演習期間「時段狀態待確認」註記無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中509-1");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await expect(page.locator("#riskResult .official-context__timing")).toBeVisible();

  expect(await seriousViolations(page), "淺色").toEqual([]);
  await page.locator("#themeToggle").click();
  expect(await seriousViolations(page), "深色").toEqual([]);
});

// 計畫 22(A03):「建議確認」標記與推測依據的說明行——只在帶入名稱有線索的場域後才出現;
// 同區教學案例的收合區塊也只在有選定地點時才出現(規則 19 的 (c))。
test("帶入後的「建議確認」與同區教學案例收合區塊無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("高鐵-臺中");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await expect(page.locator(".field-suggestion")).toBeVisible();
  await expect(page.locator("#riskSuggestionNote")).toBeVisible();

  expect(await seriousViolations(page), "淺色").toEqual([]);
  await page.locator("#themeToggle").click();
  await expect(page.locator(".field-suggestion")).toBeVisible();
  expect(await seriousViolations(page), "深色").toEqual([]);
});

// 計畫 22(A08):「條件已變更」與「地點已變更」兩行提示、去色的分數環與等級、虛線邊框的官方區塊——
// 只在帶入之後又改了表單才出現(規則 19 的 (c))。
test("結果過期與地點過期的提示無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中157");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await page.locator("#districtInput").selectOption("西屯區");
  await expect(page.locator("#riskResult .result-stale")).toBeVisible();
  await expect(page.locator("#riskResult .official-context__stale")).toBeVisible();

  expect(await seriousViolations(page), "淺色").toEqual([]);
  await page.locator("#themeToggle").click();
  await expect(page.locator("#riskResult .result-stale")).toBeVisible();
  expect(await seriousViolations(page), "深色").toEqual([]);
});

// 計畫 22(A03):「已恢復本次任務」只在從其他頁面回來、草稿還原之後才出現(規則 19 的 (c))。
test("從其他頁面回來後的「已恢復本次任務」無 critical/serious 違規(深淺兩色)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中157");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await page.locator(".quick-nav a", { hasText: "法規" }).click();
  await expect(page).toHaveURL(/\/rules$/);
  await page.locator(".quick-nav a", { hasText: "風險檢查" }).click();
  await expect(page).toHaveURL(/\/#risk-checker$/);
  // 不用 waitForAppReady:它等側欄出現「點地圖任一處查詢」,而地圖視角(localStorage)會把
  // 剛才選的場域還原到側欄。等地圖區最後插入的圖層開關就好,掃描時版面才不會還在動。
  await page.waitForSelector("#mapLayerToggles input", { state: "attached" });
  await expect(page.locator("#riskResult .task-restored")).toBeVisible();

  expect(await seriousViolations(page), "淺色").toEqual([]);
  await page.locator("#themeToggle").click();
  await expect(page.locator("#riskResult .task-restored")).toBeVisible();
  expect(await seriousViolations(page), "深色").toEqual([]);
});
