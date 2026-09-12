// 計畫 20 抽出的五頁共用外殼。這一支存在的理由:shell.ts 是「五個 entry 都會跑的第一段
// 程式」,壞掉的話是五頁一起壞,而 E2E 只會告訴你「某一頁的某個元素不見了」。
// 純函式(buildAllSources)與 DOM 行為(主題、頁尾、導覽目前位置)在這裡鎖住。
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyTheme, buildAllSources, mountShell, NAV_MENU_QUERY, renderFooterSources } from "../src/shell.ts";
import { MOBILE_QUERY } from "../src/map/sheet.ts";
import { metadata } from "../src/data/content.ts";
import type { CaaManifest, ZonesManifest } from "../src/data/schema.ts";

const zones = {
  announcementVersion: "115年度第2次修正",
  announcedAt: "2026-07-23",
  effectiveAt: "2026-07-24",
  sourceUrl: "https://example.gov.tw/announcement",
  zoneCount: 517,
  featureCount: 514,
} as unknown as ZonesManifest;

const caa = {
  source: "交通部民航局 dronegis",
  sourceUrl: "https://example.gov.tw/caa",
  featureCount: 4,
  fetchedAt: "2026-09-04T00:00:00Z",
} as unknown as CaaManifest;

// 五頁共用的最小骨架:mountShell 會寫 #footerDisclaimer(byId 找不到會拋),
// 導覽的六條連結要與 index.html 一致才測得到「兩條都指向首頁時只標第一條」。
function mountDom(): void {
  document.documentElement.removeAttribute("data-theme");
  document.body.innerHTML = [
    '<header class="site-header">',
    '  <nav class="quick-nav" id="siteNav">',
    '    <a href="./#taichung-map">地圖</a>',
    '    <a href="./#risk-checker">風險檢查</a>',
    '    <a href="./rules">法規</a>',
    '    <a href="./checklist">Checklist</a>',
    '    <a href="./quiz">測驗</a>',
    '    <a href="./tables">資料表</a>',
    "  </nav>",
    '  <button id="themeToggle" aria-label="切換為深色模式"><span id="themeLabel">深色模式</span></button>',
    '  <button id="navToggle" type="button" aria-expanded="false" aria-controls="siteNav">選單</button>',
    "</header>",
    '<main id="main"><p>外面</p></main>',
    '<footer class="site-footer"><p id="footerDisclaimer"></p><ul id="sourceList"></ul></footer>',
  ].join("");
}

beforeEach(() => {
  localStorage.clear();
  mountDom();
});

describe("buildAllSources", () => {
  it("manifest 還沒到:只有靜態來源,不憑空宣稱有官方與民航局那兩筆", () => {
    const sources = buildAllSources(null, null);
    expect(sources).toEqual(metadata.sources);
  });

  it("manifest 到齊:靜態來源之後接上官方公告與民航局兩筆", () => {
    const sources = buildAllSources(zones, caa);
    expect(sources).toHaveLength(metadata.sources.length + 2);
    expect(sources[metadata.sources.length]?.name).toContain("2026-07-24 生效");
    expect(sources[metadata.sources.length]?.note).toContain("517 處");
    expect(sources[sources.length - 1]?.name).toContain("民用航空局");
    expect(sources[sources.length - 1]?.note).toContain("2026-09-04");
  });

  it("只有場域 manifest:民航局那筆不出現(圖層取不到不能靜默假裝有)", () => {
    expect(buildAllSources(zones, null)).toHaveLength(metadata.sources.length + 1);
  });
});

describe("renderFooterSources", () => {
  it("寫進 #sourceList,而且逸出 HTML", () => {
    renderFooterSources([{ name: "<b>來源</b>", url: "https://example.com/?a=1&b=2" } as never]);
    const anchor = document.querySelector("#sourceList li a");
    expect(anchor?.textContent).toBe("<b>來源</b>");
    expect(anchor?.getAttribute("href")).toBe("https://example.com/?a=1&b=2");
  });
});

