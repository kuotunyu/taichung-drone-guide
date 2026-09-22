# 專案總覽與接手入口


2026-09-22正式發布完成：`71b33d5`，部署`683ad8be`；新增舊PWA自動更新修補，驗收及待辦見 [發布紀錄](release-2026-09-22/README.md)。

更新日期：2026-09-23。現況集中在此；歷史測試數字只代表各自當時版本。

## 0. 三十秒版本

臺中無人機飛行前地圖查詢與風險檢查工具。Vite + TypeScript + MapLibre 靜態網站，搭配 Python 官方公告 PDF → GeoJSON 流程，沒有後端、資料庫或帳號系統。

- 點位：搜尋／定位／點地圖 → 查看該點全部相交公告 → 帶入風險檢查。
- 圈選：設定圓心與半徑 → 分析整個圓 → 查看相交公告；不把圓心當成整片範圍的結果。
- 官方限制與教學分數分開；未命中與低分不代表飛行許可。

**目前正式版：2026-09-22 部署683ad8be，來源71b33d5。** 已包含第二版與第三輪整合、點位／圈選、首次造訪改善、MapLibre6.4.1修補及舊PWA自動更新。詳見 [發布紀錄](release-2026-09-22/README.md)。

**目前開發入口：本主資料夾 master。** 2026-09-23已快轉合併完整整合歷史，保留桌面原有文件整理，補回 Word／操作證據與唯一審查資料。各歷史文件中的「尚未部署」「隔離分支」描述當時狀態；不代表目前仍未合併。最新本機驗證見 [整合紀錄](workspace-consolidation-2026-09-23/README.md)。

