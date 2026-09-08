// 計畫 20 抽出的五頁共用外殼。這一支存在的理由:shell.ts 是「五個 entry 都會跑的第一段
// 程式」,壞掉的話是五頁一起壞,而 E2E 只會告訴你「某一頁的某個元素不見了」。
// 純函式(buildAllSources)與 DOM 行為(主題、頁尾、導覽目前位置)在這裡鎖住。
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyTheme, buildAllSources, mountShell, renderFooterSources } from "../src/shell.ts";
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
    '  <nav class="quick-nav">',
    '    <a href="./#taichung-map">地圖</a>',
    '    <a href="./#risk-checker">風險檢查</a>',
    '    <a href="./rules">法規</a>',
    '    <a href="./checklist">Checklist</a>',
    '    <a href="./quiz">測驗</a>',
    '    <a href="./tables">資料表</a>',
    "  </nav>",
    '  <button id="themeToggle" aria-label="切換為深色模式"><span id="themeLabel">深色模式</span></button>',
    "</header>",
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
