// 計畫 22(A03):當次任務跨頁保存(02 文件 T23)。
//
// 2026-09-10 基線實測(改前):大甲 249g 121m 送出(30 中風險、官方限制都在)→ 頁首「法規」→
// 頁首「風險檢查」回來 → 中區 / 40m / 無結果 / 無官方限制。
//
// 三種「離開再回來」都要驗:完整頁面導覽(會重載)、瀏覽器返回(可能走 bfcache 也可能重載)、
// 同頁錨點(不重載,記憶體狀態本來就在)。另外兩條:新分頁不帶(sessionStorage 不跨分頁)、
// 改了沒送出的修改要原樣回來、不能被悄悄重算成新分數。
import { expect, test, type Page } from "@playwright/test";
import { installMapMocks, waitForAppReady } from "./helpers/mocks.ts";
import { jumpAndClick } from "./helpers/mapClick.ts";

// 這個檔的每一條都要把首頁(含地圖)完整載入至少兩次,再加上帶入與送出——比其他 spec 固有地重。
// 2026-09-10 前兩次跑(4 個 spec 一次、全套一次)都是同一種紅法:同機另有專案的 Playwright 與一個持續吃兩顆核心的 vite 在跑,
// 建頁就花 8.7 秒、填一格花 3.8 秒,測試在第 30 秒被砍;trace 顯示逾時之後剩下的步驟與斷言
// **全部照常完成**,沒有任何一條斷言失敗。比照 a11y.spec.ts:調高本檔 timeout,不縮減斷言。
test.describe.configure({ timeout: 60_000 });

const RESTORED = /^已恢復本次任務\(更新於 \d{2}:\d{2}\)。$/;

/** 選單帶入中303,把高度改成 121 送出:30 分中風險(121 m 單項 +30,Task 2 起帶入不再自動勾人群) */
async function dajia121(page: Page): Promise<void> {
  await page.locator("#mapZoneSelect").selectOption("中303");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await expect(page.locator("#districtInput")).toHaveValue("大甲區");
  await page.locator("#altitudeInput").fill("121");
  await page.locator("#riskForm button.primary-action").click();
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("30");
}

/** 頁首「法規」→ /rules(完整導覽,首頁整個卸載) */
async function goToRules(page: Page): Promise<void> {
  await page.locator(".quick-nav a", { hasText: "法規" }).click();
  await expect(page).toHaveURL(/\/rules$/);
  await expect(page.locator("h1, h2").first()).toBeVisible();
}

/**
 * 頁首「風險檢查」→ 回首頁。用 toHaveURL 而不是 waitForURL:後者預設等整頁的 load 事件
 * (地圖資料、字型全部下載完),而斷言只需要表單與結果區——它們在 DOMContentLoaded 的 init 就畫好了。
 * 2026-09-10 同機另有專案在跑時,等 load 讓兩條測試直接吃滿 30 秒。
 */
async function backToRiskChecker(page: Page): Promise<void> {
  await page.locator(".quick-nav a", { hasText: "風險檢查" }).click();
  await expect(page).toHaveURL(/\/#risk-checker$/);
}

/** 回來之後,任務原樣都在 */
async function expectDajia121(page: Page): Promise<void> {
  await expect(page.locator("#districtInput")).toHaveValue("大甲區");
  await expect(page.locator("#weightInput")).toHaveValue("249");
  await expect(page.locator("#altitudeInput")).toHaveValue("121");
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("30");
  await expect(page.locator("#riskResult .score-ring + p .badge")).toHaveText("輸入條件提示等級:中");
  await expect(page.locator("#riskResult .score-ring + p .badge")).toHaveClass("badge");
  const official = page.locator("#riskResult .official-context");
  await expect(official).toContainText("中303 大甲淨水廠");
  await expect(official).toContainText("官方限制(已選場域資訊)");
  await expect(page.locator("#heroRiskScore")).toHaveText("30");
  await expect(page.locator("#heroOfficialState")).toHaveText("已選場域:禁止飛航");
  // 沒有改過東西:不是過期
  await expect(page.locator("#riskResult .result-stale")).toHaveCount(0);
}

test("完整導覽:送出 → 頁首「法規」→ 頁首「風險檢查」回來,任務原樣還在,並標「已恢復本次任務」", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await dajia121(page);

  await goToRules(page);
  await backToRiskChecker(page);

  await expectDajia121(page);
  await expect(page.locator("#riskResult .task-restored")).toHaveText(RESTORED);
  // 「已恢復」在結果區最上方,官方限制在它之後、分數之前
  await expect(page.locator("#riskResult > :first-child")).toHaveClass("task-restored");
  await expect(page.locator("#riskResult .task-restored + .official-context")).toHaveCount(1);

  // 接著動任何一格:「已恢復」說完它要說的,拿掉
  await page.locator("#nightInput").check();
  await expect(page.locator("#riskResult .task-restored")).toHaveCount(0);
  await expect(page.locator("#riskResult .result-stale")).toBeVisible();
});

test("瀏覽器返回:任務原樣還在(可能走 bfcache,也可能重載,兩種都要對)", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await dajia121(page);

  await goToRules(page);
  // waitUntil: "commit"——走 bfcache 時頁面沒有重載,不會再有 load 事件
  await page.goBack({ waitUntil: "commit" });
  await expect(page).toHaveURL((url) => url.pathname === "/");

  await expectDajia121(page);
  // bfcache 還原時頁面根本沒卸載,不會有「已恢復」;重載時才有——這裡只要求有的話內容是對的
  const restored = page.locator("#riskResult .task-restored");
  if ((await restored.count()) > 0) await expect(restored).toHaveText(RESTORED);
});

