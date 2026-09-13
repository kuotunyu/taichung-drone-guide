# 臺中無人機禁飛區域 — 專案總覽與路線圖(第二輪)

**寫成日期**:2026-09-05(第一輪八份計畫全部完成、網站上線後,再做一次 read-only 盤點)
**給誰看**:下一個接手的人或 AI session(預設 Claude Opus 5)。目標是**只讀這一份 + 對應的計畫檔,不需要任何對話脈絡就能開工**。
**狀態**:第 0 節的數字是 **2026-09-07 重新實測**(計畫 18 上線後);第 4 節各列的「證據」欄仍是當初發現問題時的實測值(那是問題的存證,不該改),「結論」欄才是現況。若你讀到時 `git log` 已有新 commit,先跑第 7 節的健檢再信任這些數字。
**第一輪的總覽**已併入第 3 節「已完成」;第一輪的八份計畫檔仍在 `docs/superpowers/plans/2026-09-05-01…08`,只作歷史參考。

---

## 0. 三十秒版本

- 這是一個**純靜態站**(Vite + TypeScript + MapLibre GL)+ 一條 **Python 資料 pipeline**,把臺中市政府公告的無人機禁限飛區 PDF 解析成 GeoJSON 上圖,並提供 GPS「我能在這裡飛嗎」查詢。定位:**作品集 demo 為主;手機上也要能單手完成查詢旅程**(2026-09-11 使用者更新,計畫 23)——「資料誠實 + 工程品質」與「效果」同等重要。2026-09-05 那一版寫的是「不是要做給飛手在戶外拿手機用的產品」;計畫 23 起兩種使用者都顧:作品集訪客用手機點開要一看就懂,真的想查地點的人要能單手完成「定位 / 點地圖 → 看結果 → 帶入風險檢查」。
- **網站已上線**:https://taichung-drone-guide.pages.dev(Cloudflare Pages,免費方案,純靜態零計費)。
- 資料**四個來源都是最新的**(2026-09-07 用 `check_freshness.py --all` 對官方端點實測,exit 0:市府公告 115年度第2次修正生效至今 45 天、民航局快照 2026-09-04、行政區界 1140318、管理規則 113/11/14)。以後只要跑 `cd pipeline && python check_freshness.py --all`。
- 關卡全綠:前端單元 / pipeline pytest / E2E / axe 零 critical/serious / `validate.py` / `crosscheck.py`;`npm run deploy` 會強制跑完整關卡才上傳。**測試數與覆蓋率一律以指令輸出為準**,這份文件不寫死(2026-09-13 計畫 27 完成時盤點:**725 單元**(79 檔)/ **98 pytest** / **220 E2E**(桌機 116 + 手機 104,spec 檔 23 + 19;`pwaOffline` 的 2 條另用 `playwright.pwa.config.ts` 手動跑)/ 語句覆蓋 **96.26%**)。
- **第二輪計畫 09–22 全部執行完畢並上線**,逐份結果見第 5 節。做到的:軟 404 與 og/canonical、Lighthouse a11y 與 seo 皆 100、重疊法律範圍全部列出、底圖掛掉時 GPS 與場域下拉照常可用、pipeline 換期路徑不再寫死且可演練、覆蓋率 89.9% → 96%、歷史文件歸檔;計畫 16 把五個教學/demo 區塊降級為預設收合並補回行動版跳段導覽(375px 全頁 62 → 20 個畫面);計畫 17 把地圖面積放大 2.25 倍。
- **網站現在是五頁**(計畫 20,2026-09-08 已上線):首頁(地圖 + 風險檢查 + 場域分析 + 情境 + 洞察 + 結論)、`/rules`、`/checklist`、`/quiz`、`/tables`。起因是使用者說「整個網頁有點太長了要滑很久」。首頁 1440 寬 **7,886 → 3,598px**(8.8 → 4.0 個畫面)、375 寬 **13,707 → 6,028px**(16.9 → 7.4 個畫面),DOM 節點 −22%、行動版 TBT −27%。五頁共用 `src/shell.ts`,導覽列同一份標記在首頁是錨點、在子頁是跨頁導覽。
- **計畫 18「地圖工作台」(2026-09-07 上線)**,起因是使用者對地圖的四點回饋。現在的樣子:**header 底下直接是視窗高度的地圖**,工具列與圖層浮窗浮在地圖上,結果在右側 360px 的三段式側欄(head / 可捲 body / foot),手機是可展開的底部抽屜。點任一點會列出**「這一點適用 N 項範圍」依嚴重度與 bbox 面積排序的清單**,而不是只顯示一個猜測的主答案。實測:1920 首屏地圖可見高度 **395 → 1,024px**、375 **0 → 583px**、地圖區塊圓角 / 邊框 **45 / 40 → 11 / 10**、地圖前的文字段落 **9 → 0**。
- **沒做到、且已決定不再追的**:行動版效能 70 分——瓶頸是 MapLibre 本身的 TBT,剩下手段超出作品集 demo 的合理投入(第 4 節 R2-P1-1)。**2026-09-07 拿計畫 18 上線前後的兩個正式部署同機同時比對:桌機 64 → 65(CLS 0.142 → 0.028)、行動 55 → 47**;行動掉 8 分是滿版地圖在受限 CPU 上多花 897 ms TBT 的代價,是「地圖是主角」這個需求的直接結果,如實記錄。`mountMap` 150 行也沒做到(實得 289,再抽只會變成一堆三行的包裝函式)。
- **原本懸而未決的那件事已經決定了**:42 筆 demo 場域與 20 個教學標記**全部保留**,但五個相關區塊改成預設收合(使用者 2026-09-06 選「降級為可收合」,不是移除)。細節與實測數字在第 4 節末尾。
- **計畫 23「首頁手機版」(2026-09-12 施工完成、待上線)**,`docs/superpowers/plans/2026-09-11-23-mobile-home.md`;規格 `docs/superpowers/specs/2026-09-11-mobile-design.md`。起因是使用者要「針對手機版使用者設計一套看得舒服的 UI/UX」。375×812 對正式站:頁首 97 → **56**、首屏地圖 583 → **624**、十個主要控制項 30 → **全部 ≥44**、授權署名 3 行 64px 且拖曳前不縮 → **一行,5 秒或互動後收成 ⓘ**、查到結果**自動半開**(上半地圖仍有 323px 可操作)、「⋯」與選單 Escape 關閉且焦點返回、KPI 1,022 → **357**、表單 980 → **698** 且送出後捲到結果、首頁全高 6,080 → **5,166**;axe 在六種條件式狀態 × 深淺兩色 0 違規;Lighthouse mobile accessibility 96 → **100**、CLS 0.006 → **0**(驗收時抓到 Task 4 帶進來的 0.051 並修掉,連改前那 0.006 一起消失)、performance 40 → 42;css-snapshot 1440 / 1024 除了兩個 `display: none` 的新元素與頁尾一行折行之外零差異。逐項見 `docs/ACCEPTANCE.md` 最後一節;iPhone 實機清單在規格 §5,等使用者上線後跑。
- **計畫 22「任務上下文與舊結果失效」(2026-09-11 上線,commit `3d4b1d8`)**,`docs/superpowers/plans/2026-09-10-22-task-context.md`。起因是 2026-09-10 第二輪外部評估(`docs/usability-review-2026-09-10/`);批次 0 重現發現評估者描述的「大甲淨水廠自動勾人群」其實是**全部 514 個場域 100% 都會勾**——legacy 正規表示式把公告原文「本區禁止遙控無人機飛航**活動**」的「活動」當成人群活動。做完的:帶入不再替使用者勾環境條件(改列「建議確認」,514 → 0);點地圖帶入帶**全部**命中與座標,選單帶入明說「已選場域資訊」;改欄位後舊結果標「條件已變更」、改行政區後官方限制保留並標「地點已變更」;去 `/rules` 看完回來任務原樣還在(sessionStorage);121 公尺文案與計分一致。02 文件本批 9 條回歸案例 8 條通過、T03 部分通過(地圖側欄沒有「時段待確認」)。逐項見 `docs/ACCEPTANCE.md` 最後一節。
- **計畫 21「查詢完整性與風險結果語意」(2026-09-09 上線)**。起因是 2026-09-08 一位以 computer use 實測的外部評估(`docs/usability-review-2026-09-08/`)找出三個 P0——點擊命中取決於圖層開關、重量高度空白仍算 0 分低風險、禁止飛航場域帶入後可變成低風險——2026-09-09 逐條核對全部成立(同資料夾的「審閱與補充」)。三項全部修好:圖層開關從此只影響繪製(關「市府公告」時同一點從 1 項回到 4 項、三者全關從「點下去沒反應」回到 4 項)、未填寫顯示「尚未評估」而不是 0 分低風險、帶入禁止飛航的場域後即使分數是 0 官方限制仍排在最上方。評估的 U04–U12 是後續 backlog,排程在審閱 §4。此外第 4 節 27 列裡 **23 列已結**;剩下四條都不是「忘了做」,是「查過之後決定不做」:R2-P1-1(行動版效能,瓶頸是 MapLibre 本身)、R2-P1-3(`mountMap` 行數)、R2-P3-9(深色模式底圖仍是亮的)、R2-P3-10(`npm audit` 5 個 high,全在建置期依賴,生產依賴是 0)。R2-P3-5 隨計畫 18 關閉(放大燈箱整個刪了),R2-P1-7 已修(2026-09-06)。

---

## 1. 專案是什麼、怎麼跑

| 項目 | 內容 |
|---|---|
| 目錄 | `app/`(前端)、`pipeline/`(資料)、`docs/`(文件)、`scripts/git-hooks/`(pre-commit);`legacy/`(舊版站,**凍結不動**;2026-09-07 從根目錄的 `index.html`/`css/`/`js/` 整包搬進來,因為放在最外層會被誤認成要打開的網站)——`app/tests/fixtures/generate-legacy-*.mjs` 會直接執行這些 legacy JS 產生保真 fixture,fixture 進版控且被 `charts.test.ts` / `data.test.ts` / `deliveredCopy.test.ts`(共 31 條)使用,刪掉就沒有「新舊逐位元一致」的證據。搬家後重新產生三份 fixture,內容逐位元相同(只有 `generatedAt` 時間戳不同,已還原以保留基準的擷取時間),31 條保真測試全過。**`assets/` 已於 2026-09-07 刪除**:歸檔的 `docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md` 把它列在凍結清單裡,但它從接手前就是空的(只有 `.gitkeep`)、全專案零引用,空目錄沒有可比對的內容;負責人核准。那份歸檔文件不改(它是當時的紀錄) |
| 前端 | Vite 8 + TypeScript 6(strict)+ MapLibre GL 5 + zod 4;無框架;PWA(vite-plugin-pwa);Node 22(`app/.nvmrc`) |
| 資料 | Python 3.9.13(`pipeline/.venv`,`pipeline/.python-version`)+ PyMuPDF + shapely + pyshp + requests;requirements 已釘死版本 |
| 版控 | git,分支 `master`(**不要改名**,理由見第 6 節第 12 條)。**沒有 remote、沒有雲端 CI**(使用者 2026-09-05 決定暫不放 GitHub);關卡改以本機強制(`app/scripts/verify-all.mjs` 三層 + pre-commit hook + deploy 前置) |
| 開網站 | 線上:https://taichung-drone-guide.pages.dev。本機開發:`cd app && npm run dev`(或雙擊根目錄 `啟動本機開發伺服器.bat`) |
| 部署 | `cd app && npm run deploy`(= `npm run verify` 七道關卡 + `wrangler pages deploy`)→ `npm run deploy:verify`(**37 項**線上驗證)。首次在新機器要 `npx wrangler login` |
| 資料更新 | **換期當天照 `docs/RUNBOOK-資料換期.md`**(給負責人本人,每步都有「應該看到什麼」);原理說明在 `app/README.md`〈資料更新〉 |

**一次跑完所有關卡**(接手時、每次改完都跑;`npm run verify` 就是這一串的前端部分):

```bash
cd pipeline && PYTHONIOENCODING=utf-8 .venv/Scripts/python check_freshness.py --all   # 四個來源是否最新;exit 0/1/2
.venv/Scripts/python validate.py --snapshot 2026-07-24_115-2                          # 交付資料硬斷言
.venv/Scripts/python crosscheck.py                                                    # 與民航局圖資對帳
.venv/Scripts/python -m pytest -q                                                     # 98 個,離線
cd ../app && npm run verify                                                           # 型別 x2 / lint / 單元 / pytest / build / E2E
```

Windows 下 Python 印中文要 `PYTHONIOENCODING=utf-8`。首次跑 E2E 要 `npx playwright install chromium`。新機器要 `cd app && npm run hooks:install` 掛 pre-commit hook。

---

## 1.5 換一台電腦繼續做(2026-09-06 新增)

**這個專案沒有 git remote**(使用者決定暫不放 GitHub),所以**版本歷史只存在 `.git/` 這個資料夾裡**。搬移時漏掉它 = 115 個 commit 與全部的決策紀錄一起消失,而且沒有任何地方救得回來。這是唯一一件做錯就無法復原的事。

### 搬什麼

整個專案 661 MB,但其中 588 MB 是可以重裝的東西。**先刪掉再複製**,剩下約 73 MB:

| 一定要帶 | 不要帶(到新機器重建) |
|---|---|
| `.git/`(31 MB,**最重要**) | `app/node_modules/`(446 MB) |
| 全部原始碼與 `docs/` | `pipeline/.venv/`(142 MB) |
| `pipeline/data/`(含 CAA 快照,已進版控) | `app/dist/`、`app/coverage/`、`app/test-results/`、`app/playwright-report/` |
| `.claude/launch.json`(已進版控) | `app/.css-snapshot/`(見下方注意事項 3) |
| | `__pycache__/`、`.pytest_cache/` |

`.claude/settings.local.json` 沒進版控,裡面是本機的權限授權,路徑還是舊的絕對路徑;**不用帶**,新機器讓 Claude Code 重新問一次就好。

**更保險的做法**:複製資料夾之外,另外做一份 `git bundle`——單一檔案、內含完整歷史、而且可以驗證:

```bash
git bundle create ../台中無人機-歷史備份.bundle --all
git bundle verify ../台中無人機-歷史備份.bundle   # 新機器上先驗這個再解開
```

### 新機器要做的事(依序)

```bash
# 1. 先確認搬過來的歷史是完整的
git log --oneline | head -3          # 最新 commit 應該與舊機器一致
git status --short                   # 應為空

# 2. 前端依賴(需要 Node 22,見 app/.nvmrc)
cd app && npm ci
npx playwright install chromium

# 3. pipeline 依賴(需要 Python 3.9,見 pipeline/.python-version)
cd ../pipeline
python --version                     # 先看手上這支是不是 3.9.x,決定用下面哪一行
python -m venv .venv                                              # 是 3.9.x 用這行
uv python install 3.9 && "$(uv python find 3.9)" -m venv .venv    # 不是 3.9.x 用這行(見注意事項 7)
.venv/Scripts/python --version       # 關卡:必須印出 Python 3.9.x,不是就砍掉 .venv 重建
.venv/Scripts/python -m pip install -r requirements.txt -r requirements-dev.txt

# 4. 掛回 pre-commit 閘門(關鍵,見注意事項 1)
cd ../app && npm run hooks:install

# 5. 部署授權(只有要部署時才需要)
npx wrangler login

# 6. 跑第 7 節的接手健檢,三段都綠才開工
```

### 注意事項

1. **`npm run hooks:install` 一定要跑。** pre-commit 的掛載方式是 `git config core.hooksPath scripts/git-hooks`——那是**本機 git 設定,不會跟著檔案走**。鉤子腳本本身有進版控,但不裝設定的話它永遠不會被呼叫,型別與 lint 的閘門就靜默失效了,而且不會有任何錯誤訊息。
2. **分支必須維持 `master`,不要改名。** 見第 6 節規則 12:`wrangler pages deploy` 用目前分支名決定正式 / 預覽部署。
3. **CSS 快照是機器相依的,不要跨機器比對。** `css-snapshot.mjs` 量的是 computed style,含字型度量;不同機器的字型與 DPI 會讓同一份 CSS 產生不同數字。新機器上要重新抓 `before.json`,**絕對不要拿舊機器的 before 跟新機器的 after 比**——那會產生一堆假的「回歸」。
4. **慢機器會讓部署閘門隨機失敗**(第 4 節 R2-P1-7)。`caaAirspace.test.ts` 吃 vitest 預設的 5000ms timeout,而它的主體是動態 import;機器忙的時候光 transform 就超過 5 秒。看到 `Test timed out in 5000ms` 就重跑一次,不是程式壞了。
5. **Windows 下 Python 印中文要 `PYTHONIOENCODING=utf-8`**,專案路徑含中文,指令裡的路徑記得加引號。
6. **wrangler 的登入憑證在使用者家目錄,不在專案裡**,所以新機器一定要重新 `npx wrangler login`。沒登入時 `npm run deploy` 會在七道關卡都跑完之後才失敗。
7. **`python` 不一定是 3.9,而且建錯版本不會有任何錯誤訊息。** 2026-09-06 實際換機器時,新機器的 `python` 是 Anaconda 的 3.11.7(其餘只有 uv 管的 3.11 / 3.12,沒有 3.9)。照原本的 `python -m venv .venv` 會安靜地建出一個 3.11 的 venv,`pip install` 也會成功——但 requirements 釘死的 PyMuPDF 1.24.14 / shapely 2.0.7 是 3.9 年代的輪子,而整個 pipeline 是照 3.9 的限制寫的(第 6 節規則 9)。**`verify-all.mjs` 只檢查 venv 存不存在、不檢查版本**(`app/scripts/verify-all.mjs` 的 `existsSync`),所以版本錯了關卡也不會擋你,問題會拖到很後面才爆。解法是用 uv 另外裝一支 3.9,不會動到系統或 Anaconda 的 python。實測 uv 0.9.22 裝出 CPython 3.9.25,四個釘死的套件版本全部裝得起來,98 個 pipeline 測試全過。
8. **PowerShell 顯示中文亂碼,是主控台編碼不是資料壞掉。** zh-TW 的 PowerShell 預設主控台編碼是 CP950(Big5),而 git 與 pipeline 腳本都吐 UTF-8,於是 `git log` 會印出 `docs: 禮1.5 鋆??ython 銝?摰 3.9` 這種東西。2026-09-06 換機器時實際遇到,當下已用 `od -c` 確認 repo 裡存的是正確的 UTF-8(`§` = `0xC2A7`),**只有顯示壞掉**。當場修:`[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $OutputEncoding = [System.Text.Encoding]::UTF8`;永久修就把這兩行加進 `$PROFILE`。**這條不是美觀問題**:`$OutputEncoding` 管的是送給外部程式的參數編碼,不修的話 `git commit -m "中文訊息"` 有機會把壞掉的位元組寫進 commit,那才是救不回來的。注意 VS Code 內建終端機讀的是另一個 profile(`Microsoft.VSCode_profile.ps1`),要另外設。

---

## 1.6 備份(2026-09-07 新增)

