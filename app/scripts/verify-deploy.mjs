// 部署後驗證:對公開網址做三件事——(1) 標頭是否照 _headers 生效;(2) 資料版次與 repo 一致;
// (3) 真瀏覽器載入後關鍵 UI 存在。用法:node scripts/verify-deploy.mjs https://taichung-drone-guide.pages.dev
//
// 為什麼要有這支:部署是「本地 build 的產物被搬到別的伺服器」,中間任何一步出錯
// (檔案漏傳、_headers 沒生效、部署的是舊 dist)在本地測試都看不出來。
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const base = process.argv[2]?.replace(/\/$/, "");
if (!base) {
  console.error("用法:node scripts/verify-deploy.mjs <https://網址>");
  process.exit(2);
}
let failures = 0;
const check = (ok, message) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${message}`);
  if (!ok) failures += 1;
};

// (1) 標頭
const dataHead = await fetch(`${base}/data/zones-manifest.json`, { method: "HEAD" });
check(/max-age=3600/.test(dataHead.headers.get("cache-control") ?? ""), "/data/* Cache-Control 含 max-age=3600");
// 查 `/` 而不是 `/index.html`:Pages 把後者 308 轉址到前者,量 /index.html 只會量到
// 轉址回應的標頭,量不到使用者真正收到的那份 HTML。
const indexHead = await fetch(`${base}/`, { method: "HEAD" });
check(/no-cache/.test(indexHead.headers.get("cache-control") ?? ""), "/ Cache-Control no-cache");
check(indexHead.headers.get("x-content-type-options") === "nosniff", "X-Content-Type-Options nosniff");

// (1b) 軟 404 已修:不存在的路徑必須回 404,爬蟲檔必須是對的型別。
// 這四項是本地測不出來的——publicFiles.test.ts 只能證明檔案在 public/,
// 「Pages 有沒有因此退出 SPA 模式」只有對線上端點打才知道。
const robots = await fetch(`${base}/robots.txt`);
check(
  robots.ok && /text\/plain/.test(robots.headers.get("content-type") ?? "") && /User-agent/.test(await robots.text()),
  "/robots.txt 是純文字且含 User-agent",
);
const sitemap = await fetch(`${base}/sitemap.xml`);
check(sitemap.ok && /xml/.test(sitemap.headers.get("content-type") ?? ""), "/sitemap.xml 存在且為 XML");
const missingPage = await fetch(`${base}/this-path-does-not-exist-9f3a`);
check(missingPage.status === 404, `不存在的路徑回 404(實得 ${missingPage.status})`);
const missingData = await fetch(`${base}/data/nope.json`);
check(missingData.status === 404, `不存在的資料檔回 404(實得 ${missingData.status})`);

// (1c) 計畫 20 的四個子頁面。Cloudflare Pages 把根目錄的 rules.html 供在 /rules,
// 這件事本地測不出來(vite preview 的路由規則和 Pages 不一樣),只有對線上端點打才知道。
const SUB_PAGES = [
  { slug: "rules", heading: "法規懶人包" },
  { slug: "checklist", heading: "飛行前 checklist" },
  { slug: "quiz", heading: "安全知識測驗" },
  { slug: "tables", heading: "資料表" },
];
for (const { slug } of SUB_PAGES) {
  const head = await fetch(`${base}/${slug}`, { method: "HEAD" });
  check(head.status === 200, `/${slug} 回 200(實得 ${head.status})`);
  check(/no-cache/.test(head.headers.get("cache-control") ?? ""), `/${slug} Cache-Control no-cache`);
}

// (2) 資料版次與本地 repo 一致
const local = JSON.parse(readFileSync(new URL("../public/data/zones-manifest.json", import.meta.url), "utf8"));
const remote = await (await fetch(`${base}/data/zones-manifest.json`)).json();
check(remote.announcementVersion === local.announcementVersion, `遠端版次 ${remote.announcementVersion} == 本地`);
check(remote.zoneCount === local.zoneCount, `遠端處數 ${remote.zoneCount} == 本地 ${local.zoneCount}`);
check(
  remote.files["no-fly-zones.geojson"].sha256 === local.files["no-fly-zones.geojson"].sha256,
  "no-fly-zones.geojson sha256 一致",
);

// (3) 真瀏覽器
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base, { waitUntil: "domcontentloaded" });
// 圖例在預設收合的浮窗裡(計畫 18),等 attached 不等 visible;count 檢查不受影響
await page.waitForSelector("#mapLegend li", { state: "attached", timeout: 60_000 });
check((await page.locator("#zoneCount").textContent())?.trim() === String(local.zoneCount), "hero 處數 = manifest");
check((await page.locator("#mapDataStatus").textContent())?.includes(local.announcementVersion) === true, "橫幅含版次");
check((await page.locator("#mapLayerToggles input").count()) === 4, "四個圖層開關");
check((await page.locator("#gpsResult").textContent())?.includes("尚未查詢") === true, "GPS 卡片就緒");
// 官方場域下拉(計畫 04):514 處 + 民航局 4 處,是鍵盤使用者的唯一入口
check((await page.locator("#mapZoneSelect optgroup").count()) >= 29, "場域下拉的行政區分組 >= 29");
check(errors.length === 0, `零 pageerror(${errors.length})`);

// 四個區塊已經搬走,首頁不該再有它們——漏刪的話首頁會長回去,而高度回歸沒有其他關卡在守
const orphans = await page.evaluate(() =>
  ["rule-brief", "checklist", "quiz", "data-tables"].filter((id) => document.getElementById(id)),
);
check(orphans.length === 0, `首頁不再含四個已搬走的區塊(殘留:${orphans.join("、") || "無"})`);

// (3b) 四個子頁面各自載得起來
for (const { slug, heading } of SUB_PAGES) {
  const sub = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const subErrors = [];
  sub.on("pageerror", (e) => subErrors.push(String(e)));
  await sub.goto(`${base}/${slug}`, { waitUntil: "domcontentloaded" });
  await sub.waitForSelector("#sourceList li", { state: "attached", timeout: 30_000 });
  check((await sub.locator("main h2").first().textContent())?.trim() === heading, `/${slug} 標題為「${heading}」`);
  check((await sub.locator("#footerDisclaimer").textContent())?.trim().length > 0, `/${slug} 頁尾免責聲明已渲染`);
  check(subErrors.length === 0, `/${slug} 零 pageerror(${subErrors.length})`);
  await sub.close();
}

await browser.close();

console.log(failures === 0 ? "部署驗證全部通過" : `${failures} 項失敗`);
process.exit(failures === 0 ? 0 : 1);
