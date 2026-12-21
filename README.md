# 臺中無人機飛行指南與風險檢查工具

將臺中市政府公告的無人機禁限飛區 PDF 解析為 GeoJSON，在地圖上查詢點位或圈選範圍涉及哪些公告，並納入交通部民航局的機場周邊與限航空域。

**網站**：https://taichung-drone-guide.pages.dev

> 本工具只比對座標與官方公告範圍，**不判定能否飛行或是否合法**。臨時管制、演習與活動管制、土地所有權人規定，以及高度、距離、操作證等規定不在比對範圍內。飛行前請以民航局與臺中市政府最新公告為準。

## 功能

- **地圖查詢**：搜尋、GPS 定位或點選地圖，列出該點所有相交的市府公告與民航局空域
- **圈選範圍**：設定圓心與半徑，分析整個範圍涉及的公告
- **飛行前工具**：風險檢查器、法規懶人包、checklist、安全知識測驗、可匯出 CSV 的資料表
- **PWA**：可安裝、離線可查

## 技術

| | |
|---|---|
| 前端 | Vite、TypeScript（strict）、MapLibre GL JS、Turf.js、Zod、vite-plugin-pwa |
| 底圖 | OpenFreeMap／OpenStreetMap |
| 資料處理 | Python 3.11：官方 PDF → 解析 → 驗證 → 簡化 → GeoJSON 與 manifest |
| 測試 | Vitest、Playwright（桌機與手機、axe a11y）、pytest |
| 部署 | Cloudflare Pages（Wrangler Direct Upload） |

靜態網站，沒有後端、資料庫或帳號系統。

## 資料來源

- 臺中市政府交通局：遙控無人機禁止或限制飛航區域公告
- 交通部民用航空局：無人機空域圖資（dronegis）
- 內政部國土測繪中心：鄉鎮市區界線（政府資料開放授權條款第 1 版）

版次與處數以 [`zones-manifest.json`](app/public/data/zones-manifest.json) 為準；各期解析驗證與對帳紀錄見 [`pipeline/data/processed/`](pipeline/data/processed/)。

## 本機開發

需要 Node.js 22；Python 3.11 只有資料處理需要。

```bash
cd app
npm ci
npm run dev
```

完整驗證用 `npm run verify`（型別、lint、單元測試、pytest、build、E2E）。

## 專案結構

| 路徑 | 內容 |
|---|---|
| `app/` | 網站原始碼與測試，架構見 [app/README.md](app/README.md) |
| `pipeline/` | 資料處理腳本、官方原始快照與驗證紀錄 |
| `legacy/` | 重建前的舊版網站，作為保真測試基準，不再更新 |
| `docs/` | [現況與已知問題](docs/ROADMAP.md)、[環境／驗證／部署](docs/MAINTENANCE.md)、[資料換期流程](docs/RUNBOOK-資料換期.md) |

## 授權

程式碼以 [MIT](LICENSE) 授權。官方資料依各來源機關的授權條款使用。
