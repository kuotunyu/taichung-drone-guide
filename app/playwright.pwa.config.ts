import { defineConfig, devices } from "@playwright/test";

// PWA 離線驗證的獨立設定(npm run test:e2e:pwa,手動選跑、不進預設套件)。
// 與主設定的三個關鍵差異:
// 1. 跑「產物版」(build + vite preview :4190)——service worker 只存在於 build 輸出;
// 2. 完全不裝 route mock——SW 發起的請求 Playwright route 攔不到,mock 只會污染
//    runtime cache 的真實路徑,首次載入就是要讓 SW 從真網路預快取;
// 3. 單 worker + 長逾時——build(tsc+vite+PWA)要數十秒,且測試依賴真網路,天生較慢。
export default defineConfig({
  testDir: "./e2e",
  testMatch: /pwaOffline\.spec\.ts/,
  outputDir: "./test-results",
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4190",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "zh-TW",
    launchOptions: {
      args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm run preview -- --port 4190 --strictPort",
    url: "http://localhost:4190",
    reuseExistingServer: false, // 一定要新 build 的 preview,不能沿用舊 dist
    timeout: 180_000,
  },
});
