# 維護手冊

環境、驗證、部署、備份與維護規則。現況與待辦看 [ROADMAP](ROADMAP.md)。
程式註解裡的「計畫 26」「R2-P1-7」「第 4 節」等是舊路線圖的計畫與問題編號;舊路線圖、施工計畫與驗收全文
不在 repo 內,由維護者另行封存(見〈備份〉)。註解本身已寫明理由,日常維護不需要查。

## 環境

版本以 [app/.nvmrc](../app/.nvmrc) 的 Node 22、[pipeline/.python-version](../pipeline/.python-version) 的 Python 3.11 為準。
不要直接用其他版本的系統 Python 建立虛擬環境。`verify-all.mjs` 已會檢查 Python 版本，不符即停止。

以下在 **PowerShell、專案根目錄** 執行，每一步成功後才繼續。安裝 Node 22 後重新開終端機。

```powershell
node --version
Set-Location app
npm ci
npx playwright install chromium
npm run hooks:install
Set-Location ..
```

如果已安裝 Python 3.11，可用其明確路徑建立環境；有 Windows Python Launcher 時：

```powershell
py -3.11 --version
py -3.11 -m venv pipeline/.venv
.\pipeline\.venv\Scripts\python.exe --version
.\pipeline\.venv\Scripts\python.exe -m pip install -r pipeline/requirements.txt -r pipeline/requirements-dev.txt
```

若已安裝 `uv`，也可用它取得指定版本，不改動系統 Python：

```powershell
uv python install 3.11
uv venv --python 3.11 --seed pipeline/.venv
.\pipeline\.venv\Scripts\python.exe --version
.\pipeline\.venv\Scripts\python.exe -m pip install -r pipeline/requirements.txt -r pipeline/requirements-dev.txt
```

兩條 Python 安裝路徑擇一即可。不要在既有環境上反覆建立；若版本不符，先確認目標路徑再重建。
初次部署時另執行 `npx wrangler login`；登入憑證不在專案內，搬資料夾不會搬過去。

## 驗證

從專案根目錄逐項執行；每一項都確認退出碼，失敗就停。不要把最後一行成功當成整串成功。

```powershell
git status --short
git log -3 --oneline
$env:PYTHONIOENCODING = 'utf-8'
Set-Location pipeline
.\.venv\Scripts\python.exe check_freshness.py --all
Set-Location ..\app
npm run verify:fast
Set-Location ..
```

`check_freshness.py`：exit 0 為最新、1 為需更新、2 為無法判定；更新流程見 [資料換期手冊](RUNBOOK-資料換期.md)。
需要驗證交付資料時，在 `pipeline/` 執行 `validate.py --snapshot <當期快照>` 與 `crosscheck.py`。

| 指令（於 app/ 執行） | 驗證內容 |
|---|---|
| `npm run verify:quick` | TypeScript ×2、ESLint；pre-commit hook 使用 |
| `npm run verify:fast` | 再加 Vitest 與 pipeline pytest |
| `npm run verify` | 再加 build 與桌機 / 手機 E2E |
| `npm run coverage` | 單元測試與覆蓋率 |
| `npm run test:e2e:pwa` | 需連網的 PWA 離線流程，獨立於 verify |
| `npm run deploy:verify` | 正式站標頭、資料與瀏覽器驗證，不會部署 |

耗時依硬體、網路與同機負載而定;2026-09-23 在目前這台電腦實測:quick 約 10–25 秒、fast 約 1.5 分鐘、
完整 verify 約 10 分鐘(E2E 占約 8 分鐘)。改 UI 需另做桌機與手機畫面檢查；Safari 真機不可用 Chromium 模擬取代。

`verify:quick` 由 pre-commit hook 在每次 commit 前自動執行(`npm run hooks:install` 掛上,只存在本機 Git 設定,換機要重跑)。
真的必要時可用 `SKIP_VERIFY=1 git commit …` 略過,會印警告。

## 部署

取得當次公開部署授權後，於 `app/` 執行 `npm run deploy`，成功後執行 `npm run deploy:verify`。
`deploy` 會先跑完整七道關卡；`deploy:only` 仍會 build，但略過完整關卡，不應作為日常捷徑。

