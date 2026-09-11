// 計畫 23:手機版量測。對一個網址以三個手機尺寸走一遍主要流程,每一步截圖並量規格 §0 表裡的元素,
// 輸出 JSON。正式站是「改前」,本機 dev 是「改後」,兩份並列就是驗收表(規則 21:看得見的改動要截圖量過)。
//
// 用法(預設對正式站):
//   node scripts/mobile-measure.mjs                              → .mobile-measure/prod.json + shots/prod/
//   node scripts/mobile-measure.mjs --url=http://localhost:5180 --name=task2
//   node scripts/mobile-measure.mjs --diff .mobile-measure/prod.json .mobile-measure/task2.json
//
// 正式站沒有 window.__taichungMap(只在 DEV 暴露),所以「查到結果」一律用「⋯」裡的場域下拉選 中303,
// 不點地圖。每一步都包 try/catch:改前的頁面沒有 #navToggle、沒有 data-sheet-state,量不到就記 null,
// 腳本要能同時對舊版與新版跑。.mobile-measure/ 在 .gitignore 裡(截圖大、數字機器相依),數字抄進
// commit 與 docs/ACCEPTANCE.md。
/* global document, window, getComputedStyle */ // page.evaluate 回呼在瀏覽器裡跑
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value] = arg.replace(/^--/, "").split("=");
    return [key, value ?? "true"];
  }),
);

if (process.argv[2] === "--diff") {
  const [, , , beforePath, afterPath] = process.argv;
  const before = JSON.parse(readFileSync(beforePath, "utf8"));
  const after = JSON.parse(readFileSync(afterPath, "utf8"));
  for (const size of Object.keys(after)) {
    console.log(`\n== ${size}`);
    const keys = new Set([...Object.keys(before[size] ?? {}), ...Object.keys(after[size] ?? {})]);
    for (const key of keys) {
      const a = JSON.stringify(before[size]?.[key] ?? null);
      const b = JSON.stringify(after[size]?.[key] ?? null);
      if (a !== b) console.log(`${key}\n  before: ${a}\n  after:  ${b}`);
    }
  }
  process.exit(0);
}

const url = (args.url ?? "https://taichung-drone-guide.pages.dev").replace(/\/$/, "");
const name = args.name ?? (args.url ? "local" : "prod");
const outDir = join(process.cwd(), ".mobile-measure");
const shotDir = join(outDir, "shots", name);
mkdirSync(shotDir, { recursive: true });

const SIZES = [
  { label: "375x812", width: 375, height: 812 },
  { label: "375x667", width: 375, height: 667 },
  { label: "812x375", width: 812, height: 375 },
];

/** 元素的 boundingBox(整數),不存在回 null */
async function box(page, selector) {
  const b = await page.locator(selector).first().boundingBox({ timeout: 1500 }).catch(() => null);
  return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null;
}

async function shot(page, file) {
  await page.screenshot({ path: join(shotDir, file) }).catch(() => {});
}

