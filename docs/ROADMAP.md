# 臺中無人機禁飛區域 — 專案總覽與路線圖

**寫成日期**:2026-09-05(接手第一輪改版完成後,read-only 盤點)
**給誰看**:下一個接手的人或 AI session(預設 Claude Opus 5)。目標是**只讀這一份 + 對應的計畫檔,不需要任何對話脈絡就能開工**。
**狀態**:文件內所有「現況」描述都是 2026-09-05 盤點時的實測,含檔案與行號。若你讀到時 git log 已有新 commit,先跑第 7 節的健檢再信任這些數字。

---

## 0. 三十秒版本

- 這是一個**純靜態站**(Vite + TypeScript + MapLibre GL)+ 一條 **Python 資料 pipeline**,把臺中市政府公告的無人機禁限飛區 PDF 解析成 GeoJSON 上圖,並提供 GPS「我能在這裡飛嗎」查詢。定位是求職作品集 demo,所以「資料誠實 + 工程品質」和「效果」同等重要。
- 資料**目前是最新的**(2026-09-05 實測四個來源:市府 115 年度第 2 次修正 517 處、民航局圖資 2026-09-04 快照、內政部界線 1140318、遙控無人機管理規則 113/11/14 修正)。以後問這個問題只要跑 `cd pipeline && python check_freshness.py --all`。
- 所有品質關卡目前全綠:`tsc` / `eslint` / 389 前端單元測試 / 59 pipeline 測試 / 20 E2E / `validate.py` / `crosscheck.py`。
- **八份計畫全部完成**(01 pipeline 測試 / 02 前端正確性 / 03 main.ts 拆解 / 04 無障礙 / 05 資訊架構 / 06 CSS 整併 / 07 部署 / 08 臨時管制區 spike:NO-GO)。網站已上線:**https://taichung-drone-guide.pages.dev**。關卡已本機強制(`npm run verify` 三層 + pre-commit hook + deploy 前置),但**仍沒有 git remote 與雲端 CI**——想要的話見 P1-4。
- 每件事都有一份可按圖施工的計畫檔在 `docs/superpowers/plans/`,見第 5 節。

---

## 1. 專案是什麼、怎麼跑

| 項目 | 內容 |
|---|---|
| 目錄 | `app/`(前端)、`pipeline/`(資料)、`docs/`(文件)、根目錄的 `index.html`/`css/`/`js/` 是**舊版 legacy,凍結不動**(保真測試的比對基準) |
| 前端 | Vite 8 + TypeScript 6(strict)+ MapLibre GL 5 + zod 4;無框架;PWA(vite-plugin-pwa) |
| 資料 | Python 3.9.13(`pipeline/.venv`)+ PyMuPDF + shapely + pyshp + requests |
| 版控 | git,分支 `master`(2026-09-05 初始化;6 個 commit,見 `git log`)。**沒有 remote、沒有 CI**。 |
| 開網站 | 雙擊根目錄 `打開新版網站.bat`,或 `cd app && npm run dev`;說明見 `如何開啟網站.md` |
| 部署 | **已上線:https://taichung-drone-guide.pages.dev**(Cloudflare Pages Direct Upload)。更新資料後 `cd app && npm run deploy && npm run deploy:verify` |

**一次跑完所有關卡**(接手時、每次改完都跑):

```bash
cd pipeline && .venv/Scripts/python check_freshness.py --all  # 四個來源是否最新;exit 0/1/2
.venv/Scripts/python validate.py                              # 交付資料硬斷言
.venv/Scripts/python crosscheck.py                            # 與民航局圖資對帳
.venv/Scripts/python -m pytest -q                             # pipeline 單元測試(59 個,離線)
cd ../app && npm run typecheck && npm run typecheck:e2e && npm run lint
npm run test                                                  # 389 單元測試(Vitest)
npm run build                                                 # 型別檢查 + 產物
npm run test:e2e                                              # 20 E2E(Playwright,外部網路全 mock)
```

Windows 下 Python 腳本若印出亂碼,前面加 `PYTHONIOENCODING=utf-8`。首次跑 E2E 要先 `npx playwright install chromium`。