test("同頁錨點:頁首「地圖」→「風險檢查」,沒有重載,狀態原樣,也不出現「已恢復」", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await dajia121(page);

  await page.evaluate(() => {
    (window as unknown as { __sameDocument: boolean }).__sameDocument = true;
  });
  await page.locator(".quick-nav a", { hasText: "地圖" }).click();
  await expect(page).toHaveURL(/#taichung-map$/);
  await page.locator(".quick-nav a", { hasText: "風險檢查" }).click();
  await expect(page).toHaveURL(/#risk-checker$/);

  // 同一份文件:標記還在,代表沒有重載
  expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
  await expectDajia121(page);
  await expect(page.locator("#riskResult .task-restored")).toHaveCount(0);
});

test("開新分頁:回到預設值(sessionStorage 不跨分頁)", async ({ page, context }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);
  await dajia121(page);

  const fresh = await context.newPage();
  await installMapMocks(fresh);
  await fresh.goto("/");

  await expect(fresh.locator("#altitudeInput")).toHaveValue("40");
  await expect(fresh.locator("#weightInput")).toHaveValue("249");
  await expect(fresh.locator("#districtInput")).not.toHaveValue("大甲區");
  await expect(fresh.locator("#riskResult")).toContainText("尚未產生結果");
  await expect(fresh.locator("#riskResult .official-context")).toHaveCount(0);
  await expect(fresh.locator("#riskResult .task-restored")).toHaveCount(0);
  await expect(fresh.locator("#heroRiskScore")).toHaveText("尚未評估");
});

test("改了重量沒送出就離開:回來時重量是改過的、分數是上一次的,標「條件已變更」——不悄悄重算成新分數", async ({
  page,
}) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中303");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("0");
  await page.locator("#weightInput").fill("2500");
  await expect(page.locator("#riskResult .result-stale")).toBeVisible();

  await goToRules(page);
  await backToRiskChecker(page);

  await expect(page.locator("#weightInput")).toHaveValue("2500");
  // 分數是 249 g 那一次的 0,不是 2500 g 重算出來的新分數
  await expect(page.locator("#riskResult .score-ring strong")).toHaveText("0");
  await expect(page.locator("#riskResult .result-stale")).toHaveText("條件已變更,請重新計算。下方仍是上一次的結果。");
  await expect(page.locator("#riskResult .score-ring")).toHaveClass(/is-stale/);
  await expect(page.locator("#heroRiskScore")).toHaveText("待重新計算");
  await expect(page.locator("#riskResult .task-restored")).toHaveText(RESTORED);

  // 使用者自己按下去,才算新分數
  await page.locator("#riskForm button.primary-action").click();
  const score = Number(await page.locator("#riskResult .score-ring strong").innerText());
  expect(score).toBeGreaterThan(0);
  await expect(page.locator("#riskResult .result-stale")).toHaveCount(0);
  await expect(page.locator("#riskResult .task-restored")).toHaveCount(0);
});

test("改了行政區就離開:回來時官方限制仍在,「地點已變更」也還在", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await page.locator("#mapZoneSelect").selectOption("中303");
  await page.locator("#mapDetailPanel [data-apply-map-zone]").first().click();
  await page.locator("#districtInput").selectOption("西屯區");
  await expect(page.locator("#riskResult .official-context__stale")).toBeVisible();

  await goToRules(page);
  await backToRiskChecker(page);

  await expect(page.locator("#districtInput")).toHaveValue("西屯區");
  await expect(page.locator("#riskResult .official-context")).toContainText("中303 大甲淨水廠");
  await expect(page.locator("#riskResult .official-context__stale")).toContainText("(大甲區)");
  await expect(page.locator("#heroOfficialState")).toHaveText("待重新查詢");
});

test("點座標帶入的「此查詢點命中」與座標也還原;座標只在 sessionStorage,不進網址", async ({ page }) => {
  await installMapMocks(page);
  await page.goto("/");
  await waitForAppReady(page);

  await jumpAndClick(page, { lon: 120.626902, lat: 24.339611 }, 15, [
    { layer: "official-zones-fill", min: 1 },
    { layer: "caa-airspace-fill", min: 1 },
  ]);
  await page.locator('#mapHitList details.hit[data-hit="zone:中303"] [data-apply-map-zone]').click();
  await expect(page.locator("#riskResult .official-context h3")).toHaveText("此查詢點命中 2 項公告");

  await goToRules(page);
  await backToRiskChecker(page);

  await expect(page.locator("#riskResult .official-context h3")).toHaveText("此查詢點命中 2 項公告");
  await expect(page.locator("#riskResult .official-context__where")).toContainText("查詢座標 24.33961, 120.62690");
  await expect(page.locator("#riskResult .official-context__list li")).toHaveCount(2);

  // 02 文件 A03:精確座標不進網址
  const url = new URL(page.url());
  expect(url.search).toBe("");
  expect(url.hash).toBe("#risk-checker");
  expect(page.url()).not.toMatch(/24\.33|120\.62/);
  // 草稿在 sessionStorage(分頁關掉就清)。localStorage 不在這裡斷言:地圖視角本來就存在那裡
  // (map/mapState.ts,計畫 22 之前就有),jumpAndClick 把鏡頭移到這一點,視角中心自然就是它。
  // 存的是地圖點擊反投影回來的座標(120.62690199999781…),用數值比,不用字串比
  const point = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem("taichung-drone-task-draft") ?? "{}").officialContext?.point as number[],
  );
  expect(point[0]).toBeCloseTo(120.626902, 5);
  expect(point[1]).toBeCloseTo(24.339611, 5);
});
