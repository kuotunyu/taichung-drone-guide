// virtual:pwa-register 是 vite-plugin-pwa 產生的虛擬模組,只存在於 dev server 與 build 的
// 模組圖裡;vitest 在 node 上解析它會直接失敗(Received 'file:///@vite-plugin-pwa/virtual:pwa-register')。
// 任何 import src/shell.ts 的測試都會撞到這件事,所以在 vite.config.ts 的 test.alias 指到這裡。
//
// 用 no-op 是正確的替身而不是偷懶:jsdom 沒有 navigator.serviceWorker,真正的 registerSW
// 在單元測試環境本來就什麼都不做(見 src/shell.ts 的註解)。SW 的實際行為由
// e2e/pwaOffline.spec.ts 在真瀏覽器 + 真 build 產物上驗。
export function registerSW(): (reloadPage?: boolean) => Promise<void> {
  return () => Promise.resolve();
}