---

## 2. 資料現況(2026-09-05)

| 資料 | 版本 | 來源 | 狀態 |
|---|---|---|---|
| 臺中市府禁限飛區 | 115 年度第 2 次修正(1150724 生效),**517 處 / 514 圖徵** | 市府公告 PDF → `pipeline/` 解析 | ✅ 最新 |
| 民航局空域(機場周邊/限航) | 2026-09-04 快照,4 筆(清泉崗紅/黃區、中國醫藥大學五權院區、童綜合醫院直昇機場) | `dronegis.caa.gov.tw` 公開 ArcGIS FeatureServer | ✅ 30 天內 |
| 內政部 29 區界線 | 1140318 | data.gov.tw/dataset/7441 | ✅ 仍為最新版(`--all` 會查) |
| 遙控無人機管理規則 | 113/11/14 修正,113/12/01 施行 | 全國法規資料庫 K0090083 | ✅ 現行有效(`--all` 會查) |
| 20 個風險標記、42 筆 demo 場域 | — | legacy 教學資料 | 教學示意,UI 有標示 |

**兩個必須記得的資料事實**:

1. **官方也會出錯,而且改過**:115-1 把中249/中509 各公告成半徑 0.05 度(≈5.5 km)的圓並標為禁止;1150724 改為小範圍禁止 + 5 km「演習/重大事件期間限制」。證據在 `pipeline/data/processed/2026-06-24_115-1/VERIFICATION.md` MANUAL 區段。這也是為什麼 restriction 多了 `event-restricted` 分類。
2. **兩個官方來源可能互相不一致**:`中73` 在市府 PDF 與民航局圖資相距 19.76 km,已查證我們的解析正確,列在 `pipeline/crosscheck.py` 的 `ACKNOWLEDGED_MISMATCHES`。新出現的歧異會讓 `crosscheck.py` exit 1——**這是刻意的,不要為了讓它綠燈就把新歧異加進清單,要先回頭核對 PDF**。

---

## 3. 已完成的事(用來判斷什麼不必再做)

### 接手前(2026-07-03,GPT-5.3 規劃 / Sonnet 4.6 執行)
地圖引擎換成 MapLibre、29 區真實界線、20 個風險標記改真經緯度、pipeline 解析 515 處、GPS point-in-polygon、地點搜尋、3D 地形、PWA、放大燈箱、294 單元測試 + 18 E2E。詳見 `docs/PROJECT_RECOVERY_PLAN.md`(原始規劃)與 `docs/ACCEPTANCE.md`(逐項驗收)。

### 本輪(2026-09-05,Claude Opus 5)
| Phase | 做了什麼 | 關鍵檔案 |
|---|---|---|
| 0 | 資料夾快照備份 + `git init` | `.gitignore` `.gitattributes` |
| 1 | 查明中249/中509 巨圈是官方錯誤,存證 | `pipeline/data/processed/2026-06-24_115-1/VERIFICATION.md` |
| 2 | pipeline 換期韌性 + **增修公告路徑**(fetch 改取最新、內容判別 PDF、parse_delta / merge、圓形半徑、event-restricted、validate 反向斷言) | `pipeline/fetch.py` `pdf_kind.py` `parse_delta.py` `geo_utils.py` `merge.py` `validate.py` `simplify.py` |
| 3 | **民航局空域圖層**(fetch_caa / assemble_caa)+ **自動對帳**(crosscheck) | `pipeline/fetch_caa.py` `assemble_caa.py` `crosscheck.py` |
| 4 | 前端:刪 `.max(515)`、manifest 為唯一真相、CAA 圖層、圖例、圖層開關、色票集中(含深色)、雙來源 GPS | `app/src/data/manifest.ts` `map/palette.ts` `map/layers/caaAirspace.ts` `map/panel.ts` `main.ts` |
| 5 | `check_freshness.py`(2026-09-05 起 `--all` 另查界線與法規) | `pipeline/check_freshness.py`、`pipeline/data/reference-sources.json` |
| 6 | 文件更正(民航局「無開放資料」結論已推翻等) | `app/README.md` `docs/*.md` 根目錄 `README.md` |