describe("applyTheme", () => {
  it("同步 data-theme、可見文字與 aria-label(WCAG 2.5.3 Label in Name)", () => {
    applyTheme("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.getElementById("themeLabel")?.textContent).toBe("淺色模式");
    expect(document.getElementById("themeToggle")?.getAttribute("aria-label")).toBe("切換為淺色模式");

    applyTheme("light");
    expect(document.getElementById("themeLabel")?.textContent).toBe("深色模式");
    expect(document.getElementById("themeToggle")?.getAttribute("aria-label")).toBe("切換為深色模式");
  });
});

describe("mountShell", () => {
  it("主題鈕切換、持久化,並通知呼叫端重繪(首頁用來重畫地圖圖層)", () => {
    const onThemeChange = vi.fn();
    mountShell({ onThemeChange });
    expect(onThemeChange).toHaveBeenCalledWith("light");

    document.getElementById("themeToggle")?.click();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(onThemeChange).toHaveBeenLastCalledWith("dark");

    // 重新掛一次:讀得回剛剛存的主題
    mountDom();
    mountShell();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("免責聲明由 content.ts 單一來源寫入(HTML 裡是空的)", () => {
    mountShell();
    expect(document.getElementById("footerDisclaimer")?.textContent).toBe(metadata.disclaimer);
  });

  it("導覽只標一條 aria-current;首頁有兩條連到自己,標第一條", () => {
    mountShell();
    const marked = [...document.querySelectorAll('.quick-nav a[aria-current="page"]')];
    expect(marked).toHaveLength(1);
    expect(marked[0]?.textContent).toBe("地圖");
  });

  it("在子頁只標那一頁;沒有任何一條該被標時就都不標", () => {
    window.history.pushState({}, "", "/quiz");
    mountShell();
    let marked = [...document.querySelectorAll('.quick-nav a[aria-current="page"]')];
    expect(marked).toHaveLength(1);
    expect(marked[0]?.textContent).toBe("測驗");

    window.history.pushState({}, "", "/not-a-page");
    mountShell();
    marked = [...document.querySelectorAll('.quick-nav a[aria-current="page"]')];
    expect(marked).toHaveLength(0);

    window.history.pushState({}, "", "/");
  });
});

// ---- 計畫 23(規格 S1):≤820 的選單鈕。jsdom 沒有 matchMedia、沒有版面,這裡鎖的是狀態與焦點,
// 面板看不看得到由 stage.css 與 e2e 守。 ----
describe("mountNavMenu(選單鈕)", () => {
  const header = () => document.querySelector(".site-header")!;
  const button = () => document.getElementById("navToggle")!;
  const isOpen = () => header().classList.contains("is-nav-open") && button().getAttribute("aria-expanded") === "true";

  it("與抽屜用同一個斷點字串(頁首與抽屜要在同一個寬度換版面)", () => {
    expect(NAV_MENU_QUERY).toBe(MOBILE_QUERY);
  });

  it("點鈕:class 與 aria-expanded 同步打開,焦點移到第一條連結;再點關閉", () => {
    mountShell();
    expect(isOpen()).toBe(false);
    button().click();
    expect(isOpen()).toBe(true);
    expect(document.activeElement?.textContent).toBe("地圖");
    button().click();
    expect(isOpen()).toBe(false);
  });

  it("Escape:關閉,焦點回到鈕;沒開著時 Escape 不做事", () => {
    mountShell();
    button().click();
    document.querySelector<HTMLElement>("#siteNav a")!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(button());
    // 沒開著:不動
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(isOpen()).toBe(false);
  });

  it("點面板外面:關閉;點鈕自己或面板裡面:不算外面", () => {
    mountShell();
    button().click();
    document.querySelector<HTMLElement>("#siteNav")!.click();
    expect(isOpen()).toBe(true);
    document.querySelector<HTMLElement>("main p")!.click();
    expect(isOpen()).toBe(false);
  });

  it("點連結:關閉(同頁錨點不會重載,面板得自己關)", () => {
    mountShell();
    button().click();
    // jsdom 沒有實作導覽;擋掉預設動作,只看面板有沒有關
    document.addEventListener("click", (event) => event.preventDefault(), { capture: true, once: true });
    document.querySelector<HTMLElement>('#siteNav a[href="./#risk-checker"]')!.click();
    expect(isOpen()).toBe(false);
  });

  it("頁面沒有選單鈕(舊標記)時不拋錯,主題與頁尾照常掛上", () => {
    document.getElementById("navToggle")!.remove();
    expect(() => mountShell()).not.toThrow();
    expect(document.getElementById("footerDisclaimer")?.textContent).toBe(metadata.disclaimer);
  });

  // 計畫 25 Task 1:首頁把這個 handle 交給 panelGroup,和「⋯」與「圖層」互斥
  it("回傳的 navMenu handle:開啟時通知訂閱者,close() 會關掉面板", () => {
    const { navMenu } = mountShell();
    expect(navMenu).not.toBeNull();
    const onOpen = vi.fn();
    navMenu!.subscribe(onOpen);
    button().click();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(navMenu!.isOpen()).toBe(true);
    navMenu!.close();
    expect(isOpen()).toBe(false);
    expect(navMenu!.trigger()).toBe(button());
  });

  it("沒有選單鈕的頁面回傳 navMenu = null", () => {
    document.getElementById("navToggle")!.remove();
    expect(mountShell().navMenu).toBeNull();
  });
});