**目前這台電腦的硬碟是唯一一份。** 沒有 remote、沒有雲端 CI(使用者 2026-09-05 決定暫不放
GitHub),所以硬碟壞了、資料夾被誤刪,整個專案連同 18 份計畫與全部決策紀錄都會一起消失。

備份用 `git bundle`:把**整個版本歷史**打包成單一檔案,不含 `node_modules` / `.venv` /
`dist` 這些可重裝的東西(2026-09-07 實測 24 MB)。

```bash
cd "<專案根目錄>" && git bundle create "../台中無人機禁飛區域-備份-$(date +%Y-%m-%d).bundle" --all
```

產出後**一定要驗證**,再把那個檔案複製到**別的地方**(隨身碟、雲端硬碟、另一台電腦):

```bash
git bundle verify "../台中無人機禁飛區域-備份-<日期>.bundle"
```

看到 `The bundle records a complete history.` 才算數。

**放在同一顆硬碟上不算備份。** 複製出去才有意義。

**放到哪裡(2026-09-09 與使用者確認)**:**Google 雲端硬碟**(https://drive.google.com),
用瀏覽器上傳——這台電腦沒有安裝 Google Drive 桌面版,OneDrive 同步資料夾也是空的,
所以**不會**有「丟進某個資料夾就自動同步」這回事,一定要手動上傳。
建議固定放在雲端硬碟的 `台中無人機禁飛區域-備份/` 資料夾。

**本機只留最新一份。** bundle 是完整歷史,新的一份包含舊的全部內容;三個檔名只差日期的
檔案並排,是「傳錯一份」最常見的原因。2026-09-09 已刪掉 09-07 與 09-08 兩份本機檔案
(刪前用 `git merge-base --is-ancestor` 驗證兩者的 HEAD 都是當時 HEAD 的祖先)。

要還原:

```bash
git clone 台中無人機禁飛區域-備份-<日期>.bundle 台中無人機禁飛區域
cd 台中無人機禁飛區域   # 然後照 §1.5 把 node_modules 與 .venv 裝回來
```

**bundle 是某一刻的快照,不會自己更新。** 它只含「產生當下」的 commit,之後新增的都不在
裡面。什麼時候該重做一份:

- 做完一份計畫、或連續改了一批東西之後
- 資料換期跑完 pipeline 之後(那時 `pipeline/data/` 會有新的官方快照)
- 換電腦之前

### 備份紀錄

| 日期 | 當時的 HEAD | 大小 | 放到哪 |
|---|---|---|---|
| 2026-09-07 | `885d128`(計畫 18 上線 + 檔案整理) | 24 MB | Google 雲端硬碟(本機檔案 2026-09-09 已刪) |
| 2026-09-08 | `bebdd08`(計畫 19 + 計畫 20 上線 + 搜尋框修正) | 24 MB | Google 雲端硬碟(本機檔案 2026-09-09 已刪) |
| 2026-09-09 | 計畫 21 上線(`75601a8`)之後 | 26 MB | Google 雲端硬碟(使用者確認已上傳);`git bundle verify` 通過,bundle HEAD 與當時 repo HEAD 一致 |

> **紀錄裡不寫 bundle 自己的 HEAD**:bundle 一定是在某個 commit 之後產生的,而「把這一列寫進
> ROADMAP」本身又是一個新 commit,寫死 hash 永遠會差一個。這一欄記的是「這份備份涵蓋到哪一段
> 工作」,實際 HEAD 以 `git bundle list-heads <檔案>` 為準。
>
> 已知的替代方案:開一個 **私有** GitHub repo 當異地備份(不公開,只是 remote)。
> 使用者 2026-09-05 決定暫不放 GitHub,所以現在用 bundle;哪天改變主意,
> `git remote add` + `git push` 之後這一節就可以簡化成「記得 push」。

---

## 2. 資料現況(2026-09-05,四個來源皆獨立對官方端點實測)

| 資料 | 版本 | 來源 | 狀態 |
|---|---|---|---|
| 臺中市府禁限飛區 | 115 年度第 2 次修正(1150724 生效),**517 處 / 514 圖徵** | 市府公告 PDF → `pipeline/` 解析 | ✅ 最新(官網列表只有兩則,最新即此) |
| 民航局空域 | 2026-09-04 快照,4 筆(清泉崗紅/黃區、中國醫藥大學五權院區、童綜合醫院直昇機場) | `dronegis.caa.gov.tw` ArcGIS FeatureServer `UAV_fs_ryg` | ✅ 與現況語意相同(816 圖徵 / 253,551 頂點 / 屬性組合逐項一致) |
| 內政部 29 區界線 | 1140318 | data.gov.tw/dataset/7441(API 可讀版本號) | ✅ 仍為最新 |
| 遙控無人機管理規則 | 113/11/14 修正,多數條文 113/12/01 施行 | 全國法規資料庫 K0090083 | ✅ 無新版。頁面「部分條文尚未生效」指第 12 條第 2 項(交通部另定),與本站內容無關;細節在 `pipeline/data/reference-sources.json` |
| 20 個風險標記、42 筆 demo 場域 | — | legacy 教學資料 | 教學示意,UI 有標示(去留見第 4 節末) |

**三個必須記得的資料事實**:

1. **官方也會出錯,而且改過**:115-1 把中249/中509 各公告成半徑 0.05 度(≈5.5 km)的圓並標為禁止;1150724 改為小範圍禁止 + 5 km「演習/重大事件期間限制」。證據在 `pipeline/data/processed/2026-06-24_115-1/VERIFICATION.md`。這也是 restriction 多了 `event-restricted` 分類的原因。
2. **兩個官方來源可能互相不一致**:`中73` 在市府 PDF 與民航局圖資相距 19.76 km,已查證我們的解析正確,列在 `pipeline/crosscheck.py` 的 `ACKNOWLEDGED_MISMATCHES`。新出現的歧異會讓 `crosscheck.py` exit 1——**這是刻意的,不要為了綠燈把新歧異加進清單,要先回頭核對 PDF**。
3. **PDF 表格擷取會在列邊界弄丟座標**(2026-09-05 才發現):`parse_main.py` 現在用同頁 `get_text()` 行序補回並解交錯,`expected.json` 的 `inlineCoordPairs` 已更正為 9018(理由寫在該檔 `_note`)。中209 補回一點後首末仍差 151.73 公尺——**公告本身就少了約 19 個點**,`degenerate` 標記正確,不要再試著「修」它。

---

## 3. 已完成的事(用來判斷什麼不必再做)

### 接手前(2026-07-03,GPT-5.3 規劃 / Sonnet 4.6 執行)
MapLibre 地圖、29 區真實界線、20 個風險標記真經緯度、pipeline 解析 515 處、GPS point-in-polygon、地點搜尋、3D 地形、PWA、放大燈箱、294 單元 + 18 E2E。原始規劃已歸檔到 `docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md`,當時的驗收紀錄在 `docs/history/ACCEPTANCE-2026-07.md`。

### 第一輪(2026-09-05,Claude Opus 5;46 個 commit)

| 做了什麼 | 關鍵成果 |
|---|---|
| 資料更正與換期路徑 | 查明中249/中509 巨圈是官方錯誤;`fetch.py` 改取最新、內容判別 PDF、`parse_delta` / `merge`、圓形半徑、`event-restricted`;交付 115-2(517 處) |
| 民航局圖層 | `fetch_caa` / `assemble_caa` / `crosscheck`(推翻「民航局無開放資料」的舊結論);雙來源 GPS 判定 |
| 計畫 01 | pipeline 59 個 pytest |
| 計畫 02 | manifest race、重繪常數化、腳本護欄、死碼 |
| 計畫 03 | `main.ts` 拆成 `dataIndex` / `selectionCoordinator` / 10 個 `controllers/*` |
| 計畫 04 | 場域下拉(514+4 處鍵盤可選)、ARIA 修正、axe E2E(抓到深色 `.tab.active` 1.85:1 並修) |
| 計畫 05 | 刪重複的 `#charts`、導覽 4 → 7 |
| 計畫 06 | `html`/`h1`/`.kpi-card` 合併,computed-style 快照工具證明零回歸 |
| 計畫 07 | Cloudflare Pages 部署、`_headers`、部署後 12 項驗證 |
| 計畫 08 | 臨時管制區 spike:NO-GO(`docs/spikes/2026-09-05-caa-temporary-areas.md`) |
| 追加 | 修表格擷取掉座標(中210 烏日隔離站還原)、去掉寫死的「2026-06 公告」、本機三層關卡取代 CI、`check_freshness --all` |

### 第二輪(2026-09-05,Claude Opus 5)

| 做了什麼 | 關鍵成果 |
|---|---|
| 計畫 09 | `404.html` 讓 Cloudflare Pages 退出 SPA 模式(軟 404 修掉)、`robots.txt` / `sitemap.xml`、service worker 導覽 fallback 排除清單、`loader.ts` 收到 HTML 明確拋錯、og/canonical meta、圖例標題 h4 → h3;部署後驗證 12 → **16 項**全 PASS;Lighthouse accessibility **99 → 100**、seo **91 → 100**、`heading-order` 與 `robots-txt` 皆 0 → 1 |
| 計畫 18 | **地圖工作台**:header 底下直接是視窗高度的舞台、側欄三段式(head / 可捲 body / foot)、手機底部抽屜、點擊改成「這一點適用 N 項範圍」依嚴重度與 bbox 面積排序的清單、圖層依 zoom 減噪(小場域畫成點)、圓角收斂成三檔 token 並刪光陰影、網站只留一個名字。1920 首屏地圖 395 → **1,024px**,375 從 **0 → 583px** |


---

## 4. 第二輪:還有哪些地方可以做得更好(附證據)

分級:**P0** 會給錯資訊或壞掉 / **P1** 可量測的品質問題或會拖慢之後每一件事的債 / **P2** 產品與可用性 / **P3** 有更好。每項標示對應計畫檔(第 5 節)。編號從 R2- 開始,避免與第一輪混淆。

### P0 — 正確性

| # | 問題 | 證據(2026-09-05 實測) | 計畫 |
|---|---|---|---|
| R2-P0-1 | **線上任何不存在的路徑都回 200 + `index.html`**(軟 404)。`/robots.txt`、`/sitemap.xml`、`/this-does-not-exist`、`/data/nope.json` 全部如此。後果:搜尋引擎把 HTML 當 robots 解析(Lighthouse 報「359 errors」)、打錯的資料檔路徑不會報錯而是拿到 HTML、任何錯字網址都像「存在」 | `curl -I https://taichung-drone-guide.pages.dev/data/nope.json` → `HTTP 200 text/html`。原因:Cloudflare Pages 沒有頂層 `404.html` 就進 SPA 模式(官方文件:「If your project does not include a top-level 404.html file, Pages assumes that you are deploying a single-page application」) | ✅ **09 已完成並上線**(2026-09-05)。`deploy:verify` 16 項全 PASS,`/this-path-does-not-exist-9f3a` 與 `/data/nope.json` 都實得 **404**;Lighthouse `robots-txt` 0 → 1 |

### P1 — 可量測的品質問題

| # | 問題 | 證據 | 計畫 |
|---|---|---|---|
| R2-P1-1 | **效能**:Lighthouse 行動版 **48 分**——TBT 3,530 ms、TTI 7.0 s、主執行緒 6.9 s(Script Evaluation 4,636 ms、Style & Layout 1,837 ms);桌機 dev server 實測首次繪製 **2,008 ms**、單一 long task **1,317 ms**。主因是 `engine` chunk(MapLibre)腳本 3,663 ms + 12 個區塊同步渲染 + 2,539 個 DOM 節點。**不是**第一輪 P3-1 猜的 zod:實測 zod 驗 514 處只要 **9.9 ms**,那條已作廢 | `npx lighthouse https://taichung-drone-guide.pages.dev`;Playwright `PerformanceObserver('longtask')`;in-browser 計時 `officialZoneCollectionSchema.parse` | **10 已完成並上線**(2026-09-06,行動 42 → 56、桌機 85 達標)。**11 也做完了,但四個 task 回退了三個,行動版沒有再進步**(仍 49–56,視機器狀態)。11 的前提「掛載是 1.3 秒的 long task」實測不成立——`map:style-loaded` 到 `map:layers-added` 只有 **7 ms**,四個手法都建立在錯誤前提上。**建議停在這裡**:瓶頸是 MapLibre 建立與 style 解析造成的 TBT 約 2,300–2,800 ms,剩下的手段(預切 PMTiles、換底圖樣式、不用 MapLibre)超出作品集 demo 的合理投入。逐項結果與量測環境的限制見 `docs/perf/2026-09-05-baseline.md`。**2026-09-08 計畫 20(四頁拆分)後同機同時再比一次:正式站(舊,單頁)36 / 本地(新,五頁)35——等於打平**,而 TBT 7,347 → 5,397 ms(−27%)、DOM 節點 2,550 → 1,994(−22%)。分數沒動但主執行緒工作確實少了,代表瓶頸仍在 MapLibre 本身,與這一列原本的結論一致。注意上面那個 48 是別的機器狀態下量的,今天這台兩邊都只有 35–36;**跨日期比 Lighthouse 分數沒有意義,只能同機同時比** |
| R2-P1-2 | CSS 整併第一輪只做了 3 組;仍有 **24 個 selector 在同一情境下有 ≥3 份規則**(`select` 5 份、`.tab`/`.card`/`h2`/`.notice` 各 4 份、`.map-detail-panel` 在 ≤1180 內 5 份…)、**52 個有 2 份**。快照工具已就位,剩下是體力活 | `base.css` 2,560 行;盤點腳本 `app/scripts/css-duplicates.mjs` 已進 repo | ✅ **13 已完成**(2026-09-06)。**計畫記的數字是錯的**——實測是 16 個 >=3 份、37 個 2 份,不是 24/52;差額是把群組規則(`button, input, select {`)誤算成單獨宣告。合併 10 組(2 個 4 份 + 8 個 3 份),**剩下 6 組刻意不合併並加註解**:它們中間夾著同樣涉及該 selector 的 @media 覆寫,合併會反過來蓋掉它。base.css 2,565 → 2,530 行(未達計畫寫的2,300,因為母數本來就只有一半)。全程 css-snapshot 零視覺回歸 |
| R2-P1-3 | ~~`initMap()` 又長回 **271 行**~~ **描述已過時**:計畫 10 Task 3 把 `initMap()` 拆成 `loadMapData()`(只做網路與驗證)與 `mountMap()`(掛 MapLibre、加圖層、接線),`initMap` 這個名字已不存在。`mountMap` 仍然很長、`main.ts` 仍在 800 行上下。**做計畫 14 之前要先重新盤點行數**,不要照抄這一列的數字 | `app/src/main.ts` 的 `mountMap` | ◐ **14 已執行**(2026-09-06)。抽出六個 wiring 模組,`mountMap` **376 → 289 行**、`main.ts` 927 → 828。**未達計畫寫的 150 行**:剩下的是十來個各 10-25 行的接線區塊,再抽只會變成一堆三行的包裝函式,是把行數搬到別處而不是讓程式更好讀 |
| R2-P1-4 | 文件過度宣稱:`app/README.md` 寫覆蓋率「約 95%」,實測 **89.9%**(`palette.ts` 40%、`engine.ts` 52%、`sortHelpers.ts` 67%、`markers.ts` 71%);測試數寫 344/19,實際 408/27 | `npm run coverage`;`app/README.md:46,48,104,323` | ✅ **14 已完成**(2026-09-06)。覆蓋率補到 **96.24%**(重構後一度掉到 90.05%,新模組沒測試);README 改成「數量與覆蓋率一律以 `npm run coverage` 輸出為準」,只留一個帶日期的快照 |
| R2-P1-5 | pipeline 下次「完整重新公告」會先炸在 `parse_overflow.py:55` 的 `COLUMN_SEQS = [[1],[2],[3],[4],[5],[6,7,8,9],[131],[267]]`——欄與項次的對應寫死,新公告只要項次重編就錯,而且錯了不一定會被抓到(`assemble.py:210-226` 直接信它) | `parse_overflow.py:44-55`;完整重新公告的路徑自 115-1 之後從未在「新快照名稱」下演練過 | ✅ **15 已完成**(2026-09-06)。`derive_column_seqs()` 由欄頭與主表推導,寫死的常數改名 `COLUMN_SEQS_115_1` 並降級為回歸斷言;`rehearse_reissue.py` 用未來日期的快照名跑完整條鏈,演練第一次跑就抓到 `validate.py` 的版次閘門是從目錄名推的 |
| R2-P1-6 | **`e2e/a11y.spec.ts` 深色主題那條測試有競態:單獨跑會失敗、全套跑會過**。點 `#themeToggle` 之後沒等過場就掃 axe,而 `.map-filter-group button` 帶 `transition: ... color 0.16s ease`——機器夠快時 axe 量到的是過場中途的顏色,報 `button[data-map-level="all"]` 色彩對比 serious。後果:`npm run verify` 會隨機失敗,而它是 `npm run deploy` 的前置關卡,等於部署閘門本身不穩 | 2026-09-05 實測:單獨跑 `npx playwright test e2e/a11y.spec.ts` 連三次失敗(約 7 秒完成),全套 27 個跑則通過(該條耗時 46 秒);把當時的改動 `git stash` 掉、在乾淨樹上一樣失敗,確認與計畫 09 無關;在 click 之後加 400 ms 等待即穩定通過(實驗後已還原) | ✅ **已修**(2026-09-05)。`e2e/a11y.spec.ts` 加 `test.beforeEach` 呼叫 `page.emulateMedia({ reducedMotion: "reduce" })`——axe 量的是靜止狀態,不是動畫途中的每一格。**注意:必須用指令式的 `page.emulateMedia`**,在該檔用 `test.use({ reducedMotion: "reduce" })` 實測不生效(頁面內 `matchMedia` 仍回 false),原因未深究,別改回去。驗證:關掉動畫後實測 3ms 就已是最終色(未關時 84ms 還在中間色 rgb(141,149,147));單獨跑 `--repeat-each=5` 十次全過;另做變異測試——注入一條真的低對比規則,兩條測試都如預期失敗並報出 `color-contrast`,證明修正沒有讓測試失去偵測能力 |

| R2-P1-7 | **部署閘門會因機器負載而隨機擋下部署**。`tests/caaAirspace.test.ts` 那條測試的主體是 `await import("../src/map/layers/caaAirspace.ts")`,吃 vitest 預設的 5000ms `testTimeout`;機器忙的時候光是 transform 就超過 5 秒。這與 R2-P1-6 是同一類問題——閘門本身不穩,而它是 `npm run deploy` 的前置 | 2026-09-06 實測:`npm run deploy` 連續兩次分別在 Vitest 關卡被擋下與通過,失敗那次的訊息是 `Test timed out in 5000ms`,同一批測試單獨跑 469 條全過。當次 vitest 自己報 `transform 160.89s / import 284.61s`(平常約 82s / 145s) | ✅ **已修(2026-09-06)**。9 個測試檔、10 個含動態 import 的頂層 describe 各加 `{ timeout: 20_000 }`,全域 `testTimeout` 未動、沒有重試。**注意 vitest 沒有 `describe.configure`**(那是 Playwright 的 API),vitest 4 要用第二參數傳選項:`describe(name, { timeout: 20_000 }, fn)`。動手前先用一個睡 6 秒的探針測試檔證明過:不加選項會如實吐出 `Test timed out in 5000ms`,加了就通過。改完 469 條全過 |

### P2 — 產品與可用性

| # | 問題 | 證據 | 計畫 |
|---|---|---|---|
| R2-P2-1 | a11y 99 分唯一失分:圖例的 `<h4>` 跳過 h3(該區塊前一個標題是 `<h2>`) | Lighthouse `heading-order` → `div#mapLegend > div.map-legend-group > h4`;`app/src/map/panel.ts:300` | ✅ **09 已完成並上線**(2026-09-05,commit fa76827)。瀏覽器實測 84 個標題、heading-order 違規 0 筆;線上 Lighthouse 複驗:accessibility **100**、`heading-order` **1**、無任何未滿分項目 |
| R2-P2-2 | 沒有 `og:*` / `canonical` meta;分享到社群或通訊軟體沒有預覽卡 | `app/index.html:1-14` | ✅ **09 已完成並上線**(2026-09-05,commit c08b946)。線上 Lighthouse seo **91 → 100** |
| R2-P2-3 | 三層 fill 重疊時 click 依註冊順序「最後贏」,同一點落在 2 個場域只看得到 1 個(第一輪 P3-2,未處理) | `app/src/main.ts:498-503`;`interactions.ts:185` 註解明說「不做 queryRenderedFeatures」 | ✅ **12 已完成並上線**(2026-09-06)。三個 per-layer handler 換成一個 `map.on("click")` + `queryRenderedFeatures` + `resolveClickHits`;其餘命中列在面板「此點另有 N 項」可切換。`scripts/find-overlaps.mjs` 實測交付資料有 **586 對重疊、其中 250 對是市府場域 × 民航局空域** |
| R2-P2-4 | 底圖不可達時整個地圖 UI(含 GPS、場域下拉)不會初始化——`await style.load` 之後才接線(第一輪 P3-3,未處理)。GPS 判定根本不需要底圖 | `app/src/main.ts:406-411` | ✅ **12 已完成並上線**(2026-09-06)。`mountMap()` 拆成 A 段(不需要 style:GPS、場域下拉、搜尋、視角、還原狀態)與 B 段(需要圖層);B 段等 style.load 但加 8 秒逾時,逾時就在資料橫幅明說底圖沒載到(規則 5),底圖之後到了會自動補掛圖層。`e2e/basemapDown.spec.ts` 把底圖 abort 掉驗證整條路徑 |
| R2-P2-5 | 375px 版面不溢出,但地圖只有 **351×197 px**(`aspect-ratio: 16/9` 沒有行動版例外),幾乎不能操作 | `base.css:2305-2309`;2026-09-05 實機截圖 | ✅ **13 已完成**(2026-09-06)。<=480px 改 `aspect-ratio: 4/5` + `min-height: 420px`,375px 下地圖從 **287x320 → 287x420**。**原本記的「351x197」是錯的**——`.maplibre-container` 本來就有 min-height: 320px。E2E `responsive.spec.ts` 加一條守門(#map 高度 >= 380px) |
| R2-P2-6 | `如何開啟網站.md` 與 `打開新版網站.bat` 的定位已變(網站上線了,它們只是 dev server 啟動器),文件第一段已改但檔名與 .bat 內文仍像「這是開網站的方法」 | 根目錄 | ✅ **14 已完成**(2026-09-06)。`.bat` 改名為 `啟動本機開發伺服器.bat`,title 與 echo 都明說「這是本機開發伺服器,正式站在 pages.dev」;說明檔的重新上線那段改指向 RUNBOOK |

| R2-P2-7 | **1180px 以下完全沒有跳段導覽**。`.quick-nav` 的 7 個連結在 `@media (max-width: 1180px)` 內被 `display: none`,而且沒有替代方案(沒有漢堡選單、沒有其他錨點清單)。平板與手機使用者只能從頭捲到尾 | 2026-09-06 對**正式站**實測 375x812:頁面高 **50,149 px ≈ 62 個畫面**、11 個區塊,整頁唯一可見的錨點連結是「跳到主要內容」。`base.css` 的 `@media (max-width: 1180px)` 內 `.quick-nav { display: none }` | ✅ **16 已完成(2026-09-06)**。等到「42 筆 demo 場域去留」決定之後才做是對的:五個區塊改成預設收合後頁面砍到 20 個畫面,導覽形式跟著確定。`.quick-nav` 在 ≤1180px 改成可橫捲的一列 chip,≤820px 與主題切換鈕併第二列——sticky 頁首 139.0 → 141.0px,等於幾乎沒加高就多了一整列跳段導覽 |

| R2-P2-8 | **地圖只佔版面約 26% 的面積,而地圖「上方」的控制項堆疊比地圖本身還高**。地圖是這個站最重要的內容(使用者 2026-09-06),卻被擠在左欄下半部 | 2026-09-06 對正式站 1920x1080 實測:地圖本體 **875x492**(佔視窗高 46%);上方 topbar 97 + 搜尋 118 + 控制列 98 + 圖層 78 + 圖例 144 = **535px**;右欄寬 507 卻只有 **237 高**,有 920px 是空白 | ✅ **17 已完成並上線(2026-09-06)**。圖例與圖層開關搬到右欄那片空白、右欄收成 340px 固定寬、地圖高度改 `clamp(480px, 68vh, 820px)`。正式站實測 1920 下地圖 **1322x734**(面積 430,500 → 970,348,**2.25 倍**),上方堆疊 535 → **250px**;375px 維持原本的 287x420 不變。分三步:rail(`e21f0e1`)、欄寬與高度(`9555fc5`)、再加上使用者要求的 full-bleed 與搜尋列併入標題列(`26b1dcb`、`f626b6c`)|
| R2-P2-9 | **地圖是頁面裡的一張卡片,而且面板、層級、圓角、點擊優先序四件事一起讓它雜亂**(使用者 2026-09-06 四點回饋:右欄雜亂且下方看不到、無效空白與層級、點到哪都冒出清泉崗、圓角太多) | 正式站實測 2026-09-06:1920 首屏地圖只露 **395px**、375 首屏 **0**;點中科後面板 **493px** 藏在捲軸下;地圖區塊 **45 個圓角 / 40 個邊框 / 710 個節點**;`clickResolver.ts` 寫死 airspace > zone,200 呎黃區(bbox 480 km²)永遠蓋掉真正點到的小型禁止區 | ✅ **18 已完成並上線(2026-09-07,commit `06aab32`)**。header 底下直接是視窗高度的舞台、側欄三段式、手機底部抽屜、點擊改成依嚴重度與 bbox 面積排序的清單、圖層依 zoom 減噪、圓角收斂成三檔 token、網站只留一個名字。preview 實測(規格 §12 的量測腳本):1920 首屏地圖可見高度 **395 → 1,024**、地圖上緣 y **685 → 56**、圓角 / 邊框 **45 / 40 → 11 / 10**、地圖之前的文字段落 **9 → 0**、`.eyebrow` / `.meta-pill` **12 / 14 → 0 / 0**;375 首屏地圖 **0 → 583**、地圖上緣 **1,543 → 97**。**兩項未達標**:有邊框元素 10 > 目標 8(十個全是容器邊界或可互動元件,見第 5 節 18 段落的逐項);地圖區塊 DOM 節點 696 > 目標 400(其中 **570 個是 `#mapZoneSelect` 的 option / optgroup**——514 處場域的鍵盤入口,WCAG 2.1.1,不能刪;扣掉後結構節點 140 → 126)|
| R2-P2-10 | **計畫 18 上線後使用者用了一分鐘,對新版仍有四點不滿**:(1)有沒有辦法更好看;(2)邊框圓角還是太多;(3)無效空白、換行、層級、區塊還是太多;(4)「選擇地標」「依行政區…」兩個下拉為什麼特別凸出來 | 2026-09-07 對 dev:5180 於 1440 量(4 項命中,第一項展開):工具列裡搜尋框與兩個下拉 **48px**、bar 40px(`base.css` 的 `input, select { min-height: 48px }` 贏過 `height: 30px`,同一類問題第五次);下拉 placeholder 150px 塞在 148px 裡**被截字**;head 標題與清單第一項名稱**一模一樣**;第一項展開 **297px**(連結折 2 行、四行 meta、一行與徽章重複的通用文——506 處 prohibited 裡 **504 處**第一句就是「本區禁止遙控無人機飛航活動」);第三項徽章「演習/重大事件期間限制」折 2 行;body 內 **8 個邊框 5 個圓角**;foot 狀態列折 2 行;zoom 14 在西半部**視窗五個取樣點全在民航局紅區的 0.12 fill 裡**——整片粉紅的來源 | ✅ **19 已完成並上線(2026-09-07,commit `a703bef`)**。工具列三個控制項 48 → 30px 且下拉去白盒;head 標題改行政區、副標改計數(不再與清單第一項重複);清單去邊框(8 → **0**)、來歷合成一行、連結與徽章不再折行;foot 110 → **93px**;民航局紅區平常態 fill 0.12 → **0.04**。第一項展開 297 → **210**、收合項 98 → **82**。**五項未達計畫自訂的目標值**(head 77>60、第一項 210>190、收合 82>72、foot 93>92、舞台圓角 13>9),差距主要來自官方名稱本身折兩行(如「臺中清泉崗機場200呎以上禁止施放範圍」),不為了達標再砍內容;逐項見第 5 節 19 段落 |

| R2-P2-11 | **手機(≤820)上的首頁不好用**:頁首兩列且第 6 條導覽在畫面外、工具列控制項 30×30、授權文字 3 行浮在地圖中段、抽屜查到結果不自動展開、「⋯」Escape 不關、「帶入風險檢查器」20px 高、KPI 1,022px 擋在風險檢查器前、送出不捲到結果(第二輪外部評估 A04 / A11 / T18 / T19 / T29,第一輪 U08) | 2026-09-11 對正式站 375×812(iPhone 13 模擬)實測,見規格 `2026-09-11-mobile-design.md` §1 | ✅ **23 已完成**(2026-09-12,待上線)。頁首 97 → 56、首屏地圖 583 → 624、主要控制項全部 ≥44、署名一行且 5 秒 / 互動後收合、抽屜三態且查到結果自動半開、KPI 1,022 → 357、表單 980 → 698、全頁 6,080 → 5,166。A04 18 條要求中 11 條通過、5 條部分、2 條不在本計畫;子頁是計畫 24;逐條見 `ACCEPTANCE.md` |

### P3 — 有更好

| # | 問題 | 證據 | 建議 / 計畫 |
|---|---|---|---|
| R2-P3-1 | `docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md`(503 行,2026-07-03)是歷史文件卻仍被 `ROADMAP` §9、`ACCEPTANCE`、三個 `.ts` 檔註解當現行文件引用;`ACCEPTANCE.md` 866 行、24 個章節,接手前的 9 輪紀錄與本輪混在一起 | `docs/` | ✅ **14 已完成**(2026-09-06)。`docs/history/` 下兩個檔;`ACCEPTANCE.md` 866 → 170 行 |
| R2-P3-2 | `content.ts` 的 `metadata.updatedAt = "2026-06-29"` 已過時且無人渲染(第一輪 P3-6) | `app/src/data/content.ts:20`、`schema.ts:27`、`types.ts:113` | ✅ **14 已完成**(2026-09-06)。三處定義各刪一行(content.ts 的值、schema.ts 的欄位、types.ts 的型別) |
| R2-P3-3 | CAA 原始快照每次 3 MB(gzip)進 repo,每月抓一次一年 36 MB(第一輪 P3-4) | `pipeline/data/raw/caa/` | ✅ **15 已完成**(2026-09-06)。`prune_caa_snapshots.py` 保留最近 3 份的 gzip,舊的留 `source.json`(sha256 與抓取時間仍在);`fetch_caa.py` 抓完自動呼叫 |
| R2-P3-4 | `wrangler` 是 `^4.129.0` 浮動版本;其餘 dev 依賴也是 caret。部署工具鏈飄移不會被任何測試抓到 | `app/package.json` | ✅ **14 已完成**(2026-09-06)。wrangler 釘死 4.129.0;其餘維持 caret |
| R2-P3-5 | `mapEnlarge.spec.ts` 焦點循環測試曾在全套並行時失敗一次,未重現、產物已覆蓋,現以 `test.slow()` 處理 | 該檔已不存在 | ✅ **隨計畫 18 關閉(2026-09-07)**:放大燈箱整個刪除(規格 §7「放大按鈕與燈箱刪除」——地圖已經是滿版舞台,不需要另開一層),`enlarge.ts` / `mapEnlarge.test.ts` / `mapEnlarge.spec.ts` 三個檔都刪了,那條測試不存在了 |
| R2-P3-6 | Lighthouse `unused-javascript` 148 KiB(MapLibre 內未用到的功能)、`valid-source-maps`(engine chunk 無 source map) | Lighthouse | ✅ **已評估(2026-09-06,計畫 11)**:`unused-javascript` 是 MapLibre 內部未用到的功能,要處理只能換掉或自訂建置 MapLibre,不成比例;source map 對正式站非必需。**兩項都不處理** |
| R2-P3-7 | 計畫 13 的檔案 `2026-09-05-13-css-round2-mobile-map.md` 內含 **3 個真正的 NUL 位元組**,git 因此把它判定為二進位檔(commit d0b58d9 顯示 `Bin 0 -> 15973 bytes`),diff 看不到內容,之後修訂這份計畫時無法審查改了什麼 | 第 46、66、76 行,都在內嵌的 JS 片段裡當 key 分隔字元用(原意應是跳脫序列,卻寫成了實際位元組) | ✅ **已修**(2026-09-06,commit 9f1bd5d)。改成 `\u0000` 跳脫寫法,`file` 從 data 變回 UTF-8 text,之後的 diff 是純文字 |
| R2-P3-8 | `verify-all.mjs` 只檢查 `pipeline/.venv` 存不存在、**不檢查 Python 版本**。venv 若建成錯的版本(例如新機器只有 3.11),七道關卡照樣全綠,版本不符會拖到執行期才爆 | `app/scripts/verify-all.mjs:70` 的 `existsSync`;2026-09-06 換機器時實際踩到,見 §1.5 注意事項 7 | ✅ **已修(2026-09-06)**。`verify-all.mjs` 在 `existsSync` 之後加一道版本比對,不符就 `[stop]` 並印出重建指令。兩條路徑都實測過:3.9.25 對 3.9 正常放行;把 `.python-version` 暫時改成 3.11 後如實擋下(exit 2)。版本字串刻意用 `split` 取而不是正規表示式——這個檔要經 heredoc 寫入,少一個反斜線就會變成假性通過(規則 15) |

| R2-P3-10 | **`npm audit` 有 5 個 high(建置期依賴)**。生產依賴 `npm audit --omit=dev` 是 **0 個**——上線的網站不受影響——但建置工具鏈裡的 `postcss` 有 5 個 high | 2026-09-07 實測:`npm audit --omit=dev` → `found 0 vulnerabilities`;`npm audit` → `5 high severity vulnerabilities`(`node_modules/postcss`) | 無計畫;記在這裡。2026-09-06 剛換機器時刻意不動 lockfile(環境剛裝好就改依賴,風險不對稱),之後也沒有回頭處理。要做的話是 `npm audit fix` 之後跑完整七道關卡確認沒有回歸;wrangler 已釘死 4.129.0(R2-P3-4),其餘 dev 依賴是 caret |

| R2-P3-9 | **深色模式只換自訂圖層的顏色,底圖仍是亮的**。`engine.ts` 寫死一個 `styles/liberty` 底圖樣式,沒有深色版也沒有 `setStyle`,所以切主題之後亮色底圖配深色 UI | 2026-09-07 計畫 18 Task 8 目視發現(375 與 1440 都是);`app/src/map/engine.ts:7` | 無計畫;記在這裡。要修得換底圖樣式並在 `setStyle` 之後**重新掛上全部自訂圖層與 feature-state**(MapLibre 的 setStyle 會清掉自訂 source/layer),還要考慮多下載一份 style 與圖磚的成本。計畫 18 之前就存在,不是這輪造成的 |

| R2-P3-11 ✅ | **桌機側欄的行政區標題印兩次**:只點到行政區時,head 的標題是行政區名,body 第一行 `buildDistrictPanel` 的 `<h3>` 再印一次 | 計畫 23 Task 5 施工時看到;`app/src/map/panel.ts` 的 `hit__district-title` | **計畫 24 Task 4 結案**:`.map-sheet__body .hit__district-title` 的 `display: none` 從 ≤820 提升到所有寬度,e2e/mapSheet.spec.ts 補一條桌機斷言 |
| R2-P3-12 ✅ | **藏著的欄位錯誤仍佔 7px**:`.field-error { display: block }`(`base.css` 約 2113 行)蓋掉了 `hidden` 屬性,沒錯誤時上下 margin 還在,重量 / 高度兩格比下拉高 7px | 計畫 23 Task 6 量表單高度時發現 | **計畫 26 Task 2 結案**:`.field-error[hidden] { display: none }` 提升到所有寬度,桌機 label 110 → 106 |
| R2-P3-13 ✅ | **KPI 的文字值退成明體**:「尚未評估」「待查詢」「待重新計算」吃 `.kpi-card strong` 的 `--mono` 字型堆疊,那個堆疊沒有中文字,中文退回系統的襯線字 | 計畫 23 Task 6 截圖看到(375 與桌機都是) | **計畫 26 Task 2 結案**:`font-family: var(--mono), var(--font)`——數字仍等寬,中文字有中文字型可用(行高 44 → 38.4);契約由 `tests/kpiFont.test.ts` 讀 CSS 檔釘住 |

| R2-P3-14 ✅ | **搜尋連打兩次時,較早的 Nominatim 回應可能覆蓋較晚的** | 計畫 25 對 02 文件 T06 逐條時發現:點擊查詢是同步的幾何比對(`core/pointQuery.ts`),沒有競態;只有本地查無、走 Nominatim fallback 的那條路是非同步的,`createSearchController` 沒有丟棄過期回應 | **計畫 26 Task 3 結案**:`latestRequestId` 守衛,過期回應不寫 DOM、不呼叫 onResult;mutation 驗過 |

| R2-P3-15 ✅ | **首頁那張「風險場域資料表」在手機仍然橫向捲動** | 計畫 24 Task 1 施工時發現:它是 `#zoneTableBody`,走 `sections/zoneAnalysis.ts` 的 `buildZoneTableRows`(不是 /tables 的 `buildTableBody`),沒有 `data-label`,而且**一次列出所有篩選結果、沒有分頁**。第一版卡片 CSS 沒限定選擇器時,css-snapshot 量到首頁 `.table-card` 從 4,122px 爆成 12,466px | **計畫 26 Task 1 結案**:窄版顯示前 8 筆卡片 + 連到 `/tables#tab-zones`;匯出仍是全部篩選結果(E2E 下載 CSV 斷言 42 列) |

### 已重新評估、關閉的舊項目

| 舊編號 | 結論 |
|---|---|
| 第一輪 P3-1(zod 每座標 refine 阻塞主執行緒) | **作廢**。實測 zod 驗 `no-fly-zones.geojson` 9.9 ms、`districts.geojson` 5.8 ms,不是效能問題 |
| 第一輪 P3-7(分支改名 `main`) | **不做**。`wrangler pages deploy` 用目前 git 分支名決定「正式 / 預覽」部署,Cloudflare 專案建立時 production branch 設為 `master`;改名會讓之後每次部署都變成預覽網址。細節見第 6 節第 12 條 |
| 第一輪 P3-5(民航局綠區排除要在 UI 說明) | 已在 `caa-manifest.json` 的 `coverageNote` 與資料橫幅說明,圖例不再加字(圖例已經三組九項,再加會過長)。關閉 |

### 已決定:42 筆 demo 場域與 20 個教學標記 → 降級為可收合(2026-09-06)

使用者在「留 / 降級 / 移除」三條路裡選了**降級**:內容全部保留,但預設不攤開。計畫 16 已施工並上線。

**沒有刪任何東西。** `demoZones.ts` 與 `flightScenarios` 一列未改(`git log --oneline -- app/src/data/demoZones.ts` 沒有計畫 16 的 commit),風險引擎的 `calculateRisk(readRiskInput(), demoZones)` 也沒動。作品集敘事完整保留,只是收在收合列裡。

收哪五個是照 375x812 實測高度決定的,不是憑感覺:

| 區塊 | 改前高度 | 佔全頁 | 收合後 | badge |
|---|---|---|---|---|
| 情境範例分析 `scenario-analysis` | 12,580 px | 25% | 177 px | 教學示意,非官方資料 |
| 臺中風險場域分析 `zone-analysis` | 8,411 px | 17% | 235 px | 教學示意,非官方資料 |
| 飛行前 checklist `checklist` | 7,173 px | 14% | 235 px | 教學內容 |
| 安全知識測驗 `quiz` | 4,488 px | 9% | 235 px | 教學內容 |
| 自動洞察區 `insights` | 1,662 px | 3% | 177 px | 教學示意,非官方資料 |

維持展開的是「我能在這裡飛嗎」的主動線與真實法規:`taichung-map`、`kpiGrid`、`risk-checker`、`rule-brief`、`data-tables`(預設分頁是真實法規提醒)、`conclusion`。

**正式站實測(375x812):全頁 50,152 px / 62 個畫面 → 16,611 px / 20 個畫面,-66.9%。**

---

## 5. 路線圖與計畫檔索引(第二輪)

所有計畫檔在 `docs/superpowers/plans/`,編號承接第一輪(01–08 已完成)。每份都寫成「零脈絡也能做」:確切檔案與行號、要貼的程式碼、要跑的指令與預期輸出、每個 task 一個 commit。

| 順序 | 計畫檔 | 目標 | 估時 | 相依 |
|---|---|---|---|---|
| 09 ✅ | `2026-09-05-09-online-correctness.md` | 軟 404 修正(`404.html` / `robots.txt` / `sitemap.xml`)、loader 拒收 HTML、og/canonical meta、圖例標題層級 → a11y 100、部署驗證加 4 項 | 0.5 天 | 無 |
| 10 ◐ | `2026-09-05-10-performance-first-paint.md` | **先儀表化再動手**:`performance.mark` + Playwright 追蹤腳本 + Lighthouse 腳本;然後 preconnect、首屏不等地圖、區塊分段渲染。驗收:行動 ≥ 70 / 桌機 ≥ 85(達不到就把實測數字記下來,進 11) | 1 天 | 09(部署驗證) |
| 11 ◐ | `2026-09-05-11-performance-map-init.md` | 依 10 的量測決定:GeoJSON source `maxzoom`/`tolerance`、圖層分幀加入、engine chunk 預載、terrain source 延後。每個 task 都有「量到沒改善就回退」條款 | 1 天 | 10 |
| 12 ✅ | `2026-09-05-12-map-interaction-correctness.md` | 單一 click resolver(`queryRenderedFeatures`)列出全部命中;底圖失敗 GPS 與場域下拉照常可用(style.load 逾時) | 1 天 | 10(同動 `main.ts`,不可平行) |
| 13 ✅ | `2026-09-05-13-css-round2-mobile-map.md` | 重複度盤點腳本進 repo;24 個 ≥3 份 + 52 個 2 份合併(快照零回歸);375px 地圖高度 | 1 天 | 無(只動 CSS) |
| 14 ◐ | `2026-09-05-14-project-hygiene.md` | `initMap` 再抽成 wiring 模組(≤ 150 行)、覆蓋率補到 ≥ 93%、README 去寫死數字、歷史文件歸檔、`updatedAt` 刪除、wrangler 釘版、.bat 定位 | 1 天 | 12(同動 `main.ts`) |
| 15 ✅ | `2026-09-05-15-pipeline-reissue-rehearsal.md` | `COLUMN_SEQS` 改由欄頭與主表推導、完整重新公告 dry-run 腳本、CAA 快照保留策略、`docs/RUNBOOK-資料換期.md` | 1 天 | 無 |
| 16 ✅ | `2026-09-06-16-demo-collapse-and-mobile-nav.md` | 五個教學/demo 區塊改為預設收合(原生 `details`,不寫 JS)、≤1180px 補回跳段導覽(R2-P2-7)。375px 全頁 62 → 20 個畫面 | 0.5 天 | 使用者對「demo 去留」的決定 |
| 17 ✅ | `2026-09-06-17-map-gets-the-stage.md` | 圖例與圖層開關移到右欄 rail、右欄收成 340px、地圖高度改視窗比例;計畫外追加 full-bleed 與搜尋列併入標題列。1920 下地圖面積 **2.25 倍** | 0.5 天 | 使用者對版面方向的選擇 |
| 18 ✅ | `2026-09-06-18-map-stage.md` | **地圖工作台**(R2-P2-9):header 底下直接是視窗高度的舞台、側欄三段式、手機底部抽屜、點擊改成依嚴重度與 bbox 面積排序的清單、圖層依 zoom 減噪、圓角收斂成三檔 token、網站只留一個名字。規格已核可 | 3 天 | 12、14、16、17(都動 `main.ts` 與版面);**獨占 `main.ts`,不可與其他計畫平行** |
| 19 ✅ | `2026-09-07-19-map-stage-polish.md` | **地圖工作台收斂**(R2-P2-10):工具列三個 48px 控制項回 30px、下拉去白盒;側欄 head 放行政區、清單去重複 / 去邊框 / 去換行;foot 一行化;民航局紅區 fill 0.12 → 0.04。**不重做版面**,只在規格之內收密度 | 1 天 | 18(在它之上);**獨占 `stage.css` 與 `hitList.ts`** |

**09 已完成並上線(2026-09-05)**。Task 1–5 各自 commit:`b1bf421` 三個靜態檔與 SW 排除清單、`06e6394` loader 拒收 HTML、`c08b946` og/canonical meta、`fa76827` 圖例標題 h4 → h3、`a09f583` 部署驗證加 4 項。部署後實測:

| 驗收項 | 改前 | 改後 |
|---|---|---|
| `deploy:verify` | 12 項(新 4 項全 FAIL,兩項實得 200) | **16 項全 PASS** |
| Lighthouse accessibility | 99 | **100** |
| Lighthouse seo | 91 | **100** |
| `heading-order` / `robots-txt` | 0 / 0 | **1 / 1** |
| 前端單元測試 | 399 | **408** |

施工中撞到、另外記進第 4 節的兩件事:**R2-P1-6(a11y 測試競態)已於同日修掉**(部署閘門不再隨機失敗);**R2-P3-7(計畫 13 檔案裡的 NUL 位元組)仍開著**,開始做計畫 13 時順手處理。

**10 已完成並上線(2026-09-06),但只達成一半目標。** Task 1 儀表化與基線(`06e58d1`)、Task 2 preconnect(`69bb81b`)、Task 3 地圖掛載推到第一幀之後(`adf5b94`);**Task 4(下折區塊 idle 分批渲染)實作完、量完、回退了**(`fb3b758`)——它自己的驗收條件是 TBT 下降,而 TBT 沒動,理由與完整 A/B 數字在 `docs/perf/2026-09-05-baseline.md`。Task 5 部署與線上量測完成,`deploy:verify` 16 項全 PASS。

線上實測:**行動版 42 → 56(未達 70)、桌機 85(達標)**;LCP 少 2.95 秒、TTI 少 2.1 秒。

做計畫 11 之前先讀 `docs/perf/2026-09-05-baseline.md`,那裡有三條會影響你怎麼量的結論:(a) 這個環境的 perf-trace **3 次中位數不足以判定 100 ms 等級的差異,要用 7 次以上**;(b) Lighthouse 在 localhost preview 上分辨不出這個等級的改動,桌機分數自身就在 76–87 間跳;(c) **preview 完全預測不到線上結果**——preview 上三個改動全都像沒效果,一上線就是 42 → 56。

**11 已執行完畢(2026-09-06),但四個 task 回退了三個,效能沒有再進步。** Task 1(source 切圖磚選項)、Task 2(圖層分幀)、Task 3(engine chunk 預載)都實作、量測、回退了;只保留 Task 4(地形 source 按需註冊,語意修正)。真正的收穫是**發現並修掉一個計畫 10 部署上去的 bug**:隱藏分頁不觸發 rAF,導致「在新分頁開啟」的使用者地圖永遠不初始化(`8d584a0` 發現與初版修法、`cda9546` 修正初版造成的行動版回歸)。

**做計畫 12 之前必讀 `docs/perf/2026-09-05-baseline.md` 的計畫 11 那一節**,特別是「量測環境已經不可信」:同一個對照網址在同一小時內量到 56 / 56 / 46,preview 上同一份程式碼的 `map:style-loaded` 從 730 漂到 879 ms。**這台機器上小於 10 分的 Lighthouse 差異、小於 100 ms 的 perf-trace 差異都無法判定。**要再做效能工作,先解決量測環境。

**12 已完成並上線(2026-09-06)。** 這是第二輪到目前為止唯一「修掉會誤導使用者的行為」的計畫,不是效能或整理。Task 0 的 `scripts/find-overlaps.mjs`(`c9a9835`)、Task 1 純函式 `resolveClickHits`(`0d62d7d`)、Task 2 單一 click resolver 與面板清單(`a29513a`)、Task 3 底圖掛掉時 A/B 分段(`87ed102`)。E2E 27 → 30。

兩個順帶要知道的事:(a) `waitForAppReady` 補等 `#mapLayerToggles input`——原本等的兩個信號現在都在 A 段就出現,只等它們會讓測試在 B 段還在插 DOM 時開始點;(b) 寫點擊 canvas 的 E2E 要先 `scrollIntoViewIfNeeded`,地圖在頁面約 y=1138,`page.mouse.click` 用視窗座標,不捲進來會點在畫面外而且只表現為斷言逾時。

**15 已完成(2026-09-06)。** `7851564` 欄對應改由主表推導、`acb5f9e` 換期演練腳本、`ca37dcf` CAA 快照保留策略、`4056a62` RUNBOOK。pipeline 測試 82 → 98。

**換期當天請照 `docs/RUNBOOK-資料換期.md` 做,不要照這份 ROADMAP。** RUNBOOK 的讀者是負責人本人,每一步都有「應該看到什麼」。

演練腳本抓到的那個坑值得記住:`validate.py` 的版次閘門是 `version_tag = snapshot.split("_", 1)[-1]`,直接從**目錄名**推。演練用的假快照若編一個未來版次,等於宣稱「這是 115-2 之後的公告」卻餵它 115-1 的資料,中509/中249 那兩個官方巨圈錯誤就會被反向斷言如實抓到。所以假快照沿用來源版次、只改日期。

**13 已完成(2026-09-06)。** 順手先修掉 R2-P3-7(`9f1bd5d`),再做盤點腳本(`3bdde5d`)、`.notice`/`h2` 合併(`a1a4fd3`)、行動版地圖(`1cbe263`)、八組合併(`5f3cd94`)、六組加註解(`869fb26`)、死 class 掃描(`5df1aef` 刪過頭、隨即還原並改成註記原因)。

**Task 4 的死 class 清理最後是「零刪除」,而且那是對的。** `css-unused.mjs` 列出兩個候選:`.swatch-official-other` 與 `.swatch-marker-low`。CSS class 本身確實沒人用(legend.ts 沒列、risk-points 資料也只有極高/高/中),但它們對應的 `--swatch-*` token 與 `palette.ts` 的 `MAP_PALETTE.official.other` / `marker.low` 是一組,由 `tests/palette.test.ts` 守著同步——那兩個顏色是地圖上「分類沒對到時」的退路。刪掉 token 之後 `npm run deploy` 的第 4 道關卡直接擋下來,**沒有上傳**。已還原,並在 base.css 寫明「看到 css-unused 列它們時不要刪」。

**做這份計畫學到最重要的一件事:CSS 重複不一定能合併。** 14 組看似重複的規則裡有 6 組是為了 cascade 才分開的——第一份與最後一份之間夾著同樣涉及該 selector 的 @media 覆寫,把區塊搬到最後就會反過來蓋掉 media query。這是實際撞出來的:合併 `.site-header` 之後快照抓到 820px/375px 的頁首從單欄變三欄。那 6 組現在都有註解寫明原因。

**也別再嘗試自動化合併。** 試過一次,弄壞 118 處:`body` 第二份的 `background` 簡寫會把`background-size` 重設成 auto,自動工具照搬第一份的 `background-size` 就改變了背景。正確性取決於「這個屬性在這個位置被誰蓋掉」,那不是解析宣告就能判斷的。

**14 已執行(2026-09-06),六件事做完五件半。** `ab542d3` wiring 抽出、`c6ce717` 覆蓋率、`89baa88` README 去寫死數字、`ddcce4b` 歷史歸檔、`156161f` 刪 updatedAt、`1d99877` wrangler 釘版與 .bat 定位。

**沒做到的是 `mountMap` <= 150 行**(實得 289)。開工時實測 376 行,不是計畫寫的 271——計畫 12 的 click resolver 與 A/B 兩段分割都加在裡面。抽出六個 wiring 模組之後剩下的是十來個各 10-25 行的接線區塊,每個都只是「把某個 DOM 交給某個 factory」,再抽會變成一堆三行的包裝函式。**行數搬到別處不等於程式更好讀**,所以停在這裡。

順帶記一個做重構時容易忽略的事:**抽模組會讓覆蓋率先掉**。六個 wiring 模組剛抽出來時沒有測試,總體從 93.45% 掉到 90.05%,補完才回到 96.24%。重構與補測試要當成同一件事,不然數字會在中間那個 commit 難看。

**16 已完成並上線(2026-09-06)。** `7d5eccd` section-fold 元件與 insights 試作、`36ac3e5` 場域分析與情境範例、`23b5e8e` checklist 與測驗、`c5eef95` 展開後的 a11y 掃描、`8e38d29` 行動版跳段導覽(R2-P2-7)、`c07e68c` 窄螢幕外觀修正。正式站 375x812 全頁 50,152 → 16,611 px(62 → 20 個畫面);`deploy:verify` 16 項全 PASS。

**兩個決定值得記下來。** 一、**用原生 `<details>`/`<summary>`,不寫任何 JS**:鍵盤本來就能操作、螢幕閱讀器有 disclosure 語意、沒有 JS 也能展開,而且收合的內容仍留在 DOM 裡,所以 render 函式與單元測試零改動——只有需要「看得見才能點」的 E2E 要先展開。二、**按鈕絕對不能放進 `<summary>`**:點按鈕會連帶觸發展開收合。checklist 與 quiz 的重設 / 匯出鈕原本就在 `.section-heading` 裡,必須移出到 fold body,`sectionFold.spec.ts` 有一條專門守著「summary 內 button 數為 0」。

**收合會讓 a11y 覆蓋率靜默流失。** 收合的內容不在無障礙樹裡,axe 從此掃不到那五個區塊。所以加了第三條 a11y:直接對 `details` 設 `open` 再掃一次,並斷言 fold 數為 5。不加的話,哪天收合區塊裡出現對比不足,測試會安靜放行。

**這份計畫踩到的排版問題,自動化測試一個都抓不到。** 強調色 bar 壓在 eyebrow 文字上(CSS 快照不取樣 `::before`)、h2 在 375px 折成兩行讓收合列比原標題還高(快照只比對既有選擇器)、平板的主題切換鈕被擠到第三列(這個快照有抓到,靠的是 `.site-header` 的 `grid-template-columns` 變成 `930px 0px`)。**動版面的計畫,部署前一定要對正式站截圖用眼睛看**,只看綠燈會漏。

**17 已完成並上線(2026-09-06)。** `e21f0e1` 圖例與圖層開關移到 `.map-side-rail`、`9555fc5` 欄寬與高度重配(含特異度回歸的修正)。正式站實測見第 4 節 R2-P2-8。

**這份計畫最該記住的是「用 id 提高特異度要付的代價」。** 欄寬與地圖高度都掛在 `#mapBoard` 上(為了不誤傷共用 `.official-map-board` 的 `#gps-check`),結果一併蓋掉了 `@media (max-width: 1180px)` 內用 class 寫的 `grid-template-columns: 1fr`,以及計畫 13 為 375px 訂的 `aspect-ratio: 4/5`。後果是 1024px 地圖從 940 縮到 582、**375px 被壓成 52x612**。兩條都要用同樣的特異度寫回來。

**而當時全套 E2E 仍然全綠。** 既有的 responsive 測試只驗地圖高度(612 >= 380,通過),沒有人驗寬度;是 CSS 快照的 `.maplibre-container` width 287 → 52 抓到的。**這是「快照不是形式,是唯一會看寬度的東西」的第二個實例**(第一個是計畫 13 的 `.site-header`)。修完之後補了三個寬度的守門:地圖寬度必須吃到整塊 board 的一半以上。

**計畫做完之後使用者追加了兩件,一併記在這裡。** `26b1dcb` 地圖區塊 full-bleed(桌機放寬到 1720px,其餘區塊維持 1440——刻意讓主角比別人寬);`f626b6c` 搜尋列併進標題列(`.map-topbar` 原本 `space-between` 卻只有一個子元素、右半邊全空,而表單自己佔一整列 118px)。正式站 1920 下地圖因此從 1042x734 再到 **1322x734**,上方堆疊 380 → **250px**。

---

**18 已完成(2026-09-07)。** 十個 task,十一個 commit:

| Task | commit | 內容 |
|---|---|---|
| 規格 | `2279d5b` | 設計規格(R2-P2-9 的依據) |
| 計畫 | `dd9de57` | 10 個 task 的施工計畫 |
| 1 | `2e4453f` | 圓角收斂三檔 token、刪全部 52 個 box-shadow、抓 CSS 快照基線 |
| 2 | `468a3f1` | header 只留一個名字、導覽改純文字、主題切換改圖示鈕、刪 12 個 eyebrow |
| 3 | `ed2809e` | 點擊解析改成「全部命中依嚴重度 → bbox 面積」排序 + 清單 HTML 純函式 |
| 4 | `96d2368` | 舞台骨架:視窗高度地圖、三段式側欄、工具列與圖層浮窗、刪放大燈箱與 GPS 卡 |
| 5 | `8987a32` | 點擊 / 下拉 / 搜尋都走同一套清單,展開哪項地圖就高亮哪項 |
| 6 | `5714611` | GPS 定位查詢併入側欄,與點擊共用清單 |
| 7 | `88a9231` | 搜尋下拉可收起、圖層浮窗開合持久化、工具列 E2E |
| 8 | `e5f9373` | 圖層減噪:小場域低 zoom 畫成點、填色降透明度、黃區不填色、教學標記預設關 |
| 9 | `c9b5097` | 手機底部抽屜;下拉真的搬進「⋯」而不是藏掉 |
| 10 | (本次) | 刪死 CSS、驗收量測、規格三處更正、文件 |

**驗收指標(規格 §12,preview 實測)**

| 指標 | 目標 | 1920 實得 | 375 實得 |
|---|---|---|---|
| 首屏地圖可見高度 | ≥900 / ≥500 | **1,024** ✅ | **583** ✅ |
| 地圖上緣 y | 56 / 96 | **56** ✅ | **97**(+1 是 header 的底線,見 Task 9) |
| 圓角元素 | ≤12 | **11** ✅ | **9** ✅ |
| 有邊框元素 | ≤8 | **10** ❌ | **7** ✅ |
| 地圖區塊 DOM | ≤400 | **696** ❌ | 同 |
| 地圖之前的文字段落 | 0 | **0** ✅ | **0** ✅ |
| `.eyebrow` / `.meta-pill` | 0 / 0 | **0 / 0** ✅ | 同 |
| E2E 條數 | ≥47 | **54** ✅ | — |

**兩項未達標,連同理由記在這裡(規格說不得刪指標)。**

*有邊框 10 個*:MapLibre 縮放鈕、工具列容器、地標下拉、場域下拉、等級篩選的 active 鈕、「⋯」的 summary、圖層浮窗的 summary、定位鈕、側欄容器、側欄 foot 的分隔線。**十個全是容器邊界或可互動元件**。計畫建議「超過 8 就把等級篩選鈕的邊框改 transparent」——但實測只有 `.active` 那顆有邊框,那正是「目前選哪一級」唯一的視覺指示,拿掉是為了湊數字而讓介面變差。不改。

*DOM 696 個*:其中 **570 個是 `<option>` / `<optgroup>`**(`#mapZoneSelect` 一個就 549 個節點:514 處場域 + 29 個行政區分組)。那是計畫 04 為了 WCAG 2.1.1 補的、514 處場域唯一的鍵盤與清單入口(地圖 canvas 本身鍵盤到不了),不能刪。改前的 710 同樣含這 570;扣掉之後結構節點是 **140 → 126**。目標值 400 訂的時候沒把 option 算進去,是指標本身訂錯,不是實作沒做到。

**效能**(`perf-trace` 對 preview 各 7 次中位數,詳見 `docs/perf/2026-09-06-map-stage.md`):`map:style-loaded` **1,208 → 1,096 ms**、`map:layers-added` **1,221 → 1,132 ms**、`map:ready` **1,223 → 1,136 ms**、long task 總和 **1,288 → 1,141 ms**、FCP **312 → 260 ms**。規格只要求不劣化超過 ±100 ms,實測全部是改善。LCP 312 → 916 ms 看似劣化,實測 LCP 元素是側欄的空狀態 `<p class="muted">`(不是 canvas——canvas 不是 LCP 候選元素),原因是首屏最大的文字從靜態 HTML 變成 JS 寫入;三次量到 1,424 / 524 / 568,變異極大,不宜下強結論。改進方向記在 perf 文件裡。

**已上線(2026-09-07,`06aab32`)。** `deploy:verify` 16 項全過;正式站的驗收指標與
preview 完全一致。Cloudflare 標示 `Environment: Production` / `Branch: master`——
wrangler 印出的 `a9e8b2af.` 前綴是**每次部署都會有的專屬別名**,不是預覽部署的徵狀,
規則 12 的判準是「正式網址有沒有更新」(實測已更新)。

**Lighthouse 用「上一個正式版」當對照組同機同時量**(記錄在案的桌機 85 是不同日期、
不同機器狀態的數字,不能直接比;Cloudflare 保留了 `3be62e02` = commit `832af45`):
桌機 **64 → 65**(CLS **0.142 → 0.028**),行動 **55 → 47**(TBT **3,574 → 4,471 ms**),
accessibility / best-practices / SEO 維持 **100 / 100 / 100**。行動掉 8 分是滿版 canvas
在受限行動 CPU 上的光柵化成本,是「地圖是主角」的直接代價,如實記錄。

**對正式站看過五個畫面**(規格 §15),結論見 `docs/ACCEPTANCE.md`。過程中修正了自己
兩個判讀錯誤:手機的圖資標示不是版面缺陷(互動後從 84px 縮成 24px 的 ⓘ,是 MapLibre
compact 模式的設計);1920 的搜尋框佔 927px 看起來很空,但符合規格 §7 且只在 ≥1600px
明顯,記錄不改。

**這份計畫最該記住的三件事:**

**一、內文區的排版尺度會漏進密集的介面元件,而且一漏就是四次。** base.css 為長文章訂的 `p / .muted / .notice { font-size: 1.16rem }`(html 19px = 22.04px)、`.reason-list li { padding: 15px; border; background }`、`input, select { min-height: 60px }`、`label span { display: block; margin-bottom: 8px; font-size: 1.12rem }` —— 這四條都是元素或類別選擇器,**一定贏「從容器繼承」**,於是:側欄的免責變成整區最大的字(22px,佔 foot 116/191px)、搜尋下拉一列 86px(320px 只放得下 3.7 筆而不是規格要的 8 筆)、圖層開關一列 62px。**新做一塊密集 UI 時,不要假設它會繼承容器的字級**——寫死或明確 `inherit`。

**二、用 id 提高特異度的代價,這輪又付了一次(第四次)。** 計畫 17 留下的 `#mapSearchForm { flex: 0 1 560px }` 蓋掉 stage.css 的 `flex: 1 1 220px`,搜尋框因此沒有照規格「佔剩餘寬度」;計畫 17 的 `#taichung-map { width: min(1720px, …) }` 把新舞台卡在 1720 而不是滿版。前三次是 `#mapBoard` 欄寬、`#taichung-map` 區塊寬、`.map-topbar`/`#mapSearchForm`。**動版面之前先 grep 有沒有 id 選擇器壓在同一個元素上。**

**三、「測試全綠」與「畫面可用」是兩件事,而且這輪每個 task 都用眼睛抓到東西。** 免責 22px、`display: inline` 破壞 `<details>` 收合、`<details>` 放在 `<p>` 裡是無效 HTML、搜尋結果置中(`<button>` 的預設 `text-align`)、圖層開關一列 62px、GPS 連結重複兩次——**沒有一項會讓任何測試變紅**。量測方法本身也錯過兩次:`height > 0` 會把收合 details 裡看不見的元素算進去(要用 `checkVisibility()`),而「首屏地圖可見高度」在手機上必須扣掉橫跨全寬的抽屜,不然會量出 715 而使用者只看得到 351。

**四、計畫寫的東西不能照抄。** 這輪修正了計畫的:資料統計(357 → 實算 361 個 <0.1 km²、20 個 ≥5 km²)、`DEAD_PREFIXES` 含 5 個還活著的 class(照抄會刪掉在用的規則)、`isDead` 配不到連字號(`.map-command` 配不到 `.map-command-header`,8 條規則會靜默留下)、E2E 斷言字串與實際文案不符、`.locator("summary")` 命中內外兩層 details、手機把下拉 `display: none` 藏掉(規格要的是搬進「⋯」)、`zoneCountPhrase` 加了沒人用的相依。**照圖施工不等於照字面施工。**

**同一個特異度陷阱在這一輪出現了三次**:`#mapBoard` 欄寬、`#taichung-map` 區塊寬、`#mapSearchForm` 欄數。都是「為了不誤傷共用 class 的兄弟元素而改用 id」,然後連帶蓋掉 `@media` 內用 class 寫的窄螢幕規則。**結論:需要 id 特異度時,一律再用 `min-width` 把作用範圍關在桌機,不要跟 `max-width` 的 class 規則比特異度。**

**另一個結構性限制:圖例不能放進 `#mapDetailPanel`。** 那個 aside 的內容是 `main.ts:494` 的 `setHtml("mapDetailPanel", html)` 整個換掉 innerHTML 的,放進去等於點一下行政區就被清空——所以要另包一層 `.map-side-rail` 讓它們當兄弟。`mapStage.spec.ts` 有一條專門模擬重繪後兩塊還在不在。

**建議執行順序**:09 → 10 → 11 → 12 → 13 → 14 → 15。09 先做是因為它是 P0 且最小;10/11/12/14 都動 `main.ts`,**必須依序、不可平行**;13 與 15 不碰 `main.ts`,可以插在任何空檔(例如 10 量測跑很久的時候)。

**計畫裡的程式碼都是 2026-09-05 針對當時的檔案內容寫的,沒有實際執行過。** 施工時若貼上去型別不合或測試沒過,先看是不是檔案在計畫寫成之後被前一份計畫改動了(10 之後 `main.ts` 行號會大幅變動,12/14 都有註明)。修正原則是**忠於計畫的意圖與驗收條件**,不是忠於逐字的程式碼。

---

---

**PWA 更新後的舊版問題已修(2026-09-07,`9f79e66`)。** 計畫 18 上線後使用者第一次開正式站,截圖全是計畫 18 之前的畫面(放大燈箱的「✕ 關閉」、「此點另有 N 項」膠囊、雙名稱 header)。原因:`vite-plugin-pwa` 預設注入的 `registerSW.js` 只做 `navigator.serviceWorker.register()`,`autoUpdate` 讓新 SW 接管,**但正在看的那一頁不會重新載入**——舊 SW 從預快取吐出舊 shell,要再 F5 一次才是新版。改成 `main.ts` 呼叫 `virtual:pwa-register` 的 `registerSW({ immediate: true })`:autoUpdate 模式下它在 `activated` 且 `isUpdate` 為真時 `window.location.reload()`,首次安裝不會 reload(讀過 `node_modules/vite-plugin-pwa/dist/client/build/register.js` 確認)。`vite.config.ts` 設 `injectRegister: false`,`tsconfig` 加 `vite-plugin-pwa/client` 型別。建置後 `dist/registerSW.js` 不再產出、`index.html` 不再引用它、reload 邏輯在主 chunk。**2026-09-07 上線後由使用者實測確認**:打開正式站直接就是新版,不需要手動 F5(新 SW 接管時自動 reload)。部署為 Production / master / `13a51ba`,`deploy:verify` 16 項全過,正式站的 `index.html` 零處引用 `registerSW.js`、主 chunk 含 `isUpdate` 的 reload 邏輯。

**19 已完成並上線(2026-09-07,`a703bef`)。** `deploy:verify` 16 項全過,正式站的指標與本機完全一致(逐項見 `docs/ACCEPTANCE.md`)。使用者對計畫 18 新版的四點不滿(第 4 節 R2-P2-10)。五個 task:

| Task | commit | 內容 |
|---|---|---|
| 計畫 | `13a51ba` | 5 個 task 的施工計畫 + R2-P2-10 |
| 1 | `c601f16` | 工具列三個 48px 控制項回 30px,下拉去白盒改自畫 chevron |
| 2 | `ede5685` | head 放地點、清單去重複 / 去邊框 / 去換行 |
| 3 | `e1c4ae5` | foot 的資料狀態摘要一行化 |
| 4 | `213df98` | 民航局紅區平常態 fill 0.12 → 0.04 |
| 5 | (本次) | 量測、規格四處更正、文件、部署 |

| 指標(1440,中科 4 項命中) | 改前 | 目標 | 改後 |
|---|---|---|---|
| 工具列最高的控制項 | 48(bar 40) | ≤32 | **31** ✅ |
| 場域下拉 placeholder 截字 | 是 | 否 | **否** ✅ |
| head 高 | 81 | ≤60 | **77** ❌ |
| head 標題 == 第一項名稱 | 是 | 否 | **否** ✅ |
| 第一項(展開)高 | 297 | ≤190 | **210** ❌ |
| 收合項最高 | 98 | ≤72 | **82** ❌ |
| 連結列行數 | 2 | 1 | **1** ✅ |
| 徽章折行 | 有 | 無 | **無** ✅ |
| body 內邊框 / 圓角 | 8 / 5 | 0 / ≤4 | **0 / 4** ✅ |
| foot 高 | 110 | ≤92 | **93** ❌ |
| 舞台整體邊框 / 圓角 | 12 / 13 | ≤8 / ≤9 | **8 / 13** ◐ |
| 紅區平常態 fill | 0.12 | 0.04 | **0.04** ✅ |

**五項未達標,理由記在這裡(規格說不得刪指標)。** head 77 / 第一項 210 / 收合 82 三項的差距,主要來自**官方名稱本身就折兩行**(「臺中清泉崗機場200呎以上禁止施放範圍」19 字、「中509-1 中科超高壓變電所」在 96px 徽章欄之後放不下)——那是資料,不是版面;要達標只能砍內容或縮字級,兩者都讓資訊更難讀。foot 93 差 1px,那個 92 是規劃時隨手訂的。舞台圓角 13 沒降,因為計畫 19 只動側欄內部,舞台層級的圓角(工具列、浮窗、側欄容器、MapLibre 控制項)是計畫 18 就收斂過的三檔 token,本輪沒有再收的理由。

**這一輪最該記住的三件事:**

**一、內文尺度漏進介面元件,這是第五次。** `base.css` 的 `input, select { min-height: 48px }` 讓工具列三個控制項變成 48px、而 bar 只有 40px——使用者直接問「為什麼特別出來」。前四次(`p` / `.muted` / `.notice`、`.reason-list li`、`label span`、`input` 本身)全部記在規則 18。**新做密集 UI 時不要假設它會繼承容器的尺度。**

**二、「照計畫施工」不等於「照計畫的數字施工」,計畫的數字要驗。** 計畫寫下拉 176px,實測差 2.1px 測試就紅(內距算成 26,實際 28);計畫要「prohibited 通用文不印關鍵事實」,我在 E2E 裡順手假設中509 適用,查資料才知道它是 506 處裡的 2 個例外之一(第一句後面是**全形逗號**不是句號)。**每一個從計畫抄來的數字與假設,都要在施工現場對真實資料驗一次。**

**三、css-snapshot 有一個結構性盲點:它在「沒有選取」的狀態下抓。** `.hit__name` / `.ghost-action` / `.badge` 都在取樣清單裡,但抓快照時側欄是空的、那些元素根本不存在,所以 Task 2 改徽章與按鈕樣式時**快照完全沒覆蓋**(diff 只報了圖例 h3 的寬度變化)。這不是這輪造成的,但值得記:**快照證明的是「沒選取時的頁面沒變」,不是「所有狀態都沒變」**;動選取後才出現的元素,要自己量。

### 計畫 20 — 首頁瘦身,四個區塊獨立成頁(2026-09-08,`docs/superpowers/plans/2026-09-08-20-split-pages.md`)

**起因**:使用者實際使用後說「整個網頁有點太長了要滑很久」,要求法規 / Checklist / 測驗 /
資料表一開始不要出現,點表頭去各自的頁面。改前實測首頁 1440 寬 7,886px(8.8 個畫面)、
375 寬 13,707px(16.9 個畫面),那四塊占 55% / 57%。

**做法**:真正的多頁(MPA),不是 hash 路由。四份 HTML 放 `app/` 根目錄,Vite
`build.rollupOptions.input` 一起建置,各有 entry(`src/pages/*.ts`),共用 `src/shell.ts`
(CSS 與其順序、`registerSW`、主題、頁尾、導覽 `aria-current`)。

依據是對正式站探測到的 Cloudflare Pages 行為:根目錄的 `foo.html` 以 **200** 供在 `/foo`,
而 `/foo.html` 與 `/foo/` 都 308 正規化回**沒有尾斜線**的 `/foo`——所以現有的 `base: "./"`
不必改。不用 hash 路由是因為 R2-P0-1 刻意不開 Pages 的 SPA 模式(要真 404),而且區塊
留在 DOM 只是隱藏的話首頁根本沒變輕。資料表的網址用 `/tables` 不用 `/data`,避免和資料
目錄 `/data/` 只差一個斜線。

**結果**:首頁 1440 **7,886 → 3,598px**(8.8 → 4.0 個畫面)、375 **13,707 → 6,028px**
(16.9 → 7.4 個畫面);DOM 節點 2,550 → 1,994(−22%);行動版 TBT 7,347 → 5,397 ms(−27%)。
E2E 54 → 68、單元 488 → 513、`deploy:verify` 16 → 37 項。**2026-09-08 上線
(commit `9149c24`),`deploy:verify` 37 項全過,正式站實測與本地量得完全一致**
(3,598 / 6,028px、連結列 62 / 143px、DOM 1,994 節點、四頁零錯誤);上線才驗得到的四件事
也都對:`/rules` 帶 `no-cache`、`/rules.html` 與 `/rules/` 都 308 正規化回 `/rules`、
打錯的路徑仍是**真 404**(四頁拆分沒有破壞 R2-P0-1 的成果)。詳細量測見
`docs/ACCEPTANCE.md` 的「首頁瘦身:四頁拆分」節。

**四件值得記的事:**

**一、PWA 的 navigateFallback 照規則應該打壞子頁,實際上沒有,而且刻意不動它。**
`sw.js` 的 `NavigationRoute` denylist 只排除 `/data/` 與帶副檔名的路徑,`/rules` 兩者皆非。
但 `precacheAndRoute` 的 `PrecacheRoute` 排在它之前,`cleanURLs` 預設 true 會拿 `/rules`
去試 `rules.html` 並命中預快取。離線實測四頁全部 200 且各自正確。**把它們加進 denylist
反而會讓離線斷線。** 這是 workbox 的內部行為不是我們的保證,`e2e/pwaOffline.spec.ts` 補了
斷言守住——它只在離線時才顯現,連著網路時 Cloudflare 會給對的頁面,線上完全看不出來。

**二、行動版 Lighthouse 沒有變好,而且不能拿 R2-P1-1 的 48 分來比。** 同機同時比對:
正式站(舊)36、本地新版 35,等於打平;48 是別的機器狀態下的數字。Lighthouse 報的 LCP
5,590 → 8,609 **不是回歸**——未節流下量兩邊 LCP 元素與大小完全相同(`P.muted` size 12,716),
新版還略快(928 vs 956 ms),那是模擬節流在 TBT 5–7 秒量級的雜訊。像對像的比較要等
上線後對正式站重跑。

**三、覆蓋率掉下來時,先分清楚是「沒測」還是「不該算」。** 拆頁後覆蓋率 96.06% → 86.92%,
全來自 `shell.ts` 與 `src/pages/*` 都是 0%。處置不同:`src/pages/*` 和 `main.ts` 是同一種
東西(bootstrap + 接線),排除;`shell.ts` 有真正可測的純函式與 DOM 行為,而且是五個 entry
都會跑的第一段程式,**補測試而不是排除**(`tests/shell.test.ts` 9 條,實得 89.18%)。
最終 95.94%。

**四、`virtual:pwa-register` 在 vitest 裡解析不到。** 任何 import `src/shell.ts` 的單元測試
都會撞到 `TypeError: The argument 'filename' must be a file URL object...`。解法是
`vite.config.ts` 的 `test.alias` 指到 `tests/stubs/pwa-register.ts`;no-op 是正確的替身,
因為 jsdom 沒有 `navigator.serviceWorker`,真正的 `registerSW` 本來就什麼都不做。

**兩筆間歇性失敗,都是規則 17 的實例,不是這輪造成的:**

1. Task 5 跑整套時 `e2e/mapToolbar.spec.ts:34`(圖層浮窗 reload 後仍開著)失敗一次,單獨
   重跑 4 passed、整套重跑 68 passed。當時沒留下斷言細節——重跑時 Playwright 清掉了
   `test-results/`。
2. Task 6 剛改完 `base.css` 就跑 `npm run verify`,紅在 `a11y.spec.ts:70`,徵狀與規則 17
   記載的第三次一字不差(`waitForSelector` 逾時但 call log 寫 `locator resolved to
   5 elements`,webServer 同時吐底圖 mock 沒接上的 AJAXError)。**這次先備份
   `test-results/` 再重跑**,證據留下來了,已補進規則 17 作為第四次實例。

**教訓:遇到 E2E 紅燈,第一件事是把 `test-results/` 複製出來**——Playwright 下一次執行會
清掉它,而「無法重現」加上「沒有證據」等於什麼都學不到。

---

### 計畫 21 — 查詢完整性與風險結果語意(2026-09-09 上線,commit `75601a8`,`docs/superpowers/plans/2026-09-09-21-usability-p0.md`)

**起因**:2026-09-08 外部評估(GPT-6 / Codex 以 computer use 實測,`docs/usability-review-2026-09-08/網站使用心得與改善施工計畫.md`)。2026-09-09 逐條核對(同資料夾「審閱與補充-2026-09-09.md」),三個 P0 在本機全部重現:中科點民航局圖層 ON 4 項 / OFF 3 項;重量高度空白提交 0 分低風險;中157 禁止飛航帶入後取消一個 checkbox 變 0 分低風險。

**審閱補上評估沒說到的**:四個圖層開關全部走同一條 `queryRenderedFeatures`,關掉「市府公告」517 處全消失,不只民航局;共用點位查詢 `core/geo.ts` 早已存在(GPS 在用),點擊改走它即可,不要重造;`calculateRisk` / `inferRiskFlagsFromText` / `content.ts` 是 legacy 保真,新行為只能放旁邊;評估建議的兩句文案含「合法」「可以飛」,會被規則 2 的守門測試擋下;`content.ts` 一筆來源標籤錯(a=2425 實際是「註冊與操作證篇」,2026-09-09 抓 `<title>` 驗證)。

**範圍**:只做 U01 / U03 / U02 + 兩個小修(來源標籤、授權文字重複)。U04–U12 依審閱 §4 分成計畫 22、23 與負責人決策,不順手做。

**結果**(逐項數字見 `docs/ACCEPTANCE.md` 的「查詢完整性與風險結果語意」節):

| | 改前 | 改後 |
|---|---|---|
| 中科點,關「民航局空域」 | 3 項 | **4 項**(ID 集合與全開相同) |
| 中科點,關「市府公告」 | **1 項** | **4 項** |
| 中科點,三者全關 | **0 項,點下去面板根本不更新** | **4 項** |
| 載入後的「使用者目前風險分數」 | **0** | **尚未評估** |
| 重量與高度兩欄空白提交 | **0 分 / 低風險** | 無分數、兩欄 `aria-invalid`、焦點在第一個錯誤欄位 |
| 中157 帶入 → 取消人群 → 送出 | 0 分 / 低風險,**看不到禁止飛航** | 0 分 / 低風險,但**禁止飛航排在分數環之前** |
| 地圖授權文字(375) | 80px / 130 字 / OpenFreeMap ×2 | **60px / 82 字 / ×1** |

單元 513 → 557、E2E 71 → 85、覆蓋率 95.94% → 96.33%。**2026-09-09 上線,`deploy:verify` 37 項全過**;三個 P0 另對正式站直接驗過(正式站沒有 `window.__taichungMap`,改用場域下拉 fitBounds 後點畫布正中央測「同一個像素、五種開關組合」的不變量,五組命中的 ID 完全相同)。

**四件值得記的事:**

**一、修完一處要問「同一件事還有沒有第二條路」。** Task 3 把重量/高度驗證加在表單 submit,
Task 4 才發現「帶入風險檢查器」走的是 `onChanged`、直接呼叫 `calculateRisk`——把重量清空
之後再從地圖帶入場域,照樣算出 0 分。同一個計畫裡還有第二個實例:評估以為 U01 只是
「民航局空域」那一層,實測是四個開關全走同一條 `queryRenderedFeatures`。已補成規則 20。

**二、a11y 掃描只看得到「掃的時候存在的東西」。** 欄位錯誤訊息預設 `hidden`、官方限制區塊
要帶入才出現——原本的三條掃描完全碰不到這兩塊新樣式。各補一條「先觸發再掃深淺兩色」。

**三、E2E 紅燈時第一件事是備份 `test-results/`。** 這一輪整套跑出 5 failed、耗時 5.7 分鐘
(平常 3.4–4.4)。備份後讀 error-context:五條全是基礎設施逾時,**沒有一條走到斷言**,
而新加的 4 條反而全過;當時機器上有 23 個 `claude` 行程與一個別的專案的 Vite dev server
(累積 10,933 CPU 秒)。規則 17 的第五次實例,也是第一次證據齊全。

**四、量測值要往上取整再加餘裕,不是四捨五入。** 同一種錯的第三次(計畫 19 下拉 176 vs
178.1、計畫 20 搜尋框 214 vs 214.44)。這一輪沒有再犯,但值得留著。

---

### 計畫 22 — 任務上下文與舊結果失效(2026-09-11 上線,commit `3d4b1d8`,`docs/superpowers/plans/2026-09-10-22-task-context.md`)

**起因**:2026-09-10 第二輪外部評估(`docs/usability-review-2026-09-10/01_…首次使用心得.md`、`02_…改善施工規劃.md`),
11 個工作項目(A01–A11)、32 個驗收案例(T01–T32)。評估者沒有看原始碼,網站在他評估期間也更新過,
所以先做 02 文件要求的「批次 0」:對著 `cbe2278` 重現每一條、列檔案對照、盤點資料口徑、從幾何算出固定測試點,
寫在 `docs/usability-review-2026-09-10/批次0-基線重現與盤點-2026-09-10.md`。

**批次 0 最重要的發現**:評估說「大甲淨水廠自動勾人群,並引用鎮瀾宮示例」——那是兩件不相干的事。
自動勾選的根因是 `map/wiring/applyToChecker.ts` 把**公告原文**餵給 legacy 的 `/人群|活動|…/`,而 514 個場域的公告原文
幾乎都是「本區禁止遙控無人機飛航活動」:**514 個場域 100% 會勾「靠近人群」**,505 個只因為「飛航活動」四個字。
鎮瀾宮是 `calculateRisk` 的 `matchedZones`(同行政區 demo 場域),另一個區塊。另外:517 vs 514 是「公告項次」與
「圖徵」兩種單位(514 個圖徵的 seqs 加總剛好 517),不是漏資料。

**範圍**:批次 1——評估者自己列的「如果只能安排一輪」四件事(保住官方限制區並區分點座標 vs 已選場域、移除自動勾選、
舊結果失效、跨頁保存)加 121 公尺教學文案。A02、A04、A05、A06 法規實質內容、A07、A09–A11 排進後續計畫。

**結果**(dev server 1440×900,與批次 0 同一套量法;逐項見 `docs/ACCEPTANCE.md` 的「任務上下文與舊結果失效」節):

| | 改前(`cbe2278`) | 改後 |
|---|---|---|
| 帶入場域後被自動勾起的環境條件 | 至少 1(514/514 勾人群) | **0**,改列「建議確認」(推測只餵名稱與行政區:人群建議 514 → 3) |
| 中303 帶入後的「大甲鎮瀾宮」 | 與官方限制並排 | 收進「同區教學案例(不描述目前選定的場域)」,預設收合 |
| 中303 範圍內點地圖再帶入 | 只帶 1 項,文案說「已選場域」 | **「此查詢點命中 2 項公告」**(含民航局 200 呎黃區)+ 座標 |
| 帶入後改重量不送出 | 無提示 | 「條件已變更,請重新計算」;KPI「待重新計算」 |
| 帶入後改行政區 | 官方限制消失 | **保留**並標「地點已變更,請重新選點查詢」;改回原區提示消失 |
| 大甲 249g 121m → `/rules` → 回來 | 中區 / 40m / 無結果 / 無官方區塊 | **大甲區 / 121m / 30 中風險 / 官方區塊 /「已恢復本次任務」** |
| `/rules` 與測驗說 121 m 是「高風險」 | 是(計分是 30 分「中」) | 改成與計分一致 |

02 文件本批 9 條回歸案例:T01、T02、T10、T21、T22、T23、T24、T28 通過,T03 部分通過(結果區有「時段狀態待確認」,
地圖側欄沒有)。單元 557 → 642、E2E 85 → 110、覆蓋率 96.33% → 96.58%。**2026-09-11 上線,`deploy:verify` 37 項全過**;
T21 / T22 / T23(加上 T10、T24)另對正式站直接驗過,全部與本機一致。第一次部署在 Vitest 關卡因同機負載中止、沒有上傳,
等別的專案跑完再部署即通過(規則 17 第八次,第一次發生在部署本身)。

**與計畫的偏離**(理由在計畫檔各 task 的完成紀錄):過期狀態改用「比較」而不是事件開關(改回原值就不再標);
草稿存「算出上一次結果的那份表單值」而不是 `computed` 旗標(否則「改了沒送出就離開」回來會悄悄重算成新分數);
121 m 文案精簡到一半(計畫版把 `/rules` 那張卡撐到 602px)。

**四件值得記的事:**

**一、看得見的改動要截圖量過。** 四個畫面問題——表單「產生風險檢查結果」按鈕被撐到 284px(計畫 21 起就在正式站)、
8 個特殊場域名稱重複顯示(計畫 18 起)、「建議確認」把一格擠成 5 行、計畫擬的文案把法規卡撐到 602px——
**沒有一個是測試抓到的**。已補成規則 21。

**二、狀態失效用比較,不用開關。** 見上。事件開關會留下消不掉的警告,也讓跨頁還原得多存一堆旗標。

**三、同機別的專案會讓 E2E 紅。** 三次紅燈都是 30 秒逾時、沒有斷言失敗:另一個專案的 Playwright、一個持續吃
兩顆核心的 Codex Vite。規則 17 的第六、七次實例,補了「開跑前先查」的做法。

**四、計畫裡寫好的文案也要量過才用。** 見上。

---

### 計畫 23 — 首頁手機版(2026-09-12 施工完成、待上線,`docs/superpowers/plans/2026-09-11-23-mobile-home.md`;規格 `docs/superpowers/specs/2026-09-11-mobile-design.md`)

**起因**:使用者要「針對手機版使用者設計一套看得舒服的 UI/UX」。先盤點:三個 Explore 讀完斷點、抽屜、工具列、兩輪外部評估的手機項目與量測工具;
再對正式站以 iPhone 13 模擬走一遍主要流程截圖。現況與已知缺口整理在規格 §1(A04 窄版地圖、A11 鍵盤與深色、T18 尺寸與 200% 字體、U08
手機資訊密度——全部尚未開工;行動版效能與深色底圖是已決定不追的)。

**使用者決定的四件事**:兩種使用者都顧(ROADMAP §0 的定位句要改)、單列頁首 + 選單鈕(不做底部 tab bar)、拆成計畫 23 首頁與 24 子頁、有 iPhone 可實機測。

**設計上兩個 Plan agent 意見相反、最後採用的**:授權署名**不能**載入就收合(OSMF 指引要求不用互動就看得到,允許 5 秒後或互動後收合),
改成 5 秒 / 首次互動後收合並縮成一行;抽屜用**兩顆二態鈕**不用單鈕三態循環(循環沒有反向操作);peek 維持 132 露出第一項(比較多個點時那行就是內容);
觸控尺寸跟 `max-width: 820px` 走不用 `pointer: coarse`(會命中 iPad 桌機版面、漏掉觸控筆電);`100dvh` 改 `100svh`(iOS 往下捲時工具列收合不再讓舞台長高);
`viewport-fit=cover` 延後(要四邊一起做,否則 standalone 的頁首埋進狀態列);頁首 56 不是 57(border-box 已含底線)。

**範圍**:七個 task——基線與手機 E2E project → 頁首單列 + 選單 → 工具列 44px 與「⋯」Escape → 授權與深色控制項 → 抽屜三態與自動半開 →
KPI 小卡與表單 → 驗收文件。桌機 computed style 零差異(css-snapshot 1440/1024),刻意動到桌機的只有圖層面板說明行、MapLibre 按鈕中文名、署名連結底線。

**結果**(375×812,本機 dev `8835b9f` 對正式站 `306fb33`,`scripts/mobile-measure.mjs`;逐項與 02 文件逐條見 `docs/ACCEPTANCE.md` 的「首頁手機版」節):

| | 改前 | 改後 |
|---|---|---|
| 頁首 | 97px,第 6 條導覽在畫面外 | **56px**,「選單」鈕展開 6 條,Escape 關閉且焦點回按鈕 |
| 首屏地圖可見高 | 583 | **624**(375×667 438 → 479) |
| 十個主要控制項 | 30–32px | **全部 ≥44**;「帶入風險檢查器」91×20 文字連結 → 341×44 按鈕 |
| 授權署名 | 3 行 64px 浮在地圖中段,拖曳前不縮 | **一行 24px,load 後 5 秒或互動後收成 ⓘ**;行政區界的授權字樣搬到頁尾;MapLibre 按鈕中文名 |
| 查到結果後的抽屜 | 停在 132,要自己點 | **自動半開 365**,上半地圖 323px 可操作;兩顆具名鈕;收合過就不再自動 |
| 「⋯」Escape / 812×375「重設視角」 | 不關 / 被裁掉 | **關且焦點回 summary / 捲得到且點得到** |
| KPI / 風險表單 / 全頁 | 1,022 / 980 / 6,080 | **357 / 698 / 5,166**;送出後捲到結果、焦點在結果 |
| 深色主題的地圖控制項 | 白底;placeholder 對比約 4.2 | 深色表面;placeholder 6.49、ⓘ 圖示 19.2 |

02 文件:A04 18 條要求中 11 條通過、5 條部分(引導句放在抽屜標題、整頁捲動界線、橫向閱讀模式、焦點不被頁首遮住、桌機的等級篩選標籤)、2 條不在本計畫(座標表單、篩選後隱藏標記);U08 的手機導覽改名也不在本計畫;T18、T29 通過,T19 部分(沒有一條從頭到尾只用鍵盤的手機旅程);實體 iOS 與 VoiceOver 等使用者跑規格 §5 清單。

**與計畫的偏離**(理由在計畫檔各 task 的完成紀錄):half 的高度式 `min()` 改 `clamp()`(橫向會把抽屜壓成 3px);full 蓋滿舞台而不是 90svh(會露出工具列 9px);署名 5 秒從 `load` 起算(從建圖起算會永遠不收);底圖通知另開 `#mapSheetNotice`(寫進清單會被下一次查詢換掉);`.risk-result` 的 `scroll-margin-top` 沒加(`html` 的 `scroll-padding-top` 已經處理,再加會疊兩次);KPI 與表單照計畫做完各超標十幾 px,收間距才達標。

**五件值得記的事:**

**一、「在視窗內」不等於「點得到」。** 812×375 兩次:「⋯」選單的最後一項捲進視窗了,點下去卻打在同 z-index 的抽屜上;ⓘ 被 MapLibre 推到工具列後面。boundingBox 都說沒問題,抓到的是 Playwright `tap()` 的命中檢查與 `elementFromPoint`。補成規則 22。

**二、計畫裡的 CSS 公式也要量過才用。** `min()` 壓成 3px、90svh 露 9px、「約 300px 一行放得下」其實兩行、`scroll-margin-top` 疊兩次——四個都是畫面上看到或量到的。補進規則 21。

**三、「列出」別的測試程序不等於「等」它結束。** 規則 17 第 9–11 次:同機另一個專案(`台中交通事故熱點雷達`)整晚一輪接一輪跑 Playwright。Task 6 的驗證腳本印出了它卻照樣開跑,一條測試紅了,又因同一支腳本接著跑下一輪,`test-results/` 被清掉。

**四、量測工具「取第一個符合的元素」會被新元素騙。** css-snapshot 在桌機報 `.notice` 變了,其實是改量到新加的、藏著的通知槽。另外量一次才確定桌機沒變。另兩件小的:Playwright project 層級的 `testIgnore` 會**取代**頂層的(不是合併),手機 project 要自己再排除一次;iOS 的舞台高度用 `svh` 不用 `dvh`(往下捲時工具列收合,`dvh` 會讓舞台長高 60px)。

**五、驗收時的 Lighthouse 抓到測試抓不到的退步。** CLS 0.006 → 0.051:窄版署名晚到,MapLibre 右下角那個透明容器長大、左上角移動。改前改後同機交錯各三次都是 0.051,不能推給雜訊;固定容器的左緣與高度後修掉,並補 E2E 守住。

### 計畫 25 — 手機體驗 review 修補(2026-09-12 上線,commit `6f090a0`,`docs/superpowers/plans/2026-09-12-25-mobile-review-fixes.md`;依據 `docs/mobile-usability-review-2026-09-12/`)

**起因**:計畫 23 上線同一天,使用者拿到一份外部以 computer use 實測正式站的手機體驗 review(01 使用心得、02 施工規劃 W00–W06),
判「頁首一列 + 選單」與「點圖自動半開」兩項**未通過**,並附 M01–M20 操作紀錄與 F01–F05 問題清單。

**先核對版本,結論是 review 測到的是計畫 23 上線前的版本**(03 文件):review 的 M04 按的按鈕叫「展開查詢結果」——那是 `#mapSheetToggle` 的
`aria-label`,只存在於 `1cccd4c^`(計畫 23 Task 1 之前);M20 量到圖層鈕 58×36,現在同一個元素是 58×44(Task 3 的 ≤820 覆寫)。
正式站的資產 hash 與本機 HEAD 的 build 相同、`deploy:verify` 37 項全過,三個尺寸(375×667 / 390×844 / 430×932)重量:
頁首 56 單列、選單六入口各 44 高且完整可見、點圖 peek 132 → half 295/380/419(44–45%)、九個主要控制項全部 ≥44、無水平溢出。
**02 文件 W00 自己就要求「若本機已修好而正式站仍舊,優先定位部署、快取或資產版本差異,避免重寫正確程式」,所以 F01/F02/M06/M20 判「環境限定(舊版)」,沒有重寫。**

**但同一份 review 的另外兩條是真的**,而且是我們自己 42 條手機 E2E 都沒覆蓋到的:M07「更多工具開著時點地圖外側 → 工具沒關,而且直接換掉查詢點」、
M17「搜尋只定位,新手會把定位成功理解成已得到結果」。W00 逐條重現時又發現第三件 01 文件沒測到的:**點臺中市界外完全沒有回饋**
(`wireMapClick` 的一行 `return`,抽屜維持 peek、文字維持「點地圖任一處查詢」),以及第四件——**署名收合的互動入口會被樣式載入前的點擊用掉**
(`collapse()` 沒東西可收也照樣 `map.off`;正式站實測:無早點擊 → 點地圖立刻收合;先早點擊一次 → 要等到 +8.0 秒的計時器)。

**範圍**:四個 task——面板互斥與點外側關閉(W03)→ 市界外回饋與搜尋提示(W02 零命中缺口 / W05)→ 署名 race → 回歸與文件。
**不碰** W01、W02 主線、W04 的 44px(計畫 23 已完成),安全區與子頁仍屬計畫 24。

**結果**(逐項與 T01–T18 見 `docs/ACCEPTANCE.md` 的「手機體驗 review 修補」節與 04 文件):

| | 改前 | 改後 |
|---|---|---|
| 同時開啟的浮動面板 | 2(⋯ 與圖層能疊成兩層) | **1**(頁首選單 / ⋯ / 圖層 三向互斥) |
| 面板開著點地圖 | 面板不關,那一下換掉查詢點 | **只關面板、查詢點不變;第二次點才查詢** |
| 點臺中市界外 | peek,零訊息 | **half +「不在臺中市範圍」+ 收錄範圍說明 + 下一步**(無准駁用語) |
| 搜尋定位後 | 抽屜沒有任何提示 | **抽屜 head「已移到 X / 請點選地圖上的預計起降位置查看限制」**(peek 就看得到,不 reveal 免得蓋住地圖) |
| 署名早點擊後的互動收合 | 失效,只剩計時器 | **仍有效**;5 秒計時起點由 `load` 改成「署名真的出現」 |
| 手機 E2E 尺寸 | 390×844 | **375×667 / 390×844 / 430×932**(同一個 project 內用 `setViewportSize`,不複製整套) |

**四件值得記的事**:(1) MapLibre 的拖曳、觸控、查詢是三個不同的 DOM 事件(`mousedown` / `touchstart` / `click`),要在捕獲階段三個都擋,
而且只 `stopPropagation` 不 `preventDefault`;地圖自己的控制項(`.maplibregl-ctrl`)要例外,否則面板開著時縮放鈕要按兩次。
(2) 「沒有結果」也是一種結果——用一行 `return` 處理零命中,在使用者眼裡與「網站壞了」一模一樣(新規則 24)。
(3) 清理函式不該在「沒事可做」時自我拆除:署名那個 race 的根因只有 `collapse()` 無條件 `map.off` 一行,早一次點擊把後面所有機會都用掉。
(4) 外部 review 的價值不在判定而在操作紀錄——判定錯了(測到舊版),但 M07 與 M17 是真的(新規則 23)。

### 計畫 24 — 四個子頁與全站的手機版(2026-09-13 上線,commit `3ec64a5`,`docs/superpowers/plans/2026-09-12-24-subpages-mobile.md`)

**起因**:計畫 23 只做首頁,計畫 25 只補 review 找到的互動缺口;四個子頁(`/tables`、`/checklist`、`/quiz`、`/rules`)
與全站共用的安全區一直是規格 §6 的「計畫 24 大綱」。開工前先對正式站量四頁的基線,再依實測寫五個 task——
**量完才發現四頁都沒有水平溢出**(計畫 23 的 reflow 契約成立),問題全在密度與命中範圍,`/rules` 甚至一個
< 44 的控制項都沒有。

**結果**(逐項與量測見 `docs/ACCEPTANCE.md` 的「四個子頁與全站的手機版」節):

| | 改前 | 改後 |
|---|---|---|
| `/tables` 頁籤 | 3 顆 × 40、換成兩列 108px | **1 列可橫捲、每顆 44** |
| `/tables` 資料 | 5 欄實寬 900px 橫捲 | **卡片**(標題 + 風險徽章同行、摘要、「其他 N 欄」展開);排序移到工具列的下拉 + 方向鈕 |
| `/checklist` 頁高 | 7,763(375 寬 7,996) | **5,699 / 5,858**;每項 149–178 → 74–113;分組標題 sticky;摘要 200 → 150 |
| `/quiz` 漏答 | 直接評分、未作答算錯 | **不評分**,跳到第一個沒答的題目並聚焦 |
| 全站 | 沒有 `viewport-fit` | **四邊 safe-area**(`--safe-*` token + `--header-h` 含上緣);桌機側欄不再重複行政區名 |

**六件值得記的事**:(1) 同一個 class 不代表同一個渲染路徑——首頁也有 `.table-wrap`,走另一支沒有 `data-label`
的渲染,卡片 CSS 沒限定選擇器就把首頁那張表撐成 12,466px(記成 R2-P3-15)。(2) **有 overflow 的祖先會變成
sticky 的捲動容器**:`.checklist-group` 的 `overflow: hidden` 讓分組標題被往下推 76px 反而蓋住第一項。
(3) **縮小文字會換一條對比門檻**:徽章 0.96rem 粗體算大字(3:1),縮到 0.72rem 變小字(4.5:1),
計畫 22 調到的 3.7:1 立刻掉出去——這個洞一直在,只是子頁的手機 a11y 到這一輪才第一次掃(新規則 25)。
(4) `.site-header` 的真正規則在 stage.css,安全區內距寫在 base.css 會被蓋掉。(5) 安全區要走 token 才測得到:
模擬器裡 `env()` 永遠是 0。(6) 平板 768 直向實測後決定不改——`/tables` 在 768 仍該是卡片(表格 `min-width: 900`)。

### 計畫 26 — 手機版收尾與四項小債(2026-09-13 上線,commit `3eef5f3`,`docs/superpowers/plans/2026-09-13-26-mobile-debts.md`)

**起因**:計畫 23–25 施工時記在 §4 的四項小債,四件彼此獨立,照「使用者感受得到的程度」排序一次清掉。

| 編號 | 改前 | 改後 |
|---|---|---|
| R2-P3-15 | 首頁那張表 42 筆全列、6 欄實寬 900px 橫捲、卡片 4,176px | **前 8 筆卡片 + 連到 `/tables#tab-zones`**,卡片 2,337(375),無橫捲;匯出仍是全部 42 列 |
| R2-P3-12 | 隱藏的欄位錯誤在桌機仍佔 7px | 重量 label 110 → 106 |
| R2-P3-13 | KPI 的中文值退回襯線字 | 行高 44 → 38.4(數字仍等寬) |
| R2-P3-14 | 搜尋連打兩次時舊回應覆蓋新結果 | 過期回應整份丟掉 |

**四件值得記的事**:(1) **空段落也佔邊距**——新加的 `<p id="zoneTableMore">` 桌機是空的,css-snapshot 仍量到
`.table-card` 多 22px;「桌機不寫內容」不等於「桌機沒有變化」。(2) **字型契約要讀 CSS 檔,不要量瀏覽器**:
同一段斷言在開發機成立、在 E2E 的 headless 下 `getComputedStyle().fontFamily` 回空字串。
(3) 規則 25 又用到一次:補後備字型時先確認沒有改到字級,否則會換一條對比門檻。
(4) 首頁的分析區在手機是收合的 `<details>`,量測腳本要先展開——第一版忘了展開,量到的「頁高沒變」是假的。

### 計畫 27 — 手機版 review 第二輪修補(2026-09-14 上線,commit `6ca17a7`,`docs/superpowers/plans/2026-09-13-27-mobile-review-round2.md`)

**起因**:外部 review 第二輪(2026-09-13)對正式站重測,確認計畫 23–26 都到位並明說不重寫,只提三件新的:
N01 手動收合後再點新位置不再半開(計畫 23 規格 S4 的 `suppressAutoOpen`,review 要求對齊原始驗收描述「點圖即半開」)、
N02 「⋯」內篩選鈕 30px 高、Q01 全開時控制列被頁首蓋住(review 自己標「待複測」)。三件都先在 HEAD 重現再動手。

**結果**(逐條見 `docs/ACCEPTANCE.md` 與 `docs/mobile-usability-review-2026-09-12/05_第二輪_A01-A12_驗收結果.md`):

| | 修前 | 修後 |
|---|---|---|
| N01 | 收合後點新位置 peek、只換標題 | **half**(規格 S4 變更:收合只收合目前這份結果) |
| N02 | 33–64 × 30、間距 2 | **44–70 × 44**、間距 8 |
| Q01 | 先捲 30px 再開全開 → head 在頁首底下 | 六種開法全部對齊頁首下方、兩顆鈕命中自己 |

**三件值得記的事**:(1) N02 的根因是特異度——≤820 的 (0,1,1) 規則輸給檔頭的 (0,2,1),media block 放得再後面也沒用
(規則 21 補例)。(2) 「待複測」要用乾淨頁面逐種方式量、而且要包含「使用者先捲過頁面」這種一般操作,
複測後 Q01 不只是自動化的問題(規則 23 補例)。(3) 產品取捨要寫進規格並附理由:N01 推翻了計畫 23 自己的決定,
規格 S4 留下兩邊的理由與日期,日後要恢復偏好時知道要改什麼。

---

## 6. 全域規則(每一份計畫都隱含這一節)

執行任何計畫前先讀完。這些不是風格偏好,每一條背後都有已經發生過的事故。

1. **根目錄 `index.html` / `css/` / `js/` / `README.md`(legacy)不可修改。** 它們是 `tests/*.fixture.json` 保真測試的比對基準。要改「從 legacy 抽出來的資料」一律改在抽取腳本的邊界(先例:`app/scripts/extract-risk-points.mjs` 的 `normalizeAnnouncementReference`)。
2. **絕不輸出「可以飛」「合法」等准駁用語。** 唯一例外是免責聲明句。`tests/mapPanel.test.ts` 的 `FORBIDDEN_VERDICT_WORDS` 與 `e2e/gpsCheck.spec.ts` 會擋。
3. **版次、日期、處數一律來自 `public/data/zones-manifest.json` / `caa-manifest.json`。** 不得在 `content.ts`、`index.html`、任何 `.ts` 裡寫死 517、2026-07-24 這類值。`tests/deliveredCopy.test.ts` 會掃交付資料。
4. **不得為了讓測試過而改預期值或跳過測試。** 測試失敗 = 程式或計畫有錯,先查哪一邊。唯一允許改預期值的情況是「預期值本身被證明是錯的」,而且證據要寫進 commit 與該檔(先例:`expected.json` 的 `inlineCoordPairs` 9015 → 9018)。
5. **民航局圖層取不到時 UI 必須明說「未能比對」**,不能讓「沒命中」看起來像「已確認安全」。同理,**底圖取不到時**(計畫 12)也要明說,不能靜默。
6. **標點慣例**:程式碼撰寫的 UI 字串用半形 `,` `;` `(` `)` `:`;`content.ts` 由 legacy 抽出的資料維持全形 `，`。
7. **每個 task 結尾都要跑該計畫指定的驗證指令並貼出結果**,然後 commit(pre-commit hook 會自動跑型別與 lint,約 20 秒)。Commit 訊息用繁體中文、說明「為什麼」,結尾加 `Co-Authored-By: Claude <noreply@anthropic.com>`(換成你實際的模型名)。
8. **不要重跑 `app/scripts/consolidate-legacy-css.mjs`**(整檔覆寫 `base.css`)。`extract-legacy-content.mjs` 有 ACK_FLAG 護欄。
9. Python 是 **3.9**:不要用 `match`、執行期 `X | Y` 型別(檔頭都有 `from __future__ import annotations`,型別註解可以用 `|`)。
10. Windows 環境:shell 是 Git Bash;Python 腳本輸出中文要 `PYTHONIOENCODING=utf-8`;`python - <<'PY'` 這種 heredoc 要加 `PYTHONUTF8=1` 否則中文 pattern 會 mojibake;路徑含中文與空格,一律加引號;Python 讀不到 Git Bash 的 `/tmp`,暫存檔用 `$SP`(scratchpad)或專案內路徑。
11. **CSS 改動一律先抓 computed-style 快照再改、改完 diff**(`app/scripts/css-snapshot.mjs`,用法見檔頭)。第一輪合併 `.kpi-card` 時位置放錯,是快照抓出 22 處差異才發現——同特異度的規則,**順序就是語意**。
12. **不要把分支改名為 `main`**。`wrangler pages deploy` 以目前 git 分支名判斷部署到正式還是預覽環境,Cloudflare 專案的 production branch 是 `master`;改名後正式網址不會更新。真要改,`deploy` 指令要同時加 `--branch master`。
    **但不要用「印出的網址有沒有 hash 前綴」來判斷這件事**:每一次部署——包含正式部署——完成時 wrangler 都會印出 `<hash>.taichung-drone-guide.pages.dev`,那是該次部署的專屬別名,永遠存在(2026-09-07 實測:正式部署印出 `a9e8b2af.` 前綴,而 `wrangler pages deployment list` 同時顯示 `Environment: Production` / `Branch: master`)。**判準有兩個:`wrangler pages deployment list` 第一列的 Environment 欄,以及沒有前綴的正式網址打開來對不對。**
13. **效能工作必須先量再改、改完再量,把數字貼進 commit**(計畫 10 Task 1 的兩支腳本)。「感覺變快」不算;第一輪 P3-1 就是憑推測寫進 ROADMAP、實測只有 10 ms 的例子。
14. **10 / 11 / 12 / 14 都動 `app/src/main.ts`,只能依序做**。13 與 15 可插隊。
15. **用 Bash heredoc 寫檔案時,成對的反斜線會被吃掉一層。** `\\s` 會變成 `\s`,JS 模板字串再把 `\s` 解讀成純字母 `s`,正規表示式就此永遠不匹配。危險的是它不會報錯:計畫 09 Task 3 的 `indexHead.test.ts` 因此讓「meta 文案不含寫死版次/日期/處數」那條斷言讀到 null、拿空字串去比對而**假性通過**——規則 3 的守門員在睡覺。`perl -0pi`、`sed`、Python 字面值三種寫法都中過。寫含正規表示式的檔案時,用 Python 以 `chr(92)` 組出反斜線,寫完一定要回頭數檔案裡的反斜線數量。
16. **Lighthouse:本機有 Chrome,直接跑就好。** 2026-09-05 實測這台機器裝有 Google Chrome 152(`C:\Program Files\Google\Chrome\Application\chrome.exe`),`npx lighthouse <url>` 會自己找到它,不需要 `CHROME_PATH`、不需要遠端偵錯埠。**注意**:若你是在受限的自動化環境(例如 agent 的沙箱 shell)裡跑,chrome-launcher 可能 spawn 失敗回 `spawn UNKNOWN`——那是沙箱不給起子行程,不是機器沒有 Chrome。該情況下的替代路徑:用 Playwright 開一個帶 `--remote-debugging-port=9222` 的 chromium(實測可行),再用 `npx lighthouse --port=9222` 連上去。
17. **不要在「剛寫完原始檔」的同一個指令裡立刻起跑 E2E 全套。** `playwright.config.ts` 的 webServer 是 `npm run dev -- --port 5190` 且 `reuseExistingServer: true`——**帶 HMR 而且跨次執行共用**。改完 `base.css` 立刻起跑,HMR 更新會打在測試開頁的瞬間。2026-09-06 計畫 17 撞到兩次,徵狀分別是 `mapEnlarge` 對話框語意失敗、以及 `waitForAppReady` 等 `#mapLayerToggles input` 逾時並伴隨 `SyntaxError: Unexpected end of JSON input`(dev server 回了截斷的回應);兩次都在單獨重跑與後續連三次全套中通過。**同理,不要一邊跑 E2E 一邊跑 `css-snapshot.mjs`**——它會另外開 chromium 打同一批 dev server。這很可能也是 R2-P3-5(`mapEnlarge` 焦點循環偶發)一直重現不了的原因。作法:改完檔案先讓 HMR 靜下來(或分成兩個指令),再跑測試。**2026-09-06 換機器後又見第三次**:`a11y.spec.ts:48` 的 `waitForAppReady` 等 `#mapViewFilter [data-map-view]` 逾時,但 call log 同時寫著 `locator resolved to 5 elements`——選擇器明明找到了卻仍然 attached 逾時,那是元素在等待期間被反覆重建的徵狀。當時同一台機器上並行跑著別的指令。單獨重跑 47 passed、隨後完整七道關卡也全過,兩次都沒重現。**2026-09-08 計畫 20 Task 6 見第四次,而且這次原因明確**:剛改完 `base.css` 與兩支 spec 的註解就直接跑 `npm run verify`,E2E 那一關紅在 `a11y.spec.ts:70`,徵狀與第三次一模一樣——`waitForSelector` 等 `#mapViewFilter [data-map-view]` 逾時,call log 卻寫著 `locator resolved to 5 elements`;webServer 同時吐 `AJAXError: Failed to fetch (0): https://tiles.openfreemap.org/styles/liberty`(route mock 在 HMR 重載的瞬間沒接上)。**讓檔案靜置後單獨重跑 68 passed,接著完整七道關卡也全過。** 這次有把 `test-results/` 先複製出來再重跑,所以證據留下來了——**下次遇到紅燈,第一件事是備份 `test-results/`,Playwright 下一次執行會把它清掉。**

**所以判斷準則是:E2E 要單獨跑,不要一邊跑一邊做別的事**——否則你會拿到一個無法重現的紅燈,然後浪費時間找不存在的 bug。

**2026-09-10 計畫 22 見第六、七次,這次不是自己造成的。** 三次紅燈都是 30 秒逾時、trace 裡逾時之後的步驟與斷言
全部照常完成:同一台機器上**另一個專案**的 Playwright(`台中交通事故熱點雷達`)與 vitest coverage 正在跑,
另有一個 Codex runtime 起的 Vite 從下午起持續吃約兩顆核心(累計九千多 CPU 秒)。建頁就花 8.7 秒、填一格花 3.8 秒。
**開跑 E2E 前先查有沒有別的測試程序**,有就等它結束(計畫 22 用背景迴圈等對方 PID 消失才開跑,之後兩次全套都綠):

```powershell
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'playwright|vitest' } |
  Select-Object ProcessId, CreationDate, CommandLine
```

別的專案的程序不是你的,**不要自己砍**——告訴使用者,由他決定。另外 `waitForURL` 預設等整頁 `load`
(首頁要等地圖資料全部下載完),而且走 bfcache 返回時不會再有 `load`;只需要確認網址時用 `expect(page).toHaveURL`。

**第八次發生在部署本身**(2026-09-10 晚,計畫 22 上線前):`npm run deploy` 會強制跑完整關卡,它在 Vitest 那一關報
`[vitest-pool]: Failed to start forks worker … Timeout waiting for worker to respond`,沒有上傳就中止。當時同機另一個專案
正在跑完整 verify,整機負載 82–100%。沒有中斷別的專案,等到連續 3 分鐘沒有測試程序(負載 18%)再部署,一次通過。
**所以部署前也要先查同一件事**——部署失敗雖然不會壞掉正式站,但要重來 15 分鐘。

**第九到十一次在計畫 23**(2026-09-11 晚到 09-12 凌晨):同一個專案整晚一輪接一輪跑 Playwright,另一個專案的 vitest 也跑了兩輪。第九、十次都等對方結束才開跑。**第十一次是自己的疏失**:驗證腳本在 E2E 前**只印出**別的測試程序、沒有**等**它結束,手機 E2E 跟對方撞在一起,Task 5 的「定位中」那條紅了;同一支腳本接著跑 chromium 子集,`test-results/` 被第二輪清掉,錯誤細節沒留下來。兩件事補進做法:**(a)查到有就等,等到連續 60 秒沒有別的測試程序才開跑**(對方常在結束後十幾秒又開下一輪);**(b)一個指令裡要跑兩輪以上 Playwright 時,每輪給不同的 `--output`**,紅了才不會被下一輪清掉。那條測試本身也有時序漏洞(用 `setTimeout 700ms` 製造中間狀態,機器忙就看不到),改成由測試手動放行;Lighthouse 同樣怕負載,計畫 23 的改前 / 改後比對每一次開跑前都等機器閒下來。

**第十二次是 Task 7 的 `npm run verify`**(2026-09-12 02:21):照 (a) 等到連續 60 秒沒有別的測試程序才開跑,**73 秒後**對方又開了一輪 chromium E2E,整段 E2E 關卡都跟它重疊——前六道全過,E2E 155 過 1 紅(`mapMultiHit` 關三個圖層那條,30 秒逾時,截圖裡的畫面已經是正確結果)。「開跑前確認空了」擋不住「開跑後對方才開始」;對方一整晚大約每 20 分鐘開一輪。紅了就照規矩:備份 `test-results/`、等對方結束、單獨重跑。要讓關卡本身不怕這件事,得在 `verify-all.mjs` 裡偵測同機的 Playwright 並暫停或延長逾時——還沒做,記在這裡。

**第十三次是計畫 25 的驗收**(2026-09-12 下午):同機**連續 60 分鐘**都有別的專案在跑測試——`台中交通事故熱點雷達` 的 Playwright
一輪接一輪、`Ancient Empires` 的 worktree 也在跑、還有一個 `vitest run --coverage`。等待腳本(每 15 秒查一次,要連續 45 秒乾淨)
整整 60 分鐘都沒等到空檔就放棄。**這次的處置是第三種做法:不等也不搶,改用 `--workers=1 --timeout=120000` 跑。**
`workers=1` 讓自己只佔一核、不與對方搶滿 CPU;timeout 加長是吸收機器忙碌造成的變慢。**這是執行預算的調整,不是預期值的調整
(規則 4):斷言一條沒改、測試一條沒跳。** 結果:改動到的 5 個 spec 26 passed(2.6m)、整套 171 passed(14.9m),沒有間歇性紅燈。
**所以規則 17 的做法現在有三層**:(a) 等連續 60 秒乾淨;(b) 等不到就備份 `test-results/` 之後單獨重跑;
(c) **連續等一小時都等不到時,降並行度 + 加長 timeout,不要用預設 workers 硬上**——後者才是產生假紅燈的組合。

**第十四、十五次是計畫 27 的上線(2026-09-14),也是第一次真的擋住部署。** 使用者跑 `npm run deploy`,紅在
`officialContext.spec.ts` U02(30 秒逾時、無斷言失敗);`npm run deploy` 是 `verify && wrangler pages deploy`,
所以 **wrangler 根本沒被呼叫**——`dist/` 是新的、正式站還是上一個計畫的版本。**診斷的第一步不是重跑,是看
`.wrangler` 的時間戳**:它停在前一天,就知道是關卡擋下、不是上傳失敗。備份 `test-results/` 後單獨重跑 14 條全過;
接著整個桌機 project 單 worker 跑(31 分鐘,平常約 10 分鐘)換成 `taskDraft.spec.ts:173` 紅,徵狀是
`#districtInput` 連 `<option>` 都還沒填(頁面沒開完),單獨 `--repeat-each=3` 21 條全過。
**每次紅的都不是同一條、而且都是逾時或還沒載完——這個組合就是同機搶 CPU 的簽名**,不要當成程式回歸去追。
第三次在機器安靜時部署一路通過。

18. **這個專案的文件比檔案更容易腐爛,動完程式一定要回頭 grep 同一批事實還寫在哪裡。** 病史:R2-P1-4(`app/README.md` 寫覆蓋率「約 95%」實測 89.9%、測試數 344/19 實際 408/27)、R2-P3-1(`ACCEPTANCE.md` 866 行把九輪紀錄混在一起)、2026-09-07 兩次整理各再抓到一批(README 的檔案樹列著計畫 18 已刪的 `enlarge.ts`、`e2e/` 寫「9 個 spec」實際 20 個、漏掉六個新模組;`如何開啟網站.md` 與規則 12 都寫「hash 前綴的網址是預覽版」,而實測正式部署也會印 hash——那個錯誤判準會讓人以為部署失敗)。**相對地,兩次「整理檔案」總共只刪掉一個空目錄、搬動一個資料夾**:這個專案從來沒有檔案囤積問題,只有文件與現實脫節。所以改完程式的收尾動作不是「看看有沒有垃圾檔」,是 `grep` 你剛改掉的那個事實(檔名、數字、行為)還被哪幾份文件宣稱著。
19. **同一份東西存在於多個檔案時,加一支斷言它們一致的測試;依賴第三方的內部行為時,加一條斷言守住那個行為。** 規則 18 說的是「文件與現實脫節」,這一條是它在程式裡的版本。兩個實例都來自計畫 20:(a) 五個 HTML 各有一份 `<header>` / `<footer>`,改一份忘了其他四份,使用者從子頁點過去就少一條連結,而任何以單頁為對象的測試都看不見——`tests/pageShell.test.ts` 斷言五份逐字相同。(b) 離線時 `/rules` 能拿到法規頁,靠的是 workbox 的路由順序與 `cleanURLs` 預設值,不是我們寫死的保證;它一旦變了,**線上完全看不出來**,因為連著網路時 Cloudflare 會給對的頁面——`e2e/pwaOffline.spec.ts` 補了斷言。(c) 條件式 UI 的樣式——欄位錯誤訊息、帶入之後才出現的區塊——在預設狀態下不存在,a11y 掃描完全碰不到,計畫 21 各補一條「先觸發再掃」的測試。**判準:如果某個行為壞掉之後,你平常的使用路徑不會發現,那它就必須有測試。**

20. **修一個行為之前,先找出它的全部入口;修完再問一次「還有沒有第二條路」。** 計畫 21 有兩個實例:(a) 重量/高度驗證加在表單 submit 之後,「帶入風險檢查器」仍走 `onChanged` 直接呼叫 `calculateRisk`,把重量清空再從地圖帶入照樣算出 0 分——**那個洞是寫下一個 task 時看見的,不是測試抓到的**;(b) 外部評估以為「關掉圖層會漏掉限制」只發生在民航局那一層,實測是四個開關全走同一條 `queryRenderedFeatures`,關「市府公告」時 517 處全部從點擊結果消失。**判準:改動一個共用函式的呼叫端時,先 grep 那個函式的所有呼叫點,不要只改你手上那一個。**

21. **看得見的改動——新增一行 UI、改文案、動版面——要截圖量過,測試全綠不代表畫面對。** 計畫 22 有四個實例,
    **沒有一個是測試抓到的**,全是施工時截圖看到的:(a) 表單卡片被右側結果撐高,grid 把多出的高度平分給每一列,
    正式站帶入中303 後「產生風險檢查結果」按鈕高 284px——計畫 21 起就在線上,因為結果變長是那時開始的;
    (b) 8 個特殊場域在側欄與下拉顯示成「高鐵-臺中 高鐵-臺中」,計畫 18 起就在;(c)「建議確認」標記把一格擠成 5 行;
    (d) 計畫裡擬好的 121 m 文案是原文三倍長,把 `/rules` 那張卡從 409px 撐到 602px、同列三張一起變高。
    **作法:用 Playwright 在 1280 與 375 各截一張、量關鍵元素的高度,並對正式站同一個畫面量一次當改前**
    (正式站就是上一版)。計畫裡寫好的文案同樣要量過才用——擬計畫時沒有畫面可看。
    **計畫裡寫好的 CSS 公式與數字也一樣**(計畫 23 四個實例):抽屜 half 的 `min(45svh, 100svh − 56 − 76 − 240)` 在 812×375 是 3px;full 的 90svh 在 375×812 會露出工具列 9px;「署名約 300px,一行放得下」實際要兩行 44px;計畫要加的 `scroll-margin-top` 會和既有的 `html { scroll-padding-top }` 疊成兩倍。四個都是在畫面上看到或量到的。
**計畫 27 補一例(2026-09-13)**:計畫 23 在 ≤820 寫了 `.map-toolbar__menu button { min-height: 44px }`,review 第二輪量到「⋯」裡的篩選鈕仍是 30——那條是 (0,1,1),輸給檔頭的 `.map-toolbar .map-filter-group button`(0,2,1);篩選群組被 JS 搬進「⋯」,DOM 上仍在 `.map-toolbar` 裡。**media block 放得再後面,特異度輸了就是輸了;覆寫時先算對方的特異度,用同樣或更高的選擇器、靠順序贏**(這次用 `.map-toolbar__menu .map-filter-group button`,同樣 (0,2,1))。

22. **「在視窗內」不等於「點得到」:量互動元件要量命中,不只量位置。** 計畫 23 在 812×375 兩次:(a)「⋯」選單的最後一項捲進視窗了,`boundingBox` 在視窗內,點下去卻打在抽屜上——選單是工具列(z-index 5)的子層,出不了工具列的堆疊層,而抽屜也是 5 且 DOM 在後;(b)ⓘ 的 `boundingBox` 在視窗內,卻被 MapLibre 往上推到工具列後面,點不到——正式站就是這樣,之前的量測一直說沒問題。抓到它們的是 Playwright `tap()` / `click()` 的命中檢查(會報「… intercepts pointer events」)與 `document.elementFromPoint`。**作法:E2E 用 `tap()` / `click()` 真的點,不要只斷言 `toBeInViewport`;量測腳本對關鍵控制項加一欄「中心點的 `elementFromPoint` 是不是它自己」**(`scripts/mobile-measure.mjs` 的 `moreMenuLastItemHittable` 是範例)。彈出層與浮在地圖上的控制項最容易中:它們的 z-index 只在自己的堆疊層裡有效。

23. **外部回報的 bug,先核對他測到的是哪一版,再逐條重現;兩件事都要做,順序不能反。** 計畫 25 的起因是一份外部 review 判兩項手機驗收「未通過」,
實際上它測到的是同一天上線前的版本——證據不是推測,是同一個元素的前後差異:它按的按鈕叫「展開查詢結果」(只存在於 `1cccd4c^` 的 `aria-label`)、
它量到圖層鈕 58×36(現在 58×44)。**沒有核對就照著改,等於把已經修好的東西再寫一遍,還可能把新版改壞。**
反過來,核對完就把整份報告丟掉同樣是錯的:同一份 review 的 M07(點面板外側會換掉查詢點)與 M17(定位被當成查到結果)都成立,
而且是我們 42 條手機 E2E 都沒覆蓋到的。**作法:(a) 先問「正式站現在送的是哪個 build」——Cloudflare Pages 不給 deployment id,
就用資產檔名的 hash 與本機 `dist/` 比對;(b) 對每一條觀察標「已重現 / 環境限定(舊版)/ 待確認」,環境限定的不改程式但要寫下證據;
(c) 別人的判定可能錯,但他的操作紀錄是真的——M01–M20 那種逐步紀錄比結論有價值。**
**計畫 27 補一例(2026-09-13)**:第二輪 review 把 Q01 標「待複測、不認定真機必現」,是對的判斷——但複測要做對:(a) **每種操作方式用乾淨的頁面**,第一版探針共用同一頁,`lastExpanded` 記成 full 之後 `locator.click` 量到的是 half 的數字(假陰性);(b) **把一般操作也放進矩陣**——量了「使用者先捲 30px 再開」才知道這不只是自動化的 scrollIntoView 造成的,手機上先捲過頁面再開全開是很常見的路徑。別人說「可能只是工具的問題」,是要你去證明或證偽,不是結論。

24. **「沒有結果」也是一種結果:不要用一行 `return` 打發零命中。** 計畫 25 的實例:`wiring/mapClick.ts` 在「點到的座標不在臺中市、
也沒有任何公告範圍」時直接 `return`——程式邏輯上很合理(沒有東西可顯示),但畫面與「還沒查」完全相同:抽屜維持 132px 的收合狀態、
標題還是「點地圖任一處查詢」。使用者分不出「超出收錄範圍」與「網站壞了」,只會再點幾次。**判準:每一個 early return 都要問
「使用者會看到什麼?他會不會以為壞了?」** 零命中、超出範圍、載入失敗三種狀態各自要有自己的文字,而且(本專案)不得寫成准駁結論(規則 2)。

25. **改了字級、尺寸或狀態,就要重掃 a11y——門檻會跟著換,不是只有顏色會影響對比。** 計畫 24 的實例:
`/checklist` 的「必要」徽章從 0.96rem(18.1px)粗體縮到 0.72rem(13px),顏色**一個字都沒改**,axe 卻立刻報
serious——WCAG 的對比門檻分兩段,粗體 ≥18.66px 算大字(3:1),小一點就是小字(4.5:1)。計畫 22 當初把這個徽章
調到 3.7:1「剛好過大字門檻」,一縮就掉出去。**而且這個洞其實一直在**:計畫 23 的 `a11y.mobile.spec.ts` 只掃首頁,
四個子頁的手機版到計畫 24 才第一次進 axe。**作法:(a) 動到字級 / 尺寸的 task,驗證步驟要含 axe,不要只看截圖;
(b) 對比調到「剛好過門檻」時在註解寫下是哪一條門檻(大字還是小字),下一個人縮字時才知道會踩到什麼;
(c) 新增一個頁面或一種狀態時,先問「這個組合進過 axe 嗎」——沒有的話,第一次掃到的紅燈多半是舊帳,不是新傷。**

---

## 7. 接手健檢(開工前 5 分鐘)

```bash
cd "<專案根目錄>"
git status --short && git log --oneline | head -3      # 應為乾淨、最新 commit 是你預期的
cd pipeline && PYTHONIOENCODING=utf-8 .venv/Scripts/python check_freshness.py --all   # 看結論那一行
cd ../app && npm run verify:fast 2>&1 | tail -8         # 型別 x2 / lint / 單元 / pytest,約 3-4 分鐘
```

三段都綠再開始。如果 `check_freshness.py` 回報官方有更新,**先處理資料**(照 `docs/RUNBOOK-資料換期.md`),再做計畫裡的事——資料錯的時候,其他改進都是在裝飾一個錯的東西。

### PowerShell 版(上面那段是 Git Bash 的,貼進 PowerShell 會壞)

本文件的指令一律以 Git Bash 為準(第 6 節規則 10),但實際操作的人多半開的是 PowerShell。整段可直接貼:

```powershell
cd "<專案根目錄>"
"===== 1/3  git 狀態(這行下面沒東西 = 工作區乾淨) ====="
git status --short
git log --oneline | Select-Object -First 3
"===== 2/3  資料時效(看最後的「結論」那行) ====="
Set-Location pipeline
$env:PYTHONIOENCODING='utf-8'
.\.venv\Scripts\python.exe check_freshness.py --all
"===== 3/3  五道關卡(約 90 秒) ====="
Set-Location ..\app
npm run verify:fast
Set-Location ..
```

三處非改不可的地方,照抄 Git Bash 寫法會直接失敗:

| Git Bash | PowerShell | 不改會怎樣 |
|---|---|---|
| `PYTHONIOENCODING=utf-8 python x.py` | `$env:PYTHONIOENCODING='utf-8'` 另起一句 | 語法錯誤,PowerShell 沒有行內環境變數前綴 |
| `.venv/Scripts/python` | `.\.venv\Scripts\python.exe` | 少了開頭的 `.\` 就不認相對路徑執行檔 |
| `cmd1 && cmd2` | PowerShell 7 可用;5.1 要改 `;` | 5.1 會報 token 錯誤。用 `$PSVersionTable.PSVersion` 確認 |

---

## 8. 用 Opus 5 按圖施工的方法

開一個新的 Claude Code session,工作目錄設在專案根目錄,第一句話就貼:

```
請先讀 docs/ROADMAP.md 的第 6 節與第 7 節並跑健檢。
然後用 superpowers:executing-plans 執行 docs/superpowers/plans/2026-09-05-09-online-correctness.md,
一次一個 task,每個 task 結尾把驗證指令的實際輸出貼給我,commit 後停下來等我確認再做下一個。
```

(把檔名換成你要做的計畫。)幾個原則:

- **一次一份計畫、一次一個 task。** 每個 task 都有 commit 與驗收點,是為了讓你能在任何一步喊停或回退。
- executor 說「做完了」時,你自己跑第 7 節的三段指令,再跑 `npm run deploy:verify`。不要只看它的回報。
- 效能計畫(10、11)的每個 task 都要求貼出**改前 / 改後**的量測數字。沒有數字的「做完了」不算完成。
- 若 executor 想「順便」重構計畫範圍外的東西,叫它記到第 4 節的表格裡,不要做。
- 做完一份計畫,叫 executor 把 ROADMAP 第 4 節對應列改成「✅ NN 已完成(日期)」、第 5 節索引打勾——這份文件必須永遠反映現況。

---

## 9. 相關文件

- `docs/superpowers/plans/2026-09-05-09…15-*.md` — 第二輪七份計畫(本文件第 5 節)
- `docs/superpowers/plans/2026-09-05-01…08-*.md` — 第一輪八份計畫(已完成,歷史參考)
- `docs/ACCEPTANCE.md` — 逐階段驗收紀錄(計畫 14 會把 2026-07 的部分歸檔到 `docs/history/`)
- `docs/spikes/2026-09-05-caa-temporary-areas.md` — 臨時管制區 NO-GO 的證據與重新評估指令
- `app/README.md` — 前端架構、資料溯源、更新流程、關卡、部署
- `pipeline/data/processed/*/VERIFICATION.md` `CROSSCHECK.md` — 資料驗證證據
- `pipeline/data/reference-sources.json` — 界線與法規的基準與人工確認日期
- `docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md` — 2026-07-03 的原始重建規劃(歷史文件)
