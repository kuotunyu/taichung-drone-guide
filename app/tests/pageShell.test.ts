// 計畫 20 把網站從一頁變成五頁,頁首與頁尾因此在五個 HTML 檔裡各存在一份。
// 重複的來源會腐爛(MAINTENANCE 規則 18 記的就是這件事):改了 index.html 的導覽卻忘了
// 另外四個,使用者從子頁點過去就會少一條連結,而任何單頁的測試都看不出來。
// 這支測試就是那份重複的圍欄——五份必須逐字相同。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..");

const PAGES = ["index", "rules", "checklist", "quiz", "tables"] as const;
const SUB_PAGES = ["rules", "checklist", "quiz", "tables"] as const;

const html = Object.fromEntries(
  PAGES.map((name) => [name, readFileSync(resolve(appRoot, name + ".html"), "utf-8").replace(/\r\n/g, "\n")]),
) as Record<(typeof PAGES)[number], string>;

function block(source: string, tag: "header" | "footer"): string {
  const open = source.indexOf("<" + tag + ' class="site-' + tag + '">');
  expect(open, "找不到 <" + tag + ">").toBeGreaterThanOrEqual(0);
  const closeTag = "</" + tag + ">";
  const close = source.indexOf(closeTag, open);
  expect(close, "找不到 " + closeTag).toBeGreaterThan(open);
  return source.slice(open, close + closeTag.length);
}

describe("五個頁面的共用外殼", () => {
  it("頁首在五份 HTML 裡逐字相同", () => {
    const reference = block(html.index, "header");
    // sanity:抓到的真的是頁首,不是別的東西(側欄裡也有 <header>/<footer>)
    expect(reference).toContain("quick-nav");
    expect(reference).toContain("themeToggle");
    for (const name of PAGES) {
      expect(block(html[name], "header"), name + ".html 的頁首與 index.html 不一致").toBe(reference);
    }
  });

  // 計畫 24 Task 4:安全區的內距寫在 CSS,但**只有 viewport-fit=cover 才會讓視窗含瀏海與 home indicator**。
  // 少一頁沒加,那一頁在 iPhone 上就是另一種行為(而且是「看起來正常、其實沒進安全區」的那種靜默不一致)。
  it("五頁的 viewport meta 逐字相同,而且含 viewport-fit=cover", () => {
    const expected =
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />';
    for (const name of PAGES) {
      expect(html[name], name + ".html 的 viewport meta 不一致").toContain(expected);
    }
  });

  // 計畫 23:選單鈕與它控制的 nav 是 shell.ts mountNavMenu 用 id 找的,五頁少一個就是那一頁沒有選單
  it("頁首有選單鈕,aria-controls 指向導覽的 id(≤820 由 shell.ts 切換)", () => {
    const reference = block(html.index, "header");
    expect(reference).toContain('<nav class="quick-nav" id="siteNav"');
    expect(reference).toContain('id="navToggle"');
    expect(reference).toContain('aria-controls="siteNav"');
    expect(reference).toContain('aria-expanded="false"');
    // DOM 順序 h1 → nav → 主題鈕 → 選單鈕:桌機視覺順序 = DOM 順序,焦點順序才不會跳
    expect(reference.indexOf('id="siteNav"')).toBeLessThan(reference.indexOf('id="themeToggle"'));
    expect(reference.indexOf('id="themeToggle"')).toBeLessThan(reference.indexOf('id="navToggle"'));
  });

  it("頁尾在五份 HTML 裡逐字相同", () => {
    const reference = block(html.index, "footer");
    expect(reference).toContain("footerDisclaimer");
    expect(reference).toContain("sourceList");
    for (const name of PAGES) {
      expect(block(html[name], "footer"), name + ".html 的頁尾與 index.html 不一致").toBe(reference);
    }
  });

  it("導覽六條:相對連結,在首頁是同文件錨點、在子頁是跨文件導覽", () => {
    const nav = block(html.index, "header");
    const links = [...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m): [string, string] => [m[1]!, m[2]!]);
    expect(links).toEqual([
      ["./#taichung-map", "地圖"],
      ["./#risk-checker", "風險檢查"],
      ["./rules", "法規"],
      ["./checklist", "Checklist"],
      ["./quiz", "測驗"],
      ["./tables", "資料表"],
    ]);
    // 絕對路徑(/rules)也會動,但相對路徑才能讓 dist/ 維持「拖到任意子路徑都能跑」
    // 的性質——那正是 vite.config.ts base: "./" 的理由,別改成絕對路徑。
    for (const [href] of links) expect(href.startsWith("./"), href).toBe(true);
  });

  it("每一頁載入自己的 entry,而且只有一支", () => {
    for (const name of PAGES) {
      const scripts = [...html[name].matchAll(/<script type="module" src="([^"]+)"><\/script>/g)].map((m) => m[1]);
      const expected = name === "index" ? "/src/main.ts" : "/src/pages/" + name + ".ts";
      expect(scripts, name + ".html").toEqual([expected]);
    }
  });

  it("四個子頁面各有自己的 title / description / canonical / og:url", () => {
    const seen = new Set<string>();
    for (const name of SUB_PAGES) {
      const source = html[name];
      const title = /<title>([^<]+)<\/title>/.exec(source)?.[1];
      expect(title, name + " 缺 title").toBeTruthy();
      expect(seen.has(title!), name + " 的 title 與其他頁重複:" + title).toBe(false);
      seen.add(title!);

      expect(source, name + " 缺 canonical").toContain(
        '<link rel="canonical" href="https://taichung-drone-guide.pages.dev/' + name + '" />',
      );
      expect(source, name + " 的 og:url 不對").toContain(
        '<meta property="og:url" content="https://taichung-drone-guide.pages.dev/' + name + '" />',
      );
      expect(/<meta name="description" content="[^"]{10,}" \/>/.test(source), name + " 缺 description").toBe(true);
    }
  });

  it("子頁不含地圖容器(maplibre 是最大的 chunk,不該被子頁拖下來)", () => {
    for (const name of SUB_PAGES) {
      expect(html[name], name).not.toContain('id="map"');
      expect(html[name], name).not.toContain("maplibre");
    }
  });

  it("checklist 與 quiz 已拆掉收合外殼", () => {
    for (const name of ["checklist", "quiz"] as const) {
      expect(html[name], name).not.toContain("section-fold");
      expect(html[name], name).not.toContain("fold-badge");
    }
  });
});
