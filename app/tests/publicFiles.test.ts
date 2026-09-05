// 線上曾經任何不存在的路徑都回 200 + index.html(Cloudflare Pages 的 SPA 模式)。
// 這三個檔案是退出 SPA 模式與讓爬蟲正確讀站的最低配備;網址只從 package.json 讀,不再寫死一次。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(here, "../public");
const read = (name: string) => readFileSync(resolve(publicDir, name), "utf-8");

const pkg = JSON.parse(readFileSync(resolve(here, "../package.json"), "utf-8")) as {
  scripts: Record<string, string>;
};
const siteUrl = /https:\/\/\S+/.exec(pkg.scripts["deploy:verify"] ?? "")?.[0];

describe("public/ 的爬蟲與 404 檔", () => {
  it("package.json 的 deploy:verify 帶著正式網址(其他測試以它為唯一來源)", () => {
    expect(siteUrl).toMatch(/^https:\/\/[a-z0-9.-]+\.pages\.dev$/);
  });

  it("404.html:繁中、noindex、有回首頁連結", () => {
    const html = read("404.html");
    expect(html).toContain('<html lang="zh-Hant">');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toContain('href="/"');
    // 不能長成一個假的首頁:不得載入 app 的 script
    expect(html).not.toMatch(/<script/);
  });

  it("robots.txt:允許全部、指向 sitemap", () => {
    const text = read("robots.txt");
    expect(text).toMatch(/^User-agent: \*$/m);
    expect(text).toMatch(/^Allow: \/$/m);
    expect(text).toContain(`Sitemap: ${siteUrl}/sitemap.xml`);
  });

  it("sitemap.xml:單一網址 = 正式網址", () => {
    const xml = read("sitemap.xml");
    expect(xml).toContain("<urlset");
    expect(xml).toContain(`<loc>${siteUrl}/</loc>`);
    expect((xml.match(/<loc>/g) ?? []).length).toBe(1);
  });
});