計畫 01–04 完成後另加:pipeline 59 個 pytest、`main.ts` 拆成 12 個模組、a11y(場域下拉 / ARIA / axe)。

---

## 4. 還有哪些地方可以做得更好(附證據)

分級:**P0** 會給錯資訊或壞掉 / **P1** 工程債,會拖慢之後每一件事 / **P2** 產品與可用性 / **P3** 有更好。每項標示對應計畫檔。

### P0 — 正確性

| # | 問題 | 證據 | 計畫 |
|---|---|---|---|
| P0-1 | ~~manifest 與地圖初始化的 race~~ | `refreshMapDataStatus` 掛勾 + `zoneCountPhrase()` 改函式;`e2e/dataStatus.spec.ts` 以延遲 manifest 的 route 鎖住 | ✅ 02 已完成(2026-09-05) |
| P0-2 | ~~**pipeline 零單元測試**~~ | 已補 59 個 pytest(`pipeline/tests/`),全離線、用兩期官方快照當測資 | ✅ 01 已完成(2026-09-05) |
| P0-3 | ~~`extract-legacy-content.mjs` 重跑會倒灌寫死版次~~ | 已加 ACK_FLAG 護欄,未帶旗標 exit 2;`tests/scripts-guard.test.ts` 驗證 | ✅ 02 已完成(2026-09-05) |

### P1 — 工程債

| # | 問題 | 證據 | 計畫 |
|---|---|---|---|
| P1-1 | ~~`main.ts` 1,037 行、`initMap()` 554 行~~ | 已拆為 `dataIndex` / `selectionCoordinator` / 10 個 `controllers/*`;main.ts 728 行、initMap 243 行且只剩接線,控制器單元覆蓋 83–100% | ✅ 03 已完成(2026-09-05) |
| P1-2 | ~~主題重繪用字串字面值指層 id~~ | 抽成 `map/layers/repaint.ts`,層 id 全用匯出常數;`tests/repaint.test.ts` 驗證 | ✅ 02 已完成(2026-09-05) |
| P1-3 | ~~`base.css` 2,717 行是 9 次設計 pass 的堆疊~~ | `html` 6 份 → 2、`h1` 9 份 → 2、`.kpi-card` 家族 20 個區塊 → 7(含 4 個純死碼),死選擇器已刪;**2,717 → 2,560 行**。零回歸由 `scripts/css-snapshot.mjs` 的 computed-style diff 證明 | ✅ 06 已完成(2026-09-05) |
| P1-4 | ~~沒有 CI、沒有 remote。所有關卡靠人記得跑~~ | 使用者決定暫不放 GitHub,故不做 GitHub Actions;改以本機強制:三層關卡(quick 20 秒 / fast 90 秒 / full 3.5 分),pre-commit hook 自動跑 quick 層、`npm run deploy` 強制跑 full 層——沒過就上不了線。**仍沒有** remote 與雲端 CI | `app/scripts/verify-all.mjs`、`scripts/git-hooks/pre-commit` | ✅ 已處理(2026-09-05,本機強制取代 CI) |
| P1-5 | ~~`DEMO_ZONES_PROVENANCE` 死碼;免責聲明兩份~~ | 死碼已刪;footer 改由 `content.ts` 單一來源渲染(`#footerDisclaimer`) | ✅ 02 已完成(2026-09-05) |

### P2 — 產品與可用性

