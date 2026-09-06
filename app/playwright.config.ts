import { defineConfig, devices } from "@playwright/test";

// E2E 設定(Playwright)。跑法:npm run test:e2e(headless)/ test:e2e:headed / test:e2e:ui。
// webServer 用 vite dev server(:5190,避開 5173 預設與 .claude/launch.json 的 5180/5181):
// dev 模式沒有 service worker,不會有跨次執行的快取污染;產物版(含 SW)的離線行為由
// 獨立的 playwright.pwa.config.ts 覆蓋(網路依賴重、手動選跑,不進預設套件)。
export default defineConfig({
  testDir: "./e2e",
  testIgnore: /pwaOffline\.spec\.ts/, // 離線驗證依賴真網路+全量 build,只在 pwa config 下跑
  outputDir: "./test-results",
  fullyParallel: true,
  // 2026-09-06(計畫 18):地圖改成滿版舞台之後,每個 worker 都在用 SwiftShader
  // 軟體渲染一張視窗大小的 canvas(舊版是 875x492 的卡片)。Playwright 預設開
  // 核心數一半的 worker(這台 12 核 = 6 個),六張滿版地圖同時軟體渲染會把 CPU 吃光,
  // 於是與地圖無關的測試(checklist / quiz / sectionFold)也隨機撞 30 秒 timeout,
  // 而且每次紅的都不是同一條——單獨跑則各花 15 秒穩定通過。
  // 限制並行度是對症的:timeout 與斷言都不動,只是不讓測試環境自己餓死自己。
  workers: 3,
  retries: 0, // 本機套件:flake 要浮出來修,不要靠重試埋掉
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:5190",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "zh-TW",
    actionTimeout: 10_000,
    launchOptions: {
      // MapLibre 需要 WebGL2;Chromium ≥137 headless 預設拒絕靜默的軟體渲染回退,
      // 這兩個參數強制走 ANGLE+SwiftShader 軟體渲染——不依賴主機 GPU,結果可重現。
      // 若日後地圖 canvas 起不來,第一個調整點就是這裡(拿掉 use-angle 改用真 GPU)。
      args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --port 5190 --strictPort",
    url: "http://localhost:5190",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
