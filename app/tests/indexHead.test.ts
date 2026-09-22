// index.html <head> 的契約:有 canonical 與 og 卡片,而且文案裡不准出現版次/日期/處數
// (docs/MAINTENANCE.md 維護規則 3——這些值只能來自 manifest,寫在 meta 裡一換期就錯)。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(resolve(here, "../index.html"), "utf-8");
const head = html.slice(0, html.indexOf("</head>"));
const pkg = JSON.parse(readFileSync(resolve(here, "../package.json"), "utf-8")) as { scripts: Record<string, string> };
const siteUrl = /https:\/\/\S+/.exec(pkg.scripts["deploy:verify"] ?? "")?.[0];

function meta(attr: "name" | "property", key: string): string | null {
  const match = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`).exec(head);
  return match?.[1] ?? null;
}

describe("index.html <head>", () => {
  it("canonical 指向正式網址", () => {
    expect(head).toContain(`<link rel="canonical" href="${siteUrl}/" />`);
  });

  it("og 卡片齊全", () => {
    expect(meta("property", "og:type")).toBe("website");
    expect(meta("property", "og:title")).toBeTruthy();
    expect(meta("property", "og:description")).toBeTruthy();
    expect(meta("property", "og:url")).toBe(`${siteUrl}/`);
    expect(meta("property", "og:image")).toBe(`${siteUrl}/icons/icon-512.png`);
    expect(meta("property", "og:locale")).toBe("zh_TW");
    expect(meta("name", "twitter:card")).toBe("summary");
  });

  it("preconnect 底圖主機(MapLibre 要等 JS 執行才會開始連線,先握手省一段)", () => {
    expect(head).toContain('<link rel="preconnect" href="https://tiles.openfreemap.org" crossorigin />');
    expect(head).toContain('<link rel="dns-prefetch" href="https://tiles.openfreemap.org" />');
  });

  it("meta 文案不含寫死的版次、日期、處數", () => {
    for (const key of ["description", "og:title", "og:description"]) {
      const value = meta(key === "description" ? "name" : "property", key) ?? "";
      expect(value, key).not.toMatch(/\d{3,}\s*處|20\d\d|1\d\d\s*年/);
    }
  });
});