| # | 問題 | 證據 | 計畫 |
|---|---|---|---|
| P2-1 | ~~鍵盤無法選取任何一處官方場域~~ | 新增 `#mapZoneSelect`:514 處依行政區分 29 個 `optgroup` + 民航局 4 處自成一組;`e2e/zoneBrowser.spec.ts` 把關 | ✅ 04 已完成(2026-09-05) |
| P2-2 | ~~ARIA 實際錯誤(listbox 夾 `<li>`、缺 `aria-pressed`、tabs 缺 `aria-controls`/`tabpanel`/方向鍵)~~ | 三項全修:搜尋結果改純清單語意、視角/等級按鈕加 `aria-pressed`、tabs 補 `#dataTablePanel` 與 roving tabindex + 方向鍵 | ✅ 04 已完成(2026-09-05) |
| P2-3 | ~~沒有自動化 a11y 檢測~~ | `e2e/a11y.spec.ts`:axe wcag2a/2aa/21a/21aa,critical/serious 零容忍且 `KNOWN_VIOLATIONS` 為空;首次執行即抓到深色主題 `.tab.active` 白字 1.85:1,已以 `--on-accent` token 修正 | ✅ 04 已完成(2026-09-05) |
| P2-4 | ~~頁面 12 個區塊、導覽只連 4 個;`#charts` 是 §5+§6+§7 的重複~~ | `#charts` 與 `chartsSection.ts` 已刪,重量級距圖搬進 `#rule-brief`;導覽補到 7 個連結,`#gps-check` 補 `scroll-margin-top` | ✅ 05 已完成(2026-09-05) |
| P2-5 | ~~沒有 375px 斷點~~ | 實測 375 與 820 的 `scrollWidth` 皆等於 `innerWidth`,現況即無溢出,故未加 CSS;改以 `e2e/responsive.spec.ts` 守門 | ✅ 06 已完成(2026-09-05,未改 CSS) |
| P2-6 | ~~尚未部署;使用者要雙擊 .bat 開黑窗~~ | 已上線,`如何開啟網站.md` 第一段就是網址;.bat 只在要改程式時才需要 | ✅ 07 已完成(2026-09-05) |
| P2-7 | 民航局的**臨時管制區 / 緊急管制區**未納入。缺口是真的(`UAV_fs_ryg` 沒有任何臨時/緊急類別),但**已評估為 NO-GO**:`Temporary_Area` 全臺 0 筆,`EMG_Area` 全臺 110 筆中仍生效 0 筆、34 筆無名稱、有名稱的多為 `TEST`/`測試空域`、108 筆同為 2024-09-03 批次匯入。維持現狀的文字聲明 | `docs/spikes/2026-09-05-caa-temporary-areas.md`(含日後重新評估的一行檢查指令) | ✅ 08 已評估(2026-09-05,NO-GO) |

### P3 — 有更好

| # | 問題 | 證據 | 建議 |
|---|---|---|---|
| P3-1 | zod 對每個座標對跑 `.refine()` bbox 檢查:17,370 + 7,222 次閉包呼叫,同步阻塞主執行緒,每次載入都跑 | `app/src/data/schema.ts` positionSchema | 改為 collection 層級一次性 bbox 檢查,或搬進 Web Worker |
| P3-2 | 三層 fill 重疊時 click 依註冊順序「最後贏」,同一點落在 2 個場域只看得到 1 個 | `main.ts:527-541`、`interactions.ts` | 用 `queryRenderedFeatures` 列出全部命中,面板顯示清單 |
| P3-3 | 底圖不可達時整個地圖 UI(含 GPS)不會初始化——`await style.load` 之後才綁事件 | `main.ts:420-424` | GPS 判定不依賴底圖,可先綁;或給 style.load 加逾時 |
| P3-4 | CAA 原始快照每次 3 MB(gzip)進 repo,每月抓一次一年 36 MB | `pipeline/data/raw/caa/` | 只保留最近 N 份,或 `.gitignore` 掉原始檔只留 `source.json` 的 hash |
| P3-5 | 民航局綠區(試辦開放區)被刻意排除。決定是對的,但應在 UI 上有一行說明,不只在 coverageNote | `pipeline/assemble_caa.py` | 在圖例民航局群組下加一行小字 |
| P3-6 | `content.ts` 的 `metadata.updatedAt = "2026-06-29"` 已過時且無人渲染 | `app/src/data/content.ts:20` | 刪除或改由 build 時注入 |
| P3-7 | 分支叫 `master`;無 `.nvmrc` / Python 版本檔 | — | `git branch -m main`;加 `.nvmrc`(22)、`pipeline/.python-version`(3.9) |
| P3-8 | ~~`npm run test:e2e:pwa`(離線驗證)本輪沒跑~~ | 部署前已跑,1 passed | ✅ 07 已完成(2026-09-05) |