async function measureSize(browser, size) {
  const context = await browser.newContext({
    ...devices["iPhone 13"],
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: 2,
    locale: "zh-TW",
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const m = { url, errors };
  const step = async (label, fn) => {
    try {
      await fn();
    } catch (error) {
      m[`error:${label}`] = String(error).split("\n")[0];
    }
  };

  await page.goto(url + "/");
  await page.waitForSelector("#mapLayerToggles input", { state: "attached", timeout: 60000 });

  // 計畫 23 Task 4:署名「載入時」的樣子要在 load 後 5 秒內量到,先量再等
  await step("attributionOnLoad", async () => {
    m.attributionOnLoad = await box(page, ".maplibregl-ctrl-attrib");
    m.attributionClassOnLoad = await page.locator(".maplibregl-ctrl-attrib").getAttribute("class").catch(() => null);
    m.attributionTextOnLoad = await page.locator(".maplibregl-ctrl-attrib-inner").textContent().catch(() => null);
    m.zoomInName = await page.locator(".maplibregl-ctrl-zoom-in").getAttribute("aria-label").catch(() => null);
    m.attribButtonName = await page.locator(".maplibregl-ctrl-attrib-button").getAttribute("aria-label").catch(() => null);
    await shot(page, `${size.label}-00-load.png`);
  });

  await page.waitForTimeout(4000); // 與計畫 20 的量法相同:等 manifest、圖層與側欄都到齊

  await step("first", async () => {
    m.header = await box(page, ".site-header");
    m.nav = await page.evaluate(() => {
      const nav = document.querySelector(".quick-nav");
      if (!nav) return null;
      const links = [...nav.querySelectorAll("a")].map((a) => Math.round(a.getBoundingClientRect().right));
      return { visible: getComputedStyle(nav).display !== "none", scrollW: nav.scrollWidth, clientW: nav.clientWidth, lastRight: links.at(-1) };
    });
    m.navToggle = await box(page, "#navToggle");
    m.themeToggle = await box(page, "#themeToggle");
    m.toolbar = await box(page, ".map-toolbar");
    m.search = await box(page, "#mapSearchInput");
    m.searchFontSize = await page.locator("#mapSearchInput").evaluate((el) => getComputedStyle(el).fontSize).catch(() => null);
    m.more = await box(page, ".map-toolbar__more > summary");
    m.gps = await box(page, "#gpsLocateButton");
    m.attribution = await box(page, ".maplibregl-ctrl-attrib");
    m.attributionClass = await page.locator(".maplibregl-ctrl-attrib").getAttribute("class").catch(() => null);
    m.zoomButton = await box(page, ".maplibregl-ctrl-group button");
    m.layersButton = await box(page, "#mapLayersPopover > summary");
    m.sheet = await box(page, "#mapDetailPanel");
    m.sheetState = await page.locator("#mapDetailPanel").getAttribute("data-sheet-state").catch(() => null);
    m.sheetToggle = await box(page, "#mapSheetToggle");
    m.map = await box(page, "#map");
    m.mapVisible = m.map && m.sheet ? Math.max(0, Math.min(m.map.y + m.map.h, m.sheet.y, size.height) - Math.max(m.map.y, 0)) : null;
    m.pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    m.horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await shot(page, `${size.label}-01-first.png`);
  });

  await step("attributionAfter5s", async () => {
    await page.waitForTimeout(5200);
    m.attributionAfter5s = await box(page, ".maplibregl-ctrl-attrib");
    m.attributionClassAfter5s = await page.locator(".maplibregl-ctrl-attrib").getAttribute("class").catch(() => null);
  });

  // 點 ⓘ 展開署名(改前的頁面 5 秒後還是展開的,那就不點,量了就走)
  await step("attributionExpand", async () => {
    const wasOpen = (m.attributionClassAfter5s ?? "").includes("maplibregl-compact-show");
    if (!wasOpen) await page.locator(".maplibregl-ctrl-attrib-button").click();
    await page.waitForTimeout(300);
    m.attributionExpanded = await box(page, ".maplibregl-ctrl-attrib");
    m.attributionExpandedText = await page.locator(".maplibregl-ctrl-attrib-inner").textContent().catch(() => null);
    await shot(page, `${size.label}-02a-attrib-open.png`);
    if (!wasOpen) {
      await page.locator(".maplibregl-ctrl-attrib-button").click();
      await page.waitForTimeout(200);
    }
  });

  // 深色主題下的地圖控制項(規格 S9):量 computed style、截一張,再切回淺色讓後面的步驟不受影響
  await step("dark", async () => {
    await page.locator("#themeToggle").click();
    await page.waitForTimeout(300);
    m.dark = await page.evaluate(() => {
      const style = (selector, prop, pseudo) => {
        const el = document.querySelector(selector);
        return el ? getComputedStyle(el, pseudo).getPropertyValue(prop) : null;
      };
      return {
        groupBg: style(".maplibregl-ctrl-group", "background-color"),
        attribBg: style(".maplibregl-ctrl-attrib", "background-color"),
        attribColor: style(".maplibregl-ctrl-attrib", "color"),
        placeholder: style("#mapSearchInput", "color", "::placeholder"),
      };
    });
    await shot(page, `${size.label}-02b-dark.png`);
    await page.locator("#themeToggle").click();
    await page.waitForTimeout(300);
  });

  await step("navMenu", async () => {
    if (!m.navToggle) return;
    await page.locator("#navToggle").click();
    await page.waitForTimeout(300);
    m.navMenuLinks = await page.evaluate(() =>
      [...document.querySelectorAll(".quick-nav a")].map((a) => {
        const b = a.getBoundingClientRect();
        return { text: a.textContent.trim(), right: Math.round(b.right), h: Math.round(b.height), visible: b.height > 0 };
      }),
    );
    await shot(page, `${size.label}-02-nav-open.png`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    m.navMenuClosedByEscape = await page.locator("#navToggle").getAttribute("aria-expanded").then((v) => v === "false");
    m.navFocusAfterEscape = await page.evaluate(() => document.activeElement?.id ?? null);
  });

  await step("moreMenu", async () => {
    await page.locator(".map-toolbar__more > summary").click();
    await page.waitForTimeout(300);
    m.moreMenu = await box(page, ".map-toolbar__menu");
    // 選單在橫向會自己捲(Task 3 起 max-height + overflow: auto):先捲到最後一項再量,量的是「到不到得了」
    await page.locator("#mapResetView").scrollIntoViewIfNeeded().catch(() => {});
    m.moreMenuLastItem = await box(page, "#mapResetView");
    m.moreMenuLastItemInViewport = m.moreMenuLastItem ? m.moreMenuLastItem.y + m.moreMenuLastItem.h <= size.height : null;
    // 「在視窗內」不等於「點得到」:812×375 時選單下半截曾被抽屜蓋住,拿 elementFromPoint 量命中目標
    m.moreMenuLastItemHittable = await page
      .locator("#mapResetView")
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      })
      .catch(() => null);
    await shot(page, `${size.label}-03-more-open.png`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    m.moreClosedByEscape = !(await page.locator(".map-toolbar__more").evaluate((d) => d.open));
    m.moreFocusAfterEscape = await page.evaluate(() => document.activeElement?.tagName ?? null);
    if (!m.moreClosedByEscape) await page.locator(".map-toolbar__more > summary").click();
  });

  await step("layers", async () => {
    await page.locator("#mapLayersPopover > summary").click();
    await page.waitForTimeout(300);
    m.layersPanel = await box(page, ".map-layers__panel");
    m.layersPanelInsideStage = m.layersPanel && m.header ? m.layersPanel.y >= m.header.y + m.header.h : null;
    m.layersNote = await page.locator(".map-layers__note").textContent().catch(() => null);
    m.layerToggleRow = await box(page, "#mapLayerToggles label");
    await shot(page, `${size.label}-04-layers-open.png`);
    await page.locator("#mapLayersPopover > summary").click();
    await page.waitForTimeout(200);
  });

  await step("selectZone", async () => {
    const select = page.locator("#mapZoneSelect");
    if (!(await select.isVisible())) await page.locator(".map-toolbar__more > summary").click();
    await select.selectOption("中303");
    await page.waitForTimeout(800);
    if (await page.locator(".map-toolbar__more").evaluate((d) => d.open)) await page.locator(".map-toolbar__more > summary").click();
    await page.waitForTimeout(300);
    // fitBounds 的相機動畫途中 boundingBox 偶爾拿不到(375×812 對正式站實測一次 null),等一下再量一次
    m.sheetAfterSelect = (await box(page, "#mapDetailPanel")) ?? (await page.waitForTimeout(800), await box(page, "#mapDetailPanel"));
    m.sheetStateAfterSelect = await page.locator("#mapDetailPanel").getAttribute("data-sheet-state").catch(() => null);
    m.sheetToggleAfterSelect = await box(page, "#mapSheetToggle");
    m.sheetToggleText = await page.locator("#mapSheetToggle").innerText().catch(() => null);
    m.sheetSize = await box(page, "#mapSheetSize");
    m.applyButton = await box(page, "#mapDetailPanel [data-apply-map-zone]");
    m.firstHitSummary = await box(page, "#mapHitList details.hit > summary");
    m.layersButtonAfterSelect = await box(page, "#mapLayersPopover > summary");
    m.zoomAfterSelect = await box(page, ".maplibregl-ctrl-group");
    m.mapOperableAfterSelect = m.sheetAfterSelect && m.toolbar ? m.sheetAfterSelect.y - (m.toolbar.y + m.toolbar.h) : null;
    await shot(page, `${size.label}-05-after-select.png`);
  });

  await step("sheetStates", async () => {
    const sheetState = () => page.locator("#mapDetailPanel").getAttribute("data-sheet-state").catch(() => null);
    if (m.sheetStateAfterSelect === "half") {
      // 新版(計畫 23 Task 5):選場域後已自動 half → 「完整結果」→ full → 「收合結果」→ peek
      await page.locator("#mapSheetSize").click();
      await page.waitForTimeout(400);
      m.sheetAfterSize = await box(page, "#mapDetailPanel");
      m.sheetStateAfterSize = await sheetState();
      m.footVisible = await page.locator("#mapDetailPanel .map-sheet__foot").isVisible().catch(() => null);
      await shot(page, `${size.label}-07-after-size.png`);
      await page.locator("#mapSheetToggle").click();
      await page.waitForTimeout(400);
      m.sheetAfterCollapse = await box(page, "#mapDetailPanel");
      m.sheetStateAfterCollapse = await sheetState();
      m.sheetBodyInertAfterCollapse = await page.locator("#mapSheetBody").evaluate((el) => el.inert).catch(() => null);
      await shot(page, `${size.label}-06-after-collapse.png`);
    } else {
      // 舊版:選完只露一行,把手一次展開到 72vh,再收回
      await page.locator("#mapSheetToggle").click();
      await page.waitForTimeout(400);
      m.sheetAfterToggle = await box(page, "#mapDetailPanel");
      m.sheetStateAfterToggle = await sheetState();
      m.footVisible = await page.locator("#mapDetailPanel .map-sheet__foot").isVisible().catch(() => null);
      await shot(page, `${size.label}-06-after-toggle.png`);
      await page.locator("#mapSheetToggle").click();
      await page.waitForTimeout(400);
      m.sheetAfterCollapse = await box(page, "#mapDetailPanel");
    }
  });

  await step("belowMap", async () => {
    m.kpiGrid = await box(page, "#kpiGrid");
    m.kpiCard = await box(page, "#kpiGrid .kpi-card");
    m.riskForm = await box(page, "#riskForm");
    m.toggleLabel = await box(page, ".toggle-grid label");
    await page.evaluate(() => document.getElementById("kpiGrid")?.scrollIntoView());
    await page.waitForTimeout(300);
    await shot(page, `${size.label}-08-kpi.png`);
    await page.evaluate(() => document.getElementById("riskForm")?.scrollIntoView());
    await page.waitForTimeout(300);
    await shot(page, `${size.label}-09-risk-form.png`);
  });

  await context.close();
  return m;
}

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const result = {};
for (const size of SIZES) {
  result[size.label] = await measureSize(browser, size);
  console.log(`${size.label} 量完`);
}
await browser.close();
const outFile = join(outDir, `${name}.json`);
writeFileSync(outFile, JSON.stringify(result, null, 1));
console.log(`寫入 ${outFile};截圖在 ${shotDir}`);
console.log(JSON.stringify(result["375x812"], null, 1));
