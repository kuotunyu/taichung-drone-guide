/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const htmlEntry = (name: string): string => fileURLToPath(new URL("./" + name + ".html", import.meta.url));

export default defineConfig({
  // 相對路徑 base:讓 dist/ 可直接拖拉上傳 Netlify/Cloudflare Pages 或任意子路徑託管。
  // 計畫 20 拆成五頁之後仍然成立:Cloudflare Pages 把 /rules.html 與 /rules/ 都 308
  // 正規化到沒有尾斜線的 /rules(2026-09-08 對正式站實測),所以子頁的 ./assets/xxx
  // 一律解析到 /assets/xxx,不會多一層。
  base: "./",
  // 計畫 20:網站從一頁變五頁。Vite 預設只把 index.html 當入口,其餘四個 HTML
  // 不列進來 build 就會直接漏掉它們——而 dev server 照樣開得起來,只跑 dev 不會發現。
  build: {
    rollupOptions: {
      input: {
        index: htmlEntry("index"),
        rules: htmlEntry("rules"),
        checklist: htmlEntry("checklist"),
        quiz: htmlEntry("quiz"),
        tables: htmlEntry("tables"),
      },
    },
  },
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      // 不注入 registerSW.js:那支只做 navigator.serviceWorker.register(),新 SW 接管後
      // 「正在看的那一頁」不會重新載入——部署後第一次開啟看到的是舊 SW 從預快取吐出來的
      // 舊 shell(2026-09-07 使用者實際遇到,截圖全是計畫 18 之前的畫面)。改由 main.ts
      // 用 virtual:pwa-register 的 registerSW():autoUpdate 模式下它會在 activated 事件
      // 且 isUpdate 為真時 window.location.reload(),首次安裝不會 reload。
      injectRegister: false,
      includeAssets: ["favicon.svg", "icons.svg"],
      manifest: {
        name: "臺中無人機飛行指南與風險檢查工具",
        short_name: "台中無人機指南",
        description: "臺中無人機飛行前風險檢查、官方禁限飛區地圖與 GPS 查詢工具。",
        lang: "zh-Hant",
        theme_color: "#007f73",
        background_color: "#fffffb",
        display: "standalone",
        start_url: ".",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // injectRegister:false 時插件不會替 autoUpdate 設這兩項。
        // 明確接管，避免新 worker 永遠 waiting、既有使用者持續看到舊版。
        skipWaiting: true,
        clientsClaim: true,
        // app shell + 自有的 GeoJSON/JSON 資料檔全部預快取(build 時就下載好,保證離線可用,
        // 對應 PROJECT_RECOVERY_PLAN A12「斷網情況下地圖與資料仍可載入」,
        // 已歸檔為 docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md)。
        globIgnores: ["**/search-provider.json"],
        globPatterns: ["**/*.{js,css,html,svg,png,ico,geojson,json}"],
        // service worker 的離線導覽 fallback 預設把所有導覽請求都回 index.html——
        // 這在瀏覽器端重演了 Cloudflare 的 SPA 軟 404。帶副檔名的路徑(robots.txt、
        // sitemap.xml、任何打錯的檔名)與 /data/ 一律不 fallback。
        //
        // 計畫 20 的四個子頁面(/rules /checklist /quiz /tables)沒有副檔名,照這條規則
        // 應該會被 fallback 成首頁——但實際上不會,而且**刻意不加進這個清單**。原因是
        // workbox 的路由順序:precacheAndRoute() 註冊的 PrecacheRoute 排在 NavigationRoute
        // 之前,而 PrecacheRoute 的 cleanURLs 預設為 true,會拿 /rules 去試 rules.html 並
        // 命中預快取,輪不到 fallback。把它們加進 denylist 反而會讓離線時直接斷線。
        //
        // 2026-09-08 實測(build + vite preview,等 SW controller 就緒後 setOffline(true)):
        //   /          200  title="臺中無人機飛行指南與風險檢查工具"  h2="地圖查詢"
        //   /rules     200  title="法規懶人包 — …"                    h2="法規懶人包"
        //   /checklist 200  title="飛行前 checklist — …"              h2="飛行前 checklist"
        //   /quiz      200  title="安全知識測驗 — …"                  h2="安全知識測驗"
        //   /tables    200  title="資料表 — …"                        h2="資料表"
        // 預快取 33 項,含全部 6 個 HTML(index / rules / checklist / quiz / tables / 404)。
        //
        // 這是隱性依賴(workbox 的路由順序 + cleanURLs 預設值),不是我們寫死的保證,
        // 所以 e2e/pwaOffline.spec.ts 有一條斷言在守:離線開 /quiz 必須拿到測驗頁而不是首頁。
        navigateFallbackDenylist: [/^\/data\//, /\.[a-z0-9]{2,5}$/i],
        runtimeCaching: [
          {
            // OpenFreeMap 底圖(style/sprite/glyph/向量圖磚)不是我們的資料,不能整包預先
            // 下載(範圍未知、更新頻率不受我們控制),改用「瀏覽過的範圍離線可用」的
            // runtime cache——這是 A12 相對原計畫 PMTiles 離線包的技術決策調整,
            // 詳見 docs/ACCEPTANCE.md A12 節的理由說明。
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\//,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "openfreemap-tiles",
              expiration: { maxEntries: 600, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // 地形高程圖磚(A11)同理:機會性快取,不整包預載。CacheFirst 而非
            // StaleWhileRevalidate——同一座標的地形高程資料不會變動,不需要每次重新驗證。
            urlPattern: /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\//,
            handler: "CacheFirst",
            options: {
              cacheName: "terrain-dem-tiles",
              expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Nominatim 地點搜尋(A10)刻意不快取:是即時查詢 API,快取舊結果比查不到更誤導。
          // 離線時 fallback 查詢會直接失敗,這是預期行為(本地 29 區+10 地標仍可離線搜尋)。
        ],
      },
    }),
  ],
  test: {
    // src/shell.ts 靜態 import virtual:pwa-register(vite-plugin-pwa 的虛擬模組),
    // 那個模組只存在於 dev server 與 build 的模組圖裡,vitest 解析不到。理由與替身
    // 的正當性寫在 tests/stubs/pwa-register.ts 檔頭。
    alias: { "virtual:pwa-register": fileURLToPath(new URL("./tests/stubs/pwa-register.ts", import.meta.url)) },
    // jsdom 提供 localStorage/document 等瀏覽器全域;預設 node 環境下
    // getStorage/setStorage 會因 localStorage 未定義而永遠靜默落回 fallback,
    // 測不出真正的持久化行為(mapState.ts 的還原/升級邏輯需要真的 localStorage)。
    environment: "jsdom",
    // 圍欄:vitest 4 的預設 include 是 **/*.{test,spec}.* 且幾乎不排除任何目錄,
    // 會把 e2e/ 下的 Playwright spec 誤抓進來(兩套 runner 互不相容)。
    // 單元測試一律住在 tests/,Playwright 一律 e2e/*.spec.ts。
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      // vitest 4 語意:不設 include 只會報「有被測試載入過」的檔案,完全沒測到的
      // 模組會直接隱形;明列 src/** 讓缺口以 0% 現形。排除:main.ts(2026-09-05 拆解後
      // 只剩 DOMContentLoaded bootstrap 與接線,地圖行為已在 src/map/controllers/* 與
      // dataIndex / selectionCoordinator 有單元測試,剩下的接線由 e2e/ 覆蓋)、
      // src/pages/*(計畫 20 拆出的四支子頁 entry,和 main.ts 是同一種東西:讀 DOM →
      // 呼叫 sections/* 的純函式 → 綁事件,邏輯本身在 sections/* 已有單元測試,接線由
      // e2e/checklist|quiz|dataTable.spec.ts 覆蓋)、
      // 純型別檔、純資料檔(對字面資料算覆蓋率沒有意義,只會灌水總分)。
      //
      // shell.ts 刻意**不**排除:它有真正可測的東西(buildAllSources 是純函式,主題與
      // 導覽是 jsdom 測得到的 DOM 行為),而且它是五個 entry 都會跑的第一段程式,
      // 壞掉是五頁一起壞。見 tests/shell.test.ts。
      include: ["src/**/*.ts"],
      exclude: ["src/main.ts", "src/pages/**", "src/types.ts", "src/data/content.ts", "src/data/demoZones.ts"],
      reporter: ["text", "html"],
    },
  },
});
