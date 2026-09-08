// Cloudflare Pages 以 public/_headers 設定回應標頭;Vite 會把 public/ 原樣複製進 dist/。
// 規則要對:資料檔會隨官方公告更新,不能永久快取;assets 檔名含 hash,可以。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
// 前面補一個換行,讓「檔案第一條規則」與其他規則用同一種方式定位
const headers = "\n" + readFileSync(resolve(here, "../public/_headers"), "utf-8").replace(/\r\n/g, "\n");

function ruleFor(path: string): string {
  const index = headers.indexOf(`\n${path}\n`);
  expect(index, `缺少 ${path} 的規則`).toBeGreaterThanOrEqual(0);
  const rest = headers.slice(index + path.length + 2);
  return rest.split(/\n(?=\S)/)[0]!;
}

describe("public/_headers", () => {
  it("資料檔短快取且必須重新驗證(官方公告會更新)", () => {
    expect(ruleFor("/data/*")).toMatch(/Cache-Control:.*max-age=3600.*must-revalidate/);
  });
  it("hash 命名的 assets 永久快取", () => {
    expect(ruleFor("/assets/*")).toMatch(/immutable/);
  });
  it("入口 HTML 與 sw.js 不快取,PWA 才能更新", () => {
    // 「/」是使用者實際拿到 HTML 的路徑;Pages 把 /index.html 308 轉址到它,
    // 所以只寫 /index.html 規則會套在轉址回應上而不是內容上(部署後驗證抓到過)。
    expect(ruleFor("/")).toMatch(/no-cache/);
    expect(ruleFor("/index.html")).toMatch(/no-cache/);
    expect(ruleFor("/sw.js")).toMatch(/no-cache/);
  });
  it("計畫 20 的四個子頁面 HTML 同樣不快取(兩種路徑都要,理由同 / 與 /index.html)", () => {
    for (const slug of ["rules", "checklist", "quiz", "tables"]) {
      expect(ruleFor(`/${slug}`)).toMatch(/no-cache/);
      expect(ruleFor(`/${slug}.html`)).toMatch(/no-cache/);
    }
  });
  it("robots.txt 與 sitemap.xml 短快取(爬蟲會重抓,不必永久)", () => {
    expect(ruleFor("/robots.txt")).toMatch(/max-age=3600/);
    expect(ruleFor("/sitemap.xml")).toMatch(/max-age=3600/);
  });
  it("基本安全標頭", () => {
    expect(ruleFor("/*")).toMatch(/X-Content-Type-Options: nosniff/);
    expect(ruleFor("/*")).toMatch(/Referrer-Policy/);
  });
});