---

## 5. 路線圖與計畫檔索引

所有計畫檔在 `docs/superpowers/plans/`,檔名前綴是**建議順序**。每份都寫成「零脈絡也能做」:確切檔案與行號、要貼的程式碼、要跑的指令與預期輸出、每步 commit。

| 順序 | 計畫檔 | 目標 | 估時 | 相依 |
|---|---|---|---|---|
| ✅ 01 | `2026-09-05-01-pipeline-tests.md` | pipeline 補 pytest(geo_utils / pdf_kind / fetch / parse_delta / merge / validate / crosscheck / 交付一致性) | **已完成 2026-09-05,59 個測試** | 無 |
| ✅ 02 | `2026-09-05-02-frontend-correctness-fixes.md` | 修 P0-1 race、P1-2 重繪常數化、P0-3 腳本護欄、P1-5 死碼與重複 | **已完成 2026-09-05** | 無 |
| ✅ 03 | `2026-09-05-03-main-ts-decomposition.md` | 把 `initMap()` 拆成 8 個可單測的模組,`main.ts` 回到薄編排層 | **已完成 2026-09-05** | 02 |
| ✅ 04 | `2026-09-05-04-aria-keyboard-zone-browser.md` | 場域下拉(鍵盤可選 514 處 + 民航局 4 處)、修 ARIA、加 axe E2E | **已完成 2026-09-05** | 03 |
| ✅ 05 | `2026-09-05-05-information-architecture.md` | 刪 §charts 重複區塊、重量圖搬進法規區、導覽補齊 | **已完成 2026-09-05** | 03(同檔衝突,不可平行) |
| ✅ 06 | `2026-09-05-06-css-consolidation.md` | 合併 `.kpi-card`/`h1`/`html` 重複規則、刪死選擇器、加 375px;以 computed-style 快照證明零視覺回歸 | **已完成 2026-09-05** | 05 |
| ✅ 07 | `2026-09-05-07-deployment.md` | Cloudflare Pages 部署 + 快取標頭 + PWA 離線驗證 + 公開網址回填文件 | **已完成 2026-09-05** | 無,可隨時做 |
| ✅ 08 | `2026-09-05-08-caa-temporary-areas-spike.md` | 2 小時 spike:民航局臨時/緊急管制區能不能可靠取得 | **已完成 2026-09-05(25 分鐘),結論 NO-GO** | 無 |

**建議執行順序**:01 → 02 → 03 → 04 → 05 → 06,07 與 08 可插在任何空檔。01 放最前面是因為資料是這個專案的命脈,而它現在完全沒有回歸保護;03 之前先做 02,因為 02 的三個小修改都落在會被 03 搬動的區塊,先修再搬比較不容易漏。

**不要平行做 03/04/05**:三者都動 `app/src/main.ts`,會互相衝突。

---

## 6. 全域規則(每一份計畫都隱含這一節)

執行任何計畫前先讀完。這些不是風格偏好,每一條背後都有已經發生過的事故。

