// 五個頁面(首頁、/rules、/checklist、/quiz、/tables)共用的外殼:CSS、service worker、
// 主題、頁首導覽的目前位置、頁尾。計畫 20 從 main.ts 抽出——在那之前整個網站只有一頁,
// 這些程式碼住在 main.ts 沒有問題;拆頁之後若讓五個 entry 各自複製一份,主題或頁尾改一邊
// 另一邊會靜默走樣(MAINTENANCE 規則 18 記的就是這種重複來源的腐爛)。
//
// CSS 的 import 放在這裡而不是各頁的 entry:三支的順序有意義(stage.css 覆寫 base.css 的
// .site-header),交給五個檔案各自維護順序遲早會有一份寫錯。各 entry 只要把 shell.ts 放在
// import 清單的第一行,順序就固定了。
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/stage.css"; // 計畫 18:舞台/工具列/側欄/header;必須在 base.css 之後
import { registerSW } from "virtual:pwa-register";

import { setHtml, setText } from "./core/dom.ts";
import { loadTheme, saveTheme } from "./core/store.ts";
import { metadata } from "./data/content.ts";
import { buildCaaSourceRef, buildOfficialSourceRef, loadDataVersions } from "./data/manifest.ts";
import { MOBILE_QUERY } from "./core/breakpoints.ts";
import type { PanelGroupPanel } from "./map/controllers/panelGroup.ts";
import { buildSourceListHtml } from "./sections/staticContent.ts";
import type { CaaManifest, ZonesManifest } from "./data/schema.ts";
import type { SourceRef } from "./types.ts";

export type Theme = "light" | "dark";

// PWA:新版 service worker 接管時重新載入頁面(vite.config.ts 的 injectRegister: false 有說明)。
// jsdom 沒有 navigator.serviceWorker,registerSW 會直接略過,單元測試不受影響。
registerSW({ immediate: true });

/** 由 mountShell 設定。地圖圖層顏色不吃 CSS 變數,只有首頁需要在主題切換時重繪。 */
let onThemeChange: ((theme: Theme) => void) | null = null;

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  const nextLabel = theme === "dark" ? "淺色模式" : "深色模式";
  const label = document.getElementById("themeLabel");
  if (label) label.textContent = nextLabel;
  // aria-label 必須包含可見文字(WCAG 2.5.3 Label in Name),故隨可見文字同步更新,
  // 不能只在 HTML 寫死一個不隨狀態變化的固定敘述。
  const button = document.getElementById("themeToggle");
  if (button) button.setAttribute("aria-label", `切換為${nextLabel}`);
  // 地圖圖層顏色寫在 MapLibre paint 屬性裡,不吃 CSS 變數,必須主動重繪;
  // 舊版沒有這一步,深色模式下 29 個區名維持近黑色幾乎看不見。
  onThemeChange?.(theme);
}

/**
 * 頁尾與 KPI 共用的來源清單。manifest 是非同步的,尚未到達時官方與民航局兩筆先不列出,
 * 絕不用 content.ts 裡寫死的舊數字頂替(那正是「兩個相距 40px 的數字互相打架」的來源)。
 */
export function buildAllSources(zones: ZonesManifest | null, caa: CaaManifest | null): SourceRef[] {
  const official = zones ? [buildOfficialSourceRef(zones)] : [];
  const caaRef = buildCaaSourceRef(caa);
  return [...metadata.sources, ...official, ...(caaRef ? [caaRef] : [])];
}

export function renderFooterSources(sources: SourceRef[]): void {
  setHtml("sourceList", buildSourceListHtml(sources));
}

/**
 * 子頁用:先以「只有靜態來源」渲染一次頁尾,manifest 到了再補上官方與民航局兩筆。
 * 首頁不要用這支——它自己管 manifest(還要餵 KPI 與資料橫幅),用它會多下載一次。
 */
export function loadFooterSources(): void {
  renderFooterSources(buildAllSources(null, null));
  // 靜態 import:manifest.ts 的 buildOfficialSourceRef / buildCaaSourceRef 本來就在這一檔
  // 靜態引用,再動態 import 同一個模組不會多切出一個 chunk(rolldown 會報
  // INEFFECTIVE_DYNAMIC_IMPORT),只是把同步的東西寫成非同步而已。
  loadDataVersions()
    .then((versions) => renderFooterSources(buildAllSources(versions.zones, versions.caa)))
    .catch((error: unknown) => {
      // 頁尾少兩筆來源不影響這一頁的功能,不要讓它變成整頁失敗
      console.error("資料版次載入失敗", error);
    });
}