正式站為 [taichung-drone-guide.pages.dev](https://taichung-drone-guide.pages.dev)，production branch 為 `master`。
Wrangler 印出的雜湊前綴網址是每次部署的固定別名，正式部署也會出現。
判斷正式版是否更新，需看 `wrangler pages deployment list` 的 Environment / Branch，以及正式網址驗證結果。
Wrangler 以目前的 Git 分支名稱決定部署到 production 或 preview；在 `master` 以外的分支執行 `npm run deploy` 會變成預覽部署，正式站不會更新。

這個 Pages 專案是 Direct Upload 建立的。依 Cloudflare 規定，Direct Upload 專案之後不能改成連接 Git 自動部署；
原始碼放在 GitHub，但部署仍在本機執行 `npm run deploy`，push 不會觸發部署。

## 備份

GitHub repo [kuotunyu/taichung-drone-guide](https://github.com/kuotunyu/taichung-drone-guide) 是主要的遠端備份，
commit 後記得 `git push`。需要完整的離線備份時另做 git bundle，於專案根目錄執行：

```powershell
$backupDate = Get-Date -Format 'yyyy-MM-dd-HHmmss'
$backupPath = Join-Path (Split-Path -Parent (Get-Location).Path) "台中無人機-$backupDate.bundle"
git bundle create "$backupPath" --all
git bundle verify "$backupPath"
```

驗證成功後再複製到其他儲存位置；既有選擇是 Google 雲端硬碟手動上傳。
**bundle 只包含已提交歷史，不含尚未提交的修改、未追蹤檔案或忽略的量測證據。**
需要保留後者時另外複製；不要因為 bundle 成功就刪除尚未納入的工作。
本機舊 bundle 只在確認新備份涵蓋其歷史、且異地副本可用後才清理。

還原可用 `git clone <備份檔案> <新目錄>`，再依本手冊安裝依賴。
舊機器 CSS 快照不能與新機器比較，但它仍可能是歷史證據，清除前需判斷用途。

舊施工計畫、設計規格、審查與驗收全文不在 repo 內，由維護者另行封存；封存位置記在維護者本機，不進版控。

## 換機

1. `git clone https://github.com/kuotunyu/taichung-drone-guide.git`
2. 依〈環境〉安裝 Node 與 Python 依賴。`pipeline/.venv/` 內含絕對路徑，不要從舊機器複製，在新機器重建。
3. 跑 `npm run verify`（於 `app/`）確認環境正確。
4. 部署前執行 `npx wrangler login`；Cloudflare 登入憑證屬本機使用者環境，不在 repo 內。

## 維護規則

沿用舊規則 1–25 的編號。過時的機器假設及已完成的施工順序改為現行說明；事故詳情保留於歷史文件。

1. **保留 legacy 程式與保真基準。** 位置是 `legacy/`，不是專案根目錄。修改抽出資料需在抽取邊界處理。README 導覽不屬於可執行測試基準。
2. **查詢不作飛行准駁。** 沿用既有免責文案與守門測試，不輸出許可結論。
3. **版次、日期與數量由 manifest 驅動。** 不在前端程式、HTML、內容資料重複寫死。
4. **不為通過測試而改預期或跳過測試。** 規格確實變更或預期被證明錯誤時，留下依據再改。
5. **來源失敗與未命中分開呈現。** 民航局或底圖載入失敗需明說。
6. **UI 標點沿用專案慣例。** 手寫字串用半形標點；legacy 抽取內容維持原文。
7. **依改動範圍驗證後再交付。** 引用實際結果；提交訊息以繁體中文描述原因，作者資訊如實填寫，不冒用前任模型署名。
8. **不重跑已封存的 CSS 轉換。** `consolidate-legacy-css.mjs` 已移除；歷史可由 Git 查閱。內容抽取腳本的確認旗標仍保留。
9. **pipeline 維持 Python 3.11 相容。** 不使用 `match` 或執行期 `X | Y`；延後求值的註解依既有慣例。
10. **確認 shell 與編碼。** 本手冊為 PowerShell，換期 RUNBOOK 為 Git Bash；不要混貼。中文路徑加引號，Python 使用 UTF-8 輸出。
11. **改 CSS 前後比較 computed-style 快照。** 同一台機器、相同條件量測，順序本身會影響 cascade。
12. **不要擅改 production branch `master`。** Git 分支與 Cloudflare 部署環境必須對齊；雜湊網址不代表部署失敗。
13. **效能先量再改、改後再量。** 保存同機、同條件的前後證據。
14. **共享檔案的改動依序進行。** 原計畫 10–15 已完成；此規則不代表重新施工。
15. **寫入含正規表示式的檔案後核對跳脫字元。** 優先用結構化編輯，避免多層 shell 展開造成假性通過。
16. **瀏覽器工具依當前機器檢查。** 不沿用舊 Chrome 版本、安裝位置或沙箱假設；效能量測在受控條件執行。
17. **E2E 與其他重量級瀏覽器量測分開跑。** 避開 HMR 更新與同機搶 CPU；失敗先保存 `test-results/`，每輪可指定不同 `--output`。先看失敗證據，不把所有逾時一概當假紅；確認負載問題後可降為 `--workers=1 --timeout=120000`，不修改斷言或終止別人的程序。
18. **更新事實時搜尋其他文件。** 現況只集中在 ROADMAP；歷史數字保留日期，不偽裝成最新結果。
19. **重複結構與第三方關鍵行為需有一致性驗證。** 例如跨頁頁首、PWA 路由與條件式 UI；避免只驗預設畫面。
20. **修共用行為先找全部入口。** 點擊、GPS、表單送出與帶入流程皆要考慮。
21. **看得見的改動要看畫面。** 字級、文案、版面與 CSS 特異度不能只靠單元測試。
22. **在視窗內不等於點得到。** 用實際 click / tap 與命中檢查驗證浮層和控制項。
23. **外部回報先核對 build，再逐條重現。** 舊版本問題不重修；有效操作證據仍保留。
24. **零命中、超出收錄範圍及載入失敗各有訊息。** 不可靜默 return，讓使用者以為沒反應。
25. **字級、尺寸與條件狀態改動需重新掃 a11y。** 對比門檻會隨字級與粗細改變，新增頁面與狀態也需涵蓋。

## 文件整理原則

專案資料夾只留這幾份文件,不再新增日期資料夾、施工計畫或審查報告:

| 文件 | 用途 |
|---|---|
| `README.md` | 入口:網站、怎麼開、資料夾導覽 |
| `docs/ROADMAP.md` | 現況、已知問題、最近一次發布與驗證 |
| `docs/MAINTENANCE.md` | 環境、驗證、部署、備份、維護規則 |
| `docs/RUNBOOK-資料換期.md` | 官方換公告時的逐步操作 |
| `app/README.md` | 架構、資料溯源、測試 |
| `legacy/README.md` | 舊版站說明(凍結) |
| `pipeline/data/processed/*/` | 各期資料的驗證與對帳紀錄 |

過程紀錄寫在 commit 訊息;需要保存的證據(log、截圖、失敗 trace)放專案外的備份資料夾,再在 ROADMAP 記一句位置。
原始公告、資料 manifest 與 fixture 永遠保留。清理前確認完整路徑落在此專案,並先做一份 `git bundle --all`。