功能細節：[點位與圈選（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/point-circle-query-2026-09-22/README.md`）、[首次造訪改善（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/usability-review-2026-09-22/first-visit-implementation.md`）、[第三輪整合（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/usability-implementation-2026-09-22/README.md`）。

目前新增待修：手機面板收合時，搜尋取代預設視角的 E2E 有間歇性失敗（完整 280/282、視角組重跑 12/13）；根因尚未確認，詳見上述整合紀錄。PWA 3/3 通過。本輪未部署。

## 1. 專案是什麼、怎麼跑

| 項目 | 位置 / 用途 |
|---|---|
| 開網站 | [正式網站](https://taichung-drone-guide.pages.dev) |
| 操作說明 | [如何開啟網站](../如何開啟網站.md) |
| 前端 | `app/`；首頁、`/rules`、`/checklist`、`/quiz`、`/tables` |
| 資料處理 | `pipeline/`；解析、驗證、簡化及資料時效檢查 |
| 技術細節 | [app/README.md](../app/README.md) |
| 換機、環境、備份、部署 | [維護手冊](MAINTENANCE.md) |
| 官方資料更新 | [資料換期操作手冊](RUNBOOK-資料換期.md) |
| 舊版基準 | `legacy/`；抽取腳本與保真 fixture 仍依賴它 |

本主資料夾目前使用 master、未設定 remote；Node22.23.2與Python3.9.25環境已在此建立。`app/node_modules`與`pipeline/.venv`不連結外部worktree。換機依維護手冊重新安裝。

## 1.5 換機與環境

安裝步驟集中於 [維護手冊：環境](MAINTENANCE.md#環境)。搬移必須保留 `.git/` 與
`pipeline/data/`；依賴可重新安裝。舊機器 CSS 量測不能作為新機器的比較基準。

## 1.6 備份

操作集中於 [維護手冊：備份](MAINTENANCE.md#備份)。最近一筆既有異地備份紀錄為
2026-09-09，涵蓋計畫 21；本次另有整合前本機 ZIP／bundle，位置見整合紀錄，未檢查雲端副本。

## 2. 資料現況

以下是 **2026-09-20 讀取本機 manifest 的結果**，不是向官方重新查證的結論。

| 資料 | 本機收錄版本 | 唯一來源 |
|---|---|---|
| 市府公告 | 115 年度第 2 次修正，2026-07-24 生效；517 處 / 514 圖徵 | [zones-manifest.json](../app/public/data/zones-manifest.json) |
| 民航局空域 | 2026-09-04 抓取；4 圖徵 | [caa-manifest.json](../app/public/data/caa-manifest.json) |
| 行政區界線與管理規則基準 | 版本與確認日期見檔案 | [reference-sources.json](../pipeline/data/reference-sources.json) |

2026-09-21 已執行 `check_freshness.py --all`，退出碼 0：市府、行政區及管理規則版次相符；
CAA 依本地抓取日判為 16 天，屬腳本可接受鮮度，沒有逐圖徵線上比對或改寫 manifest。
本機資料檢查與線上版本比對是兩件事，後者使用 `npm run deploy:verify`。

## 3. 已完成

- 官方市府公告與民航局空域共同查詢；圖層開關只影響繪製。
- 全部重疊範圍列出、空白表單拒絕評估、官方限制持續顯示。
- 跨頁任務草稿、輸入變更時舊結果失效提示。
- 五頁拆分、首頁地圖工作台、手機抽屜與子頁調整。
- 最近計畫 27：收合後新查詢仍半開、篩選鈕觸控尺寸、完整結果避開頁首。
- 第二版改善：官方名稱／編號搜尋、地址服務失敗與零筆分流、官方限制優先於條件提示分數。
- 教學資料表及 CSV 身分一致；檢查表時間與新檢查、起飛前／飛行中／飛行後分段進度。
- 測驗選項重排且保留答案索引；事件時段與 CAA 高度說明；底圖逾時恢復及手機故障工具列。
- 14 張法規卡片來源狀態明示，10 張有核對依據，4 張待核對；資料表與 CSV 共用來源狀態。

## 4. 待確認與既有取捨

| 項目 | 狀態 / 下一步 |
|---|---|
| iPhone Safari 真機 | A11 / A12 待驗：鍵盤、網址列伸縮、旋轉、字體放大、雙指操作、VoiceOver；見 [第二輪驗收（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/mobile-usability-review-2026-09-12/05_第二輪_A01-A12_驗收結果.md`） |
| 本機開發環境與測試基線 | 已回歸主資料夾；最新整套驗證見 [整合紀錄](workspace-consolidation-2026-09-23/README.md) |
| 官方資料時效 | 2026-09-21 腳本檢查通過，CAA 限於抓取日鮮度；飛行前仍需核對有效公告 |
| 來源待核對卡片 | 隱私、天氣、緊急處置、飛行紀錄；見 [逐卡來源研究（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/usability-review-2026-09-21-v2/04_法規來源核對紀錄.md`） |
| 行動版效能 | 歷史評估主要瓶頸為 MapLibre；已有停止追加優化的決定，需新量測才重啟 |
| 深色底圖 | 控制項 / 圖層有深色樣式，底圖仍為亮色；既有取捨 |
| 依賴稽核 | MapLibre已升6.4.1，2026-09-22正式依賴稽核0項；2026-09-23 npm ci仍回報開發依賴12項（4 moderate、8 high），另案處理，不在本次檔案整合強制升級 |
| 早期外部 review 建議 | 已有部分被後續計畫吸收；其餘是候選建議，須逐條重現後才排程 |

## 5. 歷史與計畫索引

- [驗收索引](ACCEPTANCE.md)：最近已記錄的驗收與原始證據入口。
- [2026-09 路線圖封存（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/history/ROADMAP-2026-09.md`）：原第 4 節問題證據、第 5 節逐計畫成果、備份紀錄與事故詳情。
- [計畫目錄（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/superpowers/plans`） / [設計規格（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/superpowers/specs`）：歷史計畫不是新的施工授權；讀完完成紀錄再判斷。
- [2026-09-08 review（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/usability-review-2026-09-08`） / [2026-09-10 review（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/usability-review-2026-09-10`） / [手機 review（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/mobile-usability-review-2026-09-12`）：保留操作證據及當時版本判定。

## 6. 全域規則

規則集中於 [維護手冊：維護規則](MAINTENANCE.md#維護規則)，沿用原規則編號，方便舊計畫引用。
本節保留作為舊文件入口；原事故全文見路線圖封存第 6 節。

## 7. 接手健檢

先依 [維護手冊：環境](MAINTENANCE.md#環境) 建立正確版本，再依
[驗證](MAINTENANCE.md#驗證) 檢查 Git 狀態、資料時效與 `npm run verify:fast`。
每一項分開確認退出碼；沒有執行的項目標為未驗證。

## 8. 後續工作方式

先核對現況與重現問題，再決定改動範圍。驗證與文件同步完成後交付；
公開部署依負責人的當次授權執行。每次新驗收在 ACCEPTANCE 索引加入日期與證據連結，
本文件只更新現況與待辦，不再複製整段施工紀錄。

## 9. 文件分工

README 是入口；ROADMAP 是現況；MAINTENANCE 是操作與規則；ACCEPTANCE 是證據索引；
app/README 是架構；資料換期 RUNBOOK 是更新流程；history 與日期目錄保存當時紀錄。
本次整理明細見 [檔案整理紀錄（已封存）](workspace-consolidation-2026-09-23/README.md#歷史封存查閱)（封存內 `docs/history/2026-09-20-file-cleanup.md`）。