/**
 * 標出導覽列裡「目前這一頁」。六條連結中有兩條(地圖、風險檢查)都指向首頁,
 * 只標第一條命中的,否則首頁會出現兩個 aria-current="page"。
 */
function markCurrentNavLink(): void {
  const here = window.location.pathname;
  let marked = false;
  document.querySelectorAll<HTMLAnchorElement>(".quick-nav a").forEach((link) => {
    link.removeAttribute("aria-current");
    if (marked) return;
    if (new URL(link.href).pathname !== here) return;
    link.setAttribute("aria-current", "page");
    marked = true;
  });
}

/**
 * 計畫 23(規格 S1):≤820px 時導覽收進「選單」鈕後面的面板。與 map/sheet.ts 的 MOBILE_QUERY 同值
 * (tests/shell.test.ts 釘住相等)——頁首與抽屜在同一個寬度換版面,不能各自漂移。
 */
// 同一個斷點(core/breakpoints.ts);名字保留,tests/shell.test.ts 仍然斷言它與 MOBILE_QUERY 相等
export const NAV_MENU_QUERY = MOBILE_QUERY;

/**
 * 選單鈕:APG 的 disclosure navigation 模式——button[aria-expanded][aria-controls] + 同一份 <nav>。
 * 不用 <dialog>(語意是對話框、VoiceOver 會唸「對話框」)、不用 popover(iOS 17+ 才有)、
 * 不加 role="menu"(連結導覽用 <nav> + <a>,VoiceOver 的連結轉子仍可用)。
 * 面板本身是 CSS 的事(stage.css .site-header.is-nav-open .quick-nav);>820 時鈕藏起來,
 * 這裡的監聽掛著也沒事——面板 display:none,按不到。
 */
function mountNavMenu(): PanelGroupPanel | null {
  const header = document.querySelector<HTMLElement>(".site-header");
  const button = document.getElementById("navToggle");
  const nav = document.getElementById("siteNav");
  if (!header || !button || !nav) return null;
  // 計畫 25 Task 1:頁首選單要能跟地圖的兩個面板互斥,開啟時通知 panelGroup
  const openListeners: (() => void)[] = [];
  const isOpen = (): boolean => header.classList.contains("is-nav-open");
  const setOpen = (open: boolean): void => {
    header.classList.toggle("is-nav-open", open);
    button.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) for (const listener of openListeners) listener();
  };
  button.addEventListener("click", () => {
    setOpen(!isOpen());
    // nav 在 DOM 裡排在按鈕前面:不把焦點移進去,Tab 會直接跳過剛打開的選單
    if (isOpen()) nav.querySelector<HTMLElement>("a")?.focus();
  });
  header.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isOpen()) return;
    setOpen(false);
    button.focus();
  });
  document.addEventListener("click", (event) => {
    if (isOpen() && !header.contains(event.target as Node)) setOpen(false);
  });
  // 同頁錨點(地圖、風險檢查)不會重載,面板要自己關;跨頁的連結關不關都會被卸載
  nav.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("a")) setOpen(false);
  });
  // 轉成桌機寬度時面板本來就藏掉了,但 aria-expanded 不能留著 true
  if (typeof window.matchMedia === "function") {
    const mql = window.matchMedia(NAV_MENU_QUERY);
    mql.addEventListener?.("change", () => {
      if (!mql.matches) setOpen(false);
    });
  }
  return {
    element: header,
    isOpen,
    close: () => setOpen(false),
    trigger: () => button,
    subscribe: (onOpen) => openListeners.push(onOpen),
  };
}

export interface ShellOptions {
  /** 主題切換後要跟著重畫的東西(首頁傳地圖圖層重繪)。 */
  onThemeChange?: (theme: Theme) => void;
}

export interface ShellHandle {
  /** 頁首選單。首頁把它交給 panelGroup 與地圖的兩個面板互斥;頁面沒有選單鈕時是 null */
  navMenu: PanelGroupPanel | null;
}

export function mountShell(options: ShellOptions = {}): ShellHandle {
  onThemeChange = options.onThemeChange ?? null;
  applyTheme(loadTheme());
  document.getElementById("themeToggle")?.addEventListener("click", () => {
    const next: Theme = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    saveTheme(next);
  });
  const navMenu = mountNavMenu();
  markCurrentNavLink();
  // 免責聲明原本在 index.html 與 content.ts 各寫一份,改一邊另一邊會靜默走樣
  setText("footerDisclaimer", metadata.disclaimer);
  return { navMenu };
}
