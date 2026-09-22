# 專案現況與待辦

更新日期:2026-09-23。這份只記**現在**的狀態。過去的施工計畫、審查與驗收全文不放在專案資料夾裡,
需要時從 Git 歷史或專案外的封存查(位置見[維護手冊:備份](MAINTENANCE.md#備份))。

## 0. 三十秒版本

臺中無人機飛行前地圖查詢與風險檢查工具。Vite + TypeScript + MapLibre 靜態網站,搭配 Python
官方公告 PDF → GeoJSON 流程,沒有後端、資料庫或帳號系統。

- 點位:搜尋/定位/點地圖 → 查看該點全部相交公告 → 帶入風險檢查。
- 圈選:設定圓心與半徑 → 分析整個圓 → 查看相交公告;不把圓心當成整片範圍的結果。
- 官方限制與教學分數分開;未命中與低分不代表飛行許可。

原始碼在 GitHub [kuotunyu/taichung-drone-guide](https://github.com/kuotunyu/taichung-drone-guide),只用 `master` 一條分支。

## 1. 正式版

| 項目 | 內容 |
|---|---|
| 正式網址 | https://taichung-drone-guide.pages.dev |
| 託管 | Cloudflare Pages 專案 `taichung-drone-guide`(Direct Upload),production branch `master` |
| 目前正式部署 | `683ad8be-b713-4884-b47f-91f5fa157677`,2026-09-22,來源 commit `3bff556`(Cloudflare 後台顯示改寫歷史前的代號 `71b33d5`) |
| 固定版本網址 | https://683ad8be.taichung-drone-guide.pages.dev/ |
| 可回復的前一版 | `1338c036-184d-4a86-926a-aad37d013b98`(來源 `89cc59f`,後台為 `8d312c5`,同日首批部署,缺舊 PWA 自動更新修補);再前一版 `8ab268a3-7d4b-405f-bb55-ca26161ba721`(來源 `85513ef`,後台為 `6ca17a7`) |

`3bff556` 之後只改了文件、程式註解與測試,並把一個未使用的範本圖示移出 PWA 預快取(下次部署才生效);功能與資料與線上版相同。
出現重大回歸時,在 Cloudflare Pages 後台該專案的 Deployments 找到要回復的部署,選 Rollback。

發布當時(2026-09-22)的驗證:`npm run verify` 7 道關卡全過、E2E 282/282;PWA 3/3;
正式網址 `npm run deploy:verify` 全部通過;正式依賴 `npm audit --omit=dev` 0 項。
這一版包含點位/圈選、首次造訪改善、MapLibre 6.4.1 安全修補,以及讓舊 PWA 自動更新的
Workbox `skipWaiting` / `clientsClaim` 設定。

## 2. 資料現況

以下是 **2026-09-20 讀取本機 manifest 的結果**,不是向官方重新查證的結論。

| 資料 | 本機收錄版本 | 唯一來源 |
|---|---|---|
| 市府公告 | 115 年度第 2 次修正,2026-07-24 生效;517 處 / 514 圖徵 | [zones-manifest.json](../app/public/data/zones-manifest.json) |
| 民航局空域 | 2026-09-04 抓取;4 圖徵 | [caa-manifest.json](../app/public/data/caa-manifest.json) |
| 行政區界線與管理規則基準 | 版本與確認日期見檔案 | [reference-sources.json](../pipeline/data/reference-sources.json) |

2026-09-22 執行 `check_freshness.py --all`,退出碼 0:市府 1150724、行政區 1140318、管理規則 1131114
與本地一致;CAA 只依本地抓取日判斷鮮度,沒有逐圖徵線上比對。
本機資料檢查與線上版本比對是兩件事,後者用 `npm run deploy:verify`。
各期資料的解析驗證與對帳紀錄在 [pipeline/data/processed/](../pipeline/data/processed/)。

## 3. 已完成

- 官方市府公告與民航局空域共同查詢;圖層開關只影響繪製。
- 點位查詢與圓形範圍(圈選)查詢,列出全部相交公告;官方限制優先於教學分數顯示。
- 全部重疊範圍列出、空白表單拒絕評估、官方限制持續顯示;輸入變更時舊結果失效提示。
- 跨頁任務草稿;五頁拆分、首頁地圖工作台、手機抽屜與子頁調整。
- 官方名稱/編號搜尋、地址服務失敗與零筆分流。
- 教學資料表及 CSV 身分一致;檢查表分起飛前/飛行中/飛行後,可篩選與分類導覽。
- 測驗選項重排且保留答案索引;事件時段與 CAA 高度說明;底圖逾時恢復。
- 14 張法規卡片標明來源狀態:10 張有核對依據,4 張待核對。
- PWA 離線可用,舊版分頁會自動接管到新版。

## 4. 已知問題與待辦

| 項目 | 狀態 / 下一步 |
|---|---|
| **地圖視角 E2E 間歇失敗** | `app/e2e/viewPresetIntegration.spec.ts:168`(`newer search supersedes pending preset during sheet collapse`)。2026-09-23 完整 verify 280/282,同兩項單獨跑 2/2 過,整個檔重跑 12/13;同日整頓後再跑完整 verify 281/282,仍是 no-preference 這一項失敗。情境:390×844 手機畫面展開底部面板,搜尋逢甲夜市時同一事件回合點山區預設視角。查詢標題與座標正確,但第 195 行等待「地圖停止移動、面板動畫結束、padding 與面板高度一致、中心到 120.6469/24.1804 且 zoom ≥ 12.9」的複合斷言失敗,還不知道是哪個子條件。下一步先記錄各子條件、相機事件與樣式載入狀態,確認較新的搜尋有真的取代待執行的預設視角;修好後重跑整個視角檔與完整 verify。不可只延長等待,也不可用單獨通過結案 |
| iPhone Safari 真機 | 鍵盤、網址列伸縮、旋轉、字體放大、雙指操作、VoiceOver 都還沒在實機驗過 |
| 真實 GPS | 目前只用 Playwright 假定位驗證 |
| 法規卡片來源 | 隱私、天氣、緊急處置、飛行紀錄 4 張待核對 |
| 查詢範圍限制 | 清單未綁定精確地點(換地點有提醒重建);圈選只比對水平範圍,日期、高度、資格與臨時管制沒有整合進判斷 |
| 外部地點搜尋 | Nominatim 公開服務的流量上限是全體使用者合計,見 [app/README.md〈外部地點搜尋的發布條件〉](../app/README.md#外部地點搜尋的發布條件) |
| 開發依賴警示 | `npm ci` 回報 12 項(4 moderate、8 high),都在開發工具;正式依賴 0 項。另案處理 |
| 深色底圖 | 控制項與圖層有深色樣式,底圖仍為亮色;既有取捨 |
| 行動版效能 | 主要瓶頸是 MapLibre,已決定不再追加優化;有新的量測數據才重新評估 |
| a11y 已知違規 | `app/e2e/helpers/axe.ts` 的 `KNOWN_VIOLATIONS` 目前是空的;若要加入,必須在本表列出理由 |

## 5. 最近一次本機驗證

| 日期 | 範圍 | 結果 |
|---|---|---|
| 2026-09-23 | 整合回 master 後完整 `npm run verify`(Node 22.23.2) | 型別、lint、Vitest、pytest、build 通過;E2E 280/282,失敗的 2 項即上表的視角問題;PWA 3/3 |
| 2026-09-23 | 文件整頓後完整 `npm run verify`(Node 24.20.0) | 型別、lint、Vitest、pytest、build 通過;E2E 281/282,失敗的 1 項是上表的視角問題(no-preference);PWA 未跑。失敗證據另存於維護者本機 |

每次驗證後更新這張表,只留最近幾筆,並寫明日期、Node 版本與沒有跑的項目。

## 6. 工作方式

1. 接手先依[維護手冊:環境](MAINTENANCE.md#環境)建立正確版本,再依[驗證](MAINTENANCE.md#驗證)確認現況。
2. 先重現問題再決定改動範圍;規則見[維護手冊:維護規則](MAINTENANCE.md#維護規則)。
3. 公開部署要有負責人當次授權。
4. 改完更新本文件的第 1、4、5 節;過程紀錄寫在 commit 訊息,不另開日期資料夾。
