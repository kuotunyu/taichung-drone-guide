# 臺中無人機飛行指南與風險檢查工具

把臺中市政府公告的無人機禁限飛區 PDF 解析成地圖,查詢自選點位或圈選飛行範圍涉及哪些公告。
另含交通部民航局的機場周邊與限航空域。

**網站(直接打開就好,手機也可以)**:https://taichung-drone-guide.pages.dev
(部署在 Cloudflare Pages)

網站有五頁,從頁首的導覽列切換(手機按頁首「選單」):

| 網址 | 內容 |
|---|---|
| `/` | 地圖查詢(主角)、飛行風險檢查器、臺中風險場域分析、情境範例、自動洞察、專題結論 |
| `/rules` | 法規懶人包與無人機重量級距比較圖 |
| `/checklist` | 飛行前 checklist(勾選狀態存在瀏覽器,可匯出 CSV) |
| `/quiz` | 安全知識測驗 |
| `/tables` | 法規提醒 / 風險場域 / 情境範例三份資料表,可搜尋排序與匯出 |

> 這個工具**不會**告訴你「可以飛」或「合法」,只比對你選的座標或圓形範圍與官方公告範圍,
> 並附上官方查詢連結。臨時管制、演習期間公告、活動性管制、土地所有權人另訂的規定,
> 以及各項飛行高度、距離與操作證規定,都不在比對範圍內。

## 開網站與分享

- **傳給別人看,傳 https://taichung-drone-guide.pages.dev**。對方不用登入或安裝任何東西。
- **不要傳 `http://localhost:…`**,那是本機開發版,只有你的電腦打得開。
- **不要傳 `a1b2c3d4.taichung-drone-guide.pages.dev` 這種前面多一串英數字的網址**。它固定停在某一次部署,
  之後的更新不會出現。每次部署(包含正式部署)都會印出這種網址,那是正常的,不代表部署失敗;
  正式站有沒有更新,要看沒有前綴的那個網址。
- **更新後還看到舊版面**:按一次 `Ctrl+Shift+R` 強制重新整理。網站會離線快取自己。
- 忘記網址:Cloudflare 後台 → Workers & Pages → `taichung-drone-guide`,或在 `app/` 執行 `npx wrangler pages project list`。

## 在自己電腦上開發

只有要**改程式**或**看還沒部署的修改**時才需要。先安裝 Node.js 22(版本見 `app/.nvmrc`)。

**最簡單:雙擊 `啟動本機開發伺服器.bat`。** 會跳出黑色視窗,幾秒後瀏覽器自動開啟開發版;
沒有自動開啟就複製視窗裡 `Local: http://localhost:5173/` 那行網址。要關閉時把黑色視窗關掉。
第一次執行會下載依賴,需要連網、可能要幾分鐘。

雙擊沒反應時:在 `.bat` 上按右鍵 → 內容 → 若有「解除封鎖」就勾選 → 確定,再試一次。
還是不行就手動執行:

```bash
cd app
npm ci
npm run dev -- --open
```

完整的環境建立(含 Python pipeline)、驗證與部署步驟見 [維護手冊](docs/MAINTENANCE.md)。

## 資料夾裡有什麼

| | 是什麼 |
|---|---|
| `app/` | **實際上線的網站**(Vite + TypeScript + MapLibre)。架構、資料溯源、測試見 [app/README.md](app/README.md) |
| `pipeline/` | Python 資料處理:官方 PDF → GeoJSON,含兩期官方原始快照與驗證紀錄 |
| `docs/` | 三份文件,見下表 |
| `legacy/` | 接手前的舊版站,凍結不動,測試靠它(見下方說明) |
| `scripts/git-hooks/` | commit 前自動跑型別與 lint 的 hook |
| `啟動本機開發伺服器.bat` | 雙擊開啟本機開發版 |

| 你要做什麼 | 看這份 |
|---|---|
| 目前完成到哪、還有什麼問題、最近一次發布 | [專案現況與待辦](docs/ROADMAP.md) |
| 安裝環境、驗證、部署、備份、搬家、維護規則 | [維護手冊](docs/MAINTENANCE.md) |
| 官方換公告,要更新資料 | [資料換期手冊](docs/RUNBOOK-資料換期.md) |

## `legacy/` 是什麼,為什麼不刪

`legacy/` 是接手前的舊版站(手繪 SVG 地圖、沒有官方公告資料),**不是要給人打開的網站**。
`app/tests/fixtures/generate-legacy-*.mjs` 會直接執行 `legacy/js/` 裡的程式產生保真 fixture,
用來證明新版的風險分數引擎、圖表、內容與舊版逐位元一致;`app/tests/teachingCopy.test.ts`
也直接讀它。刪掉就失去這個證據。