1. **根目錄 `index.html` / `css/` / `js/` / `README.md`(legacy)不可修改。** 它們是 `tests/*.fixture.json` 保真測試的比對基準。
2. **絕不輸出「可以飛」「合法」等准駁用語。** 唯一例外是免責聲明句「本工具不會輸出『可以飛』或『合法』等結論」。`tests/mapPanel.test.ts` 的 `FORBIDDEN_VERDICT_WORDS` 與 `e2e/gpsCheck.spec.ts` 會擋。
3. **版次、日期、處數一律來自 `public/data/zones-manifest.json` / `caa-manifest.json`。** 不得在 `content.ts`、`index.html`、任何 `.ts` 裡寫死 517、2026-07-24 這類值。測試要斷言「畫面 === manifest」,不是字面值。
4. **不得為了讓測試過而改預期值或跳過測試。** 測試失敗 = 程式或計畫有錯,先查哪一邊。
5. **民航局圖層取不到時 UI 必須明說「未能比對」**,不能讓「沒命中」看起來像「已確認安全」。
6. **標點慣例**:程式碼撰寫的 UI 字串用半形 `,` `;` `(` `)` `:`;`content.ts` 由 legacy 抽出的資料維持全形 `，`。混用會讓測試的字串比對莫名失敗。
7. **每個 task 結尾都要跑該計畫指定的驗證指令並貼出結果**,然後 commit。Commit 訊息用繁體中文、說明「為什麼」,結尾加 `Co-Authored-By: Claude <noreply@anthropic.com>`(換成你實際的模型名)。
8. **不要重跑 `app/scripts/consolidate-legacy-css.mjs`**(整檔覆寫 `base.css`)與 `extract-legacy-content.mjs`(倒灌寫死版次;計畫 02 會加程式護欄)。
9. Python 是 **3.9**:不要用 `match`、`X | Y` 執行期型別、`list[str]` 以外的新語法(檔頭都有 `from __future__ import annotations`,型別註解可以用 `|`)。
10. Windows 環境:shell 是 Git Bash;Python 腳本輸出中文要 `PYTHONIOENCODING=utf-8`;路徑含中文與空格,一律加引號。

---

## 7. 接手健檢(開工前 5 分鐘)

```bash
cd "<專案根目錄>"
git status --short && git log --oneline | head -3      # 應為乾淨、最新 commit 是你預期的
cd pipeline && PYTHONIOENCODING=utf-8 .venv/Scripts/python check_freshness.py --all   # 看結論那一行
cd ../app && npm run typecheck && npm run test 2>&1 | tail -3 && npm run test:e2e 2>&1 | tail -3
```

三段都綠再開始。如果 `check_freshness.py` 回報官方有更新,**先處理資料**(流程在 `app/README.md`〈資料更新〉),再做計畫裡的事——資料錯的時候,其他改進都是在裝飾一個錯的東西。

---

## 8. 用 Opus 5 按圖施工的方法

開一個新的 Claude Code session,工作目錄設在專案根目錄,第一句話就貼:

```
請先讀 docs/ROADMAP.md 的第 6 節與第 7 節並跑健檢。
然後用 superpowers:executing-plans 執行 docs/superpowers/plans/2026-09-05-01-pipeline-tests.md,
一次一個 task,每個 task 結尾把驗證指令的實際輸出貼給我,commit 後停下來等我確認再做下一個。
```

(把檔名換成你要做的計畫。)幾個原則:

- **一次一份計畫、一次一個 task。** 不要叫它「把 01 到 06 全部做完」——每個 task 都有 commit 與驗收點,是為了讓你能在任何一步喊停或回退。
- 計畫裡的程式碼是**2026-09-05 針對當時的檔案內容寫的,沒有實際執行過**。如果 executor 回報某段貼上去型別不合或測試沒過,先看是不是檔案在計畫寫成之後被前一份計畫改動了(計畫 03 之後 `main.ts` 行號會大幅變動,04/05 都有註明)。修正的原則是**忠於計畫的意圖與驗收條件**,不是忠於逐字的程式碼。
- executor 說「做完了」時,你自己跑第 7 節的三段指令。不要只看它的回報。
- 若 executor 想「順便」重構計畫範圍外的東西,叫它記到 ROADMAP 第 4 節的表格裡,不要做。

---

## 9. 相關文件

- `docs/PROJECT_RECOVERY_PLAN.md` — 2026-07-03 的原始重建規劃(含已更正的民航局資料結論)
- `docs/ACCEPTANCE.md` — 逐階段驗收紀錄(接手前 + 本輪)
- `app/README.md` — 前端架構、資料溯源、更新流程、測試
- `pipeline/data/processed/*/VERIFICATION.md` `CROSSCHECK.md` — 資料驗證證據
- `<本機路徑>` — 本輪的稽核與計畫原稿(在使用者的 Claude 設定目錄,不在 repo 內)
