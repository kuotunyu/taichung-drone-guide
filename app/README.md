# 臺中無人機飛行指南與風險檢查工具(2026 重建版)

這是一個純前端教學專題,主題為「臺中無人機飛行前風險檢查與地圖查詢工具」。它的目的不是鼓勵飛行、
也不替使用者判定合法性,而是把飛行前常見的法規提醒、官方禁限飛區資料、GPS 即時比對、checklist、
情境評估與安全知識整理成一個可互動的教學 dashboard。

本工具僅供飛行前自我檢查與教學展示,**不代表正式核准**;實際飛行前仍應查詢交通部民航局遙控無人機
管理資訊系統與臺中市政府最新公告。全站文案刻意避免「可以飛」「合法」等准駁用語。

> 本專案是對舊版(見專案根目錄 `legacy/`,純 HTML/CSS/JS、零依賴)的重建。
> 舊站保留作為歷史對照,本目錄(`app/`)是目前實際維護與部署的版本。

## 這次重建做了什麼

舊站的核心痛點是地圖:手刻 SVG 地圖引擎(自製投影數學、縮放錨點、拖曳鉗制),以及地圖上呈現的
20 個風險標記與「43,737 個座標密度熱區」其實都是示意/推估資料,不是官方逐筆核准的禁限飛區座標。

重建做了三件事:

1. **換掉地圖引擎**:改用 [MapLibre GL JS](https://maplibre.org/)(向量圖磚地圖)+
   [OpenFreeMap](https://openfreemap.org/)(免金鑰、無用量限制的免費底圖),砍掉全部手刻投影/
   縮放/拖曳邏輯,新增 GPS 即時定位判定、鍵盤可操作地圖、地點搜尋、3D 地形、PWA 離線支援。
2. **換掉資料**:寫了一套 Python pipeline(見 `../pipeline/`),直接解析臺中市政府公告的官方
   PDF,產出真正的禁限飛區官方座標,取代舊站的示意資料。**筆數與版次一律以
   `public/data/zones-manifest.json` 為準**，本機版次摘要見 [專案總覽](../docs/ROADMAP.md)。詳見〈資料溯源〉一節。
3. **補上民航局空域**(2026-09-05 接手後追加):市府公告明文不含機場周邊與限航空域,
   而該部分實測可自民航局 dronegis 的公開 ArcGIS 服務取得,已納入圖層與 GPS 判定。

技術棧從「零依賴純 HTML/CSS/JS」改為 Vite + TypeScript(strict)+ MapLibre GL,但**架構決策
維持靜態站**——不上後端、不上資料庫、不做使用者帳號系統。產品本質是「查詢 + 檢查工具」,不需要
伺服器端狀態,靜態部署+官方資料定期更新的 pipeline 已經足夠,沒有理由為了跟風而引入不需要的
後端複雜度。

## 快速開始

執行版本依 `app/.nvmrc` 與 `pipeline/.python-version`；換機與安裝步驟集中於 [維護手冊](../docs/MAINTENANCE.md)。

> 只是想看網站的話,線上版在 https://taichung-drone-guide.pages.dev;
> 要在本機跑開發伺服器(改程式時才需要),雙擊專案根目錄的 `啟動本機開發伺服器.bat`
> 即可,詳見根目錄的 [README](../README.md#在自己電腦上開發)。以下是給會用終端機的人看的指令版本。

```bash
cd app
npm ci             # 使用 lockfile 安裝固定依賴
npm run dev        # 開發伺服器,預設 http://localhost:5173
npm run build       # 型別檢查 + production build,輸出到 dist/
npm run preview     # 本機預覽 build 後的 dist/(PWA service worker 只在這裡啟用,dev 模式不啟用)
npm run test        # Vitest 單元測試(數量以輸出為準)
npm run coverage    # 同上 + v8 覆蓋率報表(coverage/index.html)
npm run test:e2e    # Playwright E2E(自動啟動 dev server :5190,外部網路全 mock)
npm run test:e2e:pwa # PWA 離線驗證(需連網;先 build 再以 preview :4190 執行,手動選跑)
npm run typecheck   # tsc --noEmit(strict 模式)
npm run lint        # ESLint(typescript-eslint,涵蓋 src/tests/e2e)
```

沒有任何步驟需要後端、資料庫或帳號登入。`npm run build` 產出的 `dist/` 是完整靜態站,可直接
上傳到任何靜態託管服務。

## 架構

```text
app/
├── index.html            # 首頁:地圖工作台 + 風險檢查 + 場域分析 + 情境 + 洞察 + 結論
├── rules.html            # /rules      法規懶人包(計畫 20)
├── checklist.html        # /checklist  飛行前 checklist
├── quiz.html             # /quiz       安全知識測驗
├── tables.html           # /tables     資料表
├── src/
│   ├── shell.ts           # 五頁共用外殼:CSS 與其順序 / registerSW / 主題 / 頁尾 / 導覽目前位置
│   ├── main.ts            # 首頁的薄編排層:讀 DOM → 呼叫下面的純函式 → 寫 DOM,不含業務邏輯
│   ├── pages/             # 四個子頁的 entry(和 main.ts 同一種東西,各自只接自己那一塊)
│   ├── core/               # 與 DOM/MapLibre 無關的純函式(最好測、最少變動)
│   │   ├── rules.ts         # 風險分數引擎
│   │   ├── utils.ts         # 搜尋/排序/分頁/CSV/localStorage 等工具
│   │   ├── geo.ts           # point-in-polygon 比對(@turf/boolean-point-in-polygon)
│   │   ├── pointQuery.ts    # 一個座標對三份官方資料的共用查詢入口(點擊 / GPS 都走它,
│   │   │                    #   計畫 21:命中不再取決於圖層有沒有畫出來)
│   │   ├── dom.ts           # 極薄的 DOM 讀寫 helper
│   │   ├── store.ts         # 應用程式狀態初始化與 localStorage 持久化
│   │   ├── taskDraft.ts     # 當次任務草稿(sessionStorage,計畫 22):去 /rules 看完回來,
│   │   │                    #   表單、帶入的官方限制與上一次的結果都還在;分頁關掉就清
│   │   └── sortHelpers.ts
│   ├── data/                # 內容資料 + zod schema(runtime 驗證)
│   │   ├── manifest.ts       # 資料版次的唯一真相來源(載入 zones/caa manifest,推導鮮度與文案)
│   │   ├── content.ts        # 法規/checklist/情境/測驗(自 legacy data.js 抽出,**不含版次資訊**)
│   │   ├── demoZones.ts      # 42 筆教學示意場域(非官方資料,UI 上有明確標示)
│   │   ├── schema.ts         # zod schema:內容資料 + 官方 GeoJSON 格式契約
│   │   └── loader.ts         # fetch + zod 驗證的 GeoJSON 載入器
│   ├── sections/            # 非地圖功能區塊(2026-09 起移除重複的圖表區;計畫 20 起分散在五個頁面),每個都是「build*() 純函式 + 薄 DOM wrapper」
│   ├── map/                 # MapLibre GL 相關
│   │   ├── engine.ts          # 地圖初始化(底圖、控制項)
│   │   ├── palette.ts         # 地圖色票單一來源(含深色變體;與 tokens.css 由測試釘住同步)
│   │   ├── dataIndex.ts       # 四種資料的 O(1) 查找 + 每筆的嚴重度 / bbox 面積 / 中心
│   │   ├── clickResolver.ts   # 一次點擊的全部命中,依「嚴重度 → bbox 面積小者優先」排序(純函式)
│   │   ├── hitList.ts         # 「這一點適用 N 項範圍」清單的 HTML(純函式,點擊與 GPS 共用)
│   │   ├── badges.ts          # 徽章文字與 class(獨立成檔,避免 hitList ↔ panel 循環引用)
│   │   ├── sheet.ts           # 結果側欄:三段式、捲動提示、手機抽屜展開收合、map.setPadding
│   │   ├── selectionCoordinator.ts # 選取互斥 / 面板 / 持久化 / 還原優先序(可用假物件測)
│   │   ├── controllers/       # 每個互動區塊一個 factory:dataStatus / legend / layerToggles /
│   │   │                      #   viewControls / terrain / landmarkSelect / search /
│   │   │                      #   applyToChecker / gps / viewport / toolbarLayout /
│   │   │                      #   zoneSelect / panelGroup / moreMenu
│   │   ├── wiring/            # 圖層、點擊、生命週期、面板、場域瀏覽與帶入檢查器的接線
│   │   ├── layers/            # districts(29區)/markers(教學標記)/officialZones(市府公告)/caaAirspace(民航局)/gpsMarker/terrain
│   │   ├── interactions.ts    # 點擊/hover/選取邏輯(可用假 Map 物件單元測試)
│   │   ├── views.ts           # 預設視角與 bounds 計算(純函式,不碰 MapLibre)
│   │   ├── panel.ts           # 側欄/GPS結果/搜尋結果的 HTML 產生(純函式)
│   │   ├── mapState.ts        # 地圖狀態的 localStorage 持久化(v2 格式)
│   │   ├── geolocate.ts       # Geolocation API 的 Promise 包裝
│   │   └── search.ts          # 地點搜尋:本地地標/行政區優先,fallback Nominatim(A10)
│   ├── charts/renderers.ts  # 原生 SVG/CSS 圖表(無圖表函式庫)
│   └── styles/               # tokens.css(色彩/字體/圓角變數)+ stage.css(地圖工作台:
│                              #   header / 舞台 / 工具列 / 圖層浮窗 / 側欄 / 手機抽屜)
│                              #   + base.css(其餘區塊)
├── public/
│   ├── data/                 # districts/no-fly-zones/risk-points/caa-airspace.geojson + zones/caa manifest(版次與 SHA256)
│   └── icons/                 # PWA manifest 圖示(192/512,scripts/generate-pwa-icons.mjs 產出)
├── scripts/                  # 一次性資料轉換腳本(從 legacy 抽取內容、合併風險標記座標、產生 PWA 圖示等);
│                              #   content-text-fixes.json 是 legacy 文字的刻意修正表(抽取腳本與測試共讀)
├── vite.config.ts            # vite-plugin-pwa 設定(A12)+ vitest 設定(jsdom/測試圍欄/覆蓋率)
├── playwright.config.ts      # E2E 主設定(dev server :5190,外部網路全 mock)
├── playwright.pwa.config.ts  # PWA 離線驗證獨立設定(build + preview :4190,真網路,手動選跑)
├── e2e/                      # Playwright E2E(數量以 `npx playwright test --list` 為準):
│                              #   smoke / 風險表單 / 測驗 / 清單 / 資料表 / 主題 / 搜尋 / GPS /
│                              #   地圖舞台 / 命中清單 / 工具列 / 圖層減噪 / 側欄與手機抽屜 /
│                              #   a11y / 響應式 / 底圖掛掉 / 場域下拉 / 資料狀態 /
│                              #   官方限制帶入 / 舊結果失效 / 跨頁任務草稿 / 離線(另設定)
└── tests/                    # Vitest 單元測試
```

**設計原則**:每個 UI 區塊都拆成「純函式產生 HTML 字串(可測)」+「薄包裝寫入 DOM」,取代舊站
`app.js`(2,117 行)全部邏輯攪在一起、直接操作 DOM 的寫法。地圖互動邏輯(選取/hover/click)用
假 `maplibregl.Map` 物件做單元測試,不需要真的啟動 WebGL。

地圖區的互動一律走 `map/controllers/` 的 factory(最新的例子是 `controllers/toolbarLayout.ts`):輸入是 DOM
元素與最小結構型別的 map(例如只要 `{ getLayer, setPaintProperty }`),輸出是可單元測試的
行為;`main.ts` 負責把它們接在一起。`map/wiring/` 另整理圖層、點擊、生命週期、
面板渲染、場域瀏覽與帶入檢查器的接線，避免在入口檔重複實作。

## 資料溯源

| 圖層 | 檔案 | 來源 | 狀態 |
|---|---|---|---|
| 29 行政區界線 | `public/data/districts.geojson` | 內政部國土測繪中心鄉鎮市區界線 SHP(1140318,2026-09-05 查核紀錄；目前時效另跑 check_freshness.py --all),`pipeline/simplify_districts.py` 簡化 85% 頂點 | 官方資料 |
| 市府公告禁限飛區 | `public/data/no-fly-zones.geojson` + `zones-manifest.json` | 臺中市政府交通局「遙控無人機公告」PDF,`pipeline/` 全套腳本解析。版次/筆數見 manifest,不寫死在程式碼裡 | **官方資料**(非樣本) |
| 民航局空域 | `public/data/caa-airspace.geojson` + `caa-manifest.json` | 交通部民航局 dronegis 公開 ArcGIS FeatureServer(`Hosted/UAV_fs_ryg`),`pipeline/fetch_caa.py` + `assemble_caa.py` | **官方資料**(抓取當下快照) |
| 20 個區域風險標記 | `public/data/risk-points.geojson` | 沿用 legacy 的分類與說明文字,座標改為真實經緯度(原本是 SVG 畫布像素座標) | 教學示意 |
| 42 筆「臺中風險場域」demo 資料 | `src/data/demoZones.ts` | legacy 課堂專題資料,供風險檢查器與資料表示範 | 教學示意,非官方清單 |

**版次一律由 manifest 驅動**:接手前「515」與公告日期被寫死在 `content.ts`、`panel.ts`、
`kpis.ts`、`insights.ts`、`index.html` 等十餘處,而 pipeline 早就產出了
`zones-manifest.json` 卻從沒被 fetch 過。官方在 2026-07-24 把 515 改成 517 之後,
舊做法要手改十幾個檔案才會一致。現在畫面上每一個處數、日期、版次都來自 manifest,
`src/data/schema.ts` 也不再有 `seqs` 上限之類的寫死斷言。

**市府禁限飛區是本專案最核心的資料工程**:民航局沒有提供這份縣市公告的下載管道,臺中市政府
是用 PDF 公告。`pipeline/` 有兩條路徑,視官方公告型態而定:

- **完整重新公告**:`fetch.py` → `parse_main.py` + `parse_overflow.py` → `assemble.py`
  → `validate.py` → `simplify.py`。解析 222 頁主文件 + 303 頁補充座標表,把度分秒換算成
  十進位度、組裝成合法多邊形、跑過硬性斷言(項次不重不漏、bbox、多邊形有效性)後才輸出。
- **增修公告**(如 1150724,只列本期新增/刪除/修正的 4 處):`fetch.py` →
  `parse_delta.py` → `merge.py` → `validate.py` → `simplify.py`。以前一期產出為基礎套用
  異動,重新編號項次,並輸出 `changes.csv` 逐筆記錄本期改了什麼。

過程中遇到的資料怪癖(部分秒數標記為 60 需進位、一組 48 個不相連環的高速公路範圍官方本身
未提供與項次的對應而合併為單一聯合圖徵、少數頁面文字重複毀損、公告以「圓心 + 半徑公尺」
而非逐點座標表示)都記錄在 pipeline 的處理腳本與 `pipeline/data/processed/*/VERIFICATION.md` 裡。

**官方也會出錯,而且我們照實記錄**:115 年度第 1 次修正把中249(臺中液化天然氣廠)與
中509(中科超高壓變電所)兩處各公告成一個半徑 0.05 度(約 5.5 公里)的圓,並標為絕對禁飛;
1150724 公告已由市府自行修正為小範圍禁止 + 5 公里「僅演習或重大事件期間限制」。這兩圈合計
約 176 平方公里,是臺中市 7.5% 的面積。逐字核對過程與證據見
`pipeline/data/processed/2026-06-24_115-1/VERIFICATION.md`。

**GPS 查詢同時比對兩份官方資料,結果分兩段呈現**:臺中市政府公告範圍(罰則 3 萬–15 萬)
與交通部民航局空域(罰則 30 萬–150 萬)。兩者分開標明來源與罰則,是因為把它們混在一起講
會讓使用者低估機場周邊的風險——站在清泉崗跑道旁,只比對市府圖層會得到「未落在公告範圍內」。
民航局圖層若載入失敗,結果會明說「未能比對」,不讓「沒命中」被讀成「已確認安全」。
兩份資料都**不含**臨時管制區、演習期間公告、活動性管制與土地所有權人另訂之規定,
這點在查詢結果與地圖橫幅上都會常駐標示。

## v1.1 效果升級

MVP(A0–A9)完成後追加的三項效果升級,設計上與核心功能解耦,不影響資料可信度這個核心賣點:

- **地點搜尋**(`src/map/search.ts`):輸入框搜地標或行政區,本地清單(10 個手動策劃地標 +
  29 區)優先比對,零延遲、零額外請求;找不到才 fallback [Nominatim](https://nominatim.org/)
  geocoding API,自我限流每秒最多 1 次請求(Nominatim 使用政策要求;瀏覽器端 `fetch` 依規範
  無法自訂 `User-Agent`,改靠限流 + 瀏覽器自動附上的 Referer 識別來源)。
- **3D 地形**(`src/map/layers/terrain.ts`):地圖右上角「3D 地形」按鈕,套用
  [AWS Terrarium](https://github.com/tilezen/joerd) 高程圖磚(免金鑰)呈現和平山區等丘陵
  地形起伏。圖磚無法取得時監聽 MapLibre 的 `error` 事件,自動退回 2D、不中斷其他功能。
- **PWA 離線支援**([vite-plugin-pwa](https://vite-pwa-org.netlify.app/)):可安裝為 App,
  app shell 與**我們自己的官方 GeoJSON 資料全部預先快取**,斷網也能查資料、算風險分數。
  底圖圖磚（OpenFreeMap/Terrarium 屬第三方資源）改用「瀏覽過的範圍離線可用」的機會性快取,
  沒有做成完整的離線地圖包(原計畫的 PMTiles 方案)——第三方圖磚範圍未知、更新頻率不受我們控制,
  整包預載不實際。當時的完整理由在 2026-07 驗收紀錄 A12 節(已封存於專案外,見
  [維護手冊:備份](../docs/MAINTENANCE.md#備份),封存內 `docs/history/ACCEPTANCE-2026-07.md`)。

## 技術決策摘要

- **靜態站,不上後端**:見上方〈這次重建做了什麼〉。
- **MapLibre GL 而非繼續手刻地圖**:縮放/拖曳/投影數學/觸控手勢全部交給成熟函式庫,把心力放在
  真正的價值(官方資料 pipeline、風險判定邏輯)上。
- **OpenFreeMap 而非 Google Maps / Mapbox**:免金鑰、無用量限制,適合教學專題與作品集展示,
  不需要使用者申請 API key 才能看到成果。
- **@turf/boolean-point-in-polygon 而非手刻 point-in-polygon**:凹多邊形與 MultiPolygon 的
  正確性是成熟函式庫的強項,值得用一個小型、單一用途的套件換取正確性保證。
- **zod 做 runtime schema 驗證**:GeoJSON 資料檔是前端與 Python pipeline 之間唯一的介面契約,
  用 zod 在載入時驗證形狀,任何一邊的資料格式跑掉都會立刻報錯,而不是讓錯誤資料悄悄流入 UI。
- **使用本機 Git**:分支為 `master`，尚未設定 remote；關卡在本機執行，異地備份用 git bundle。操作見 [維護手冊](../docs/MAINTENANCE.md)。
- **Workbox runtime caching 而非 PMTiles 離線包**:第三方底圖圖磚用機會性快取換取「不用自建
  區域圖磚封裝 pipeline」的簡單性,細節見〈v1.1 效果升級〉。

## 已知限制(誠實聲明)

- 市府公告資料**不含**民航局管轄之禁航區、限航區及機場/飛行場四周範圍。這個缺口自 2026-09-05
  起由 `caa-airspace.geojson` 補上(來源見〈資料溯源〉);但**補上之後仍不是完整禁飛全貌**:
  臨時管制區、演習期間公告、活動性管制與土地所有權人另訂之規定都不在其中。全站文案與 GPS
  查詢結果會常駐聲明這些缺口,不會讓「兩份資料都沒命中」被誤讀成「這裡可以飛」。
- 民航局圖層是**抓取當下的快照**,不是即時查詢。dronegis 沒有版次概念,只能以鮮度把關
  (`check_freshness.py` 會提醒快照過舊)。
- **`check_freshness.py` 預設只查兩個來源**(市府公告、民航局圖資),因為只有它們會頻繁變動。
  行政區界線與遙控無人機管理規則要加 `--all` 才查——它們半年到數年才動一次,每次跑都查
  只是白白打擾政府站台,但也不能永遠不查。基準記在 `pipeline/data/reference-sources.json`。
- 民航局圖層刻意**排除綠區(試辦開放區)**:本工具的立場是標示限制、不核發許可,把一塊區域
  畫成綠色等同暗示「這裡可以飛」。此決定寫在 `caa-airspace.geojson` 的 `coverageNote` 裡,
  不是靜默丟棄。
- 兩個官方來源本身就可能不一致。`crosscheck.py` 會逐筆對帳並把差異列出來——目前已知
  中73(國軍營區)在市府 PDF 與民航局圖資上相距約 20 公里,經回頭核對原始 PDF 確認本專案
  解析無誤,差異記錄於 `pipeline/data/processed/*/CROSSCHECK.md`。
- 20 個風險標記與 42 筆「臺中風險場域」demo 資料是教學示意,不是官方逐筆核准清單,UI 上有明確
  區隔(`sample`/`demo` 標記)。
- GPS 與地圖點擊查詢的結果只是「是否落在市府公告範圍內」的事實比對,不構成飛行許可或合法性
  結論,系統不會、也不應該輸出「可以飛」「合法」這類准駁用語。
- 官方地圖比對已由 `pipeline/crosscheck.py` 自動化(取代原本待人工執行的抽樣):以官方編號
  比對全部圖徵,產出 `CROSSCHECK.md` 命中率報表;未經查證的新位置差異會讓腳本 exit 1。

## 資料更新

**換期當天照 `docs/RUNBOOK-資料換期.md` 一步一步做**——那份是給專案負責人本人的操作手冊,
每一步都有「應該看到什麼」。下面是給工程師的原理說明。

官方公告每 6 個月更新一次,但市府也會在週期之間發布增修公告(1150724 就是)。

操作指令集中於 [資料換期手冊](../docs/RUNBOOK-資料換期.md)，避免兩份步驟各自過時。

市府資料依公告種類走「完整解析」或「增修合併」，最後驗證、簡化並交付 GeoJSON 與 manifest；
民航局圖層獨立抓取、組裝與對帳。環境建立與 Python 版本檢查見 [維護手冊](../docs/MAINTENANCE.md)。

前端不需要改任何程式碼,**而且是真的**——版次、日期、處數全部由 `zones-manifest.json` 於執行期
注入(`src/data/manifest.ts`),測試也是斷言「畫面數字 === manifest 數字」而非字面值。
(接手前這句話並不成立:`schema.ts` 有 `seqs` 上限 515 的硬斷言,加上十餘處寫死的數字,
換期會讓官方圖層在瀏覽器裡靜默消失。)`no-fly-zones.geojson` 的 schema 契約(`app/src/data/schema.ts`)
從一開始就是為了讓 pipeline 產出直接替換而設計的。

## 關卡(取代 CI 的角色)

這個專案沒有 git remote,也就沒有 CI。關卡改由 `scripts/verify-all.mjs` 收成一個指令,
分三層——慢到會被繞過的關卡等於沒有關卡:

| 指令 | 內容 | 耗時 | 什麼時候跑 |
|---|---|---|---|
| `npm run verify:quick` | 型別 ×2 + ESLint | ~20 秒 | **pre-commit hook 自動跑** |
| `npm run verify:fast` | 再加單元 + pytest(數量以輸出為準) | ~3.5 分鐘 | 一批工作做完 |
| `npm run verify` | 再加 build + E2E | ~8 分鐘 | **`npm run deploy` 自動跑** |

一關失敗就停,印出實際錯誤與「單獨重跑」的指令,並回非零 exit code。

pre-commit hook 在 `scripts/git-hooks/pre-commit`,以 `core.hooksPath` 掛上——
**那是本機 git 設定,不隨 clone 帶走**,新機器要跑一次:

```bash
cd app && npm run hooks:install
```

真的必要時可以 `SKIP_VERIFY=1 git commit …` 略過(會印警告)。

## 部署

正式網址:**https://taichung-drone-guide.pages.dev**(Cloudflare Pages Direct Upload,
不依賴 git remote 或 CI)。

`npm run deploy` **會先跑完整關卡**(`npm run verify`),沒過就不會上傳——
這是「關卡靠人記得跑」這件事唯一有強制力的地方。
`npm run deploy:only` 仍會重新 build 再上傳，只是略過完整驗證；不是原封不動重傳既有 dist。

```bash
cd app
npm run test:e2e:pwa     # 部署前跑一次離線驗證(需連網;不在 verify 內,它要真網路)
npm run deploy           # verify(7 道關卡)+ wrangler pages deploy
npm run deploy:verify    # 標頭 / 資料版次 / 真瀏覽器三段驗證
```

首次在新機器上需 `npx wrangler login`。快取策略見 `public/_headers`:資料檔 1 小時 + 重新驗證,
hash 命名的 assets 永久快取,`/`(入口 HTML)與 `sw.js` 不快取以確保 PWA 更新——
注意規則要掛在 `/` 而不是只掛 `/index.html`,Pages 會把後者 308 轉址到前者。

**每次跑完 pipeline 更新資料後都要重新 deploy**,否則線上是舊資料——`check_freshness.py`
只檢查本地 manifest 與官網的落差,不知道線上部署的是哪一版;`deploy:verify` 才會比對
線上與本地的 `sha256`。

## 測試

**Vitest 單元測試**(數量與覆蓋率以 `npm run coverage` 輸出為準；最近一次驗證結果見 [ROADMAP](../docs/ROADMAP.md#5-最近一次本機驗證))涵蓋:風險分數引擎與工具函式的保真測試(與 legacy 逐位元比對)、10 個 UI
區塊的渲染邏輯、官方 GeoJSON 的 zod schema 與硬斷言(seq 覆蓋、bbox、環閉合)、地圖互動邏輯
(假 Map 物件)、GPS point-in-polygon 比對(用交付的官方資料驗證,含凹多邊形與
MultiPolygon 邊界案例)、Geolocation 錯誤處理、地點搜尋(本地比對 + mock Nominatim)、
3D 地形參數與條件邏輯、DOM/localStorage/資料載入 helper、圖層註冊契約(promoteId/色票/疊放順序)、
地圖側欄、手機抽屜與面板互斥、manifest 推導的版次文案與資料鮮度、
地圖色票與 tokens.css 圖例色塊的同步(並斷言法律圖層與教學標記絕不同色)、
民航局空域交付檔與雙來源 GPS 判定。`npm run coverage` 產出 v8 覆蓋率報表
(`main.ts` 與 `src/pages/*` 的 bootstrap 由 E2E 覆蓋,不計入單元覆蓋率;`shell.ts` 不排除,見 `tests/shell.test.ts`)。

重複度盤點:`node scripts/css-duplicates.mjs --min=3`(列出同一情境下被宣告多次的 selector);死 class 掃描:`node scripts/css-unused.mjs`(結果要人工確認,動態組出的 class 會被誤判)。
CSS 整併時用 `scripts/css-snapshot.mjs` 抓 computed-style 快照做零回歸證據:對 25 個代表性
選擇器(含 `.kpi-card` 的 `::before`/`::after`,以及臨時注入的裸 h1/h2/h3/p 探針)在
1440/1024/820/375 四個寬度抓 33 個屬性存成 JSON,改動前後各一份再 `--diff`。用法見該檔檔頭。

**pytest 測試(pipeline，數量以執行輸出為準)**,全部離線,用 repo 內兩期官方快照(115-1 完整公告、
115-2 增修公告)當測資:

```bash
cd pipeline
.venv/Scripts/python -m pip install -r requirements-dev.txt   # 首次
.venv/Scripts/python -m pytest -q
```

涵蓋 DMS 秒數 60 進位、WGS84 Vincenty 正反算往返(誤差 < 0.01 公尺)、圓半徑誤差 < 1 公分、
PDF 角色以內容判別(檔名每期都變)、官網列表排序與版次推導、1150724 提報表 4 筆逐欄解析、
merge 的圓形展開與聯合幾何重編號,以及交付檔與 manifest 的 hash/筆數/分類統計一致性。

**Playwright E2E**(`npm run test:e2e`，桌機與手機專案，耗時依機器與負載而定)在真 Chromium 中驗證整條使用者
流程:smoke(外部底圖全 mock 下 shell 完整渲染且零 console error)、風險檢查表單、測驗評分、
檢查清單跨 reload 持久化、資料表分頁/排序/搜尋、主題切換持久化、地圖側欄與手機抽屜(展開收合、焦點歸還與觸控命中)、地點搜尋(本地優先,以請求計數證明不打 Nominatim;fallback 一律 mock)、GPS 判定
(Playwright 假定位打真實幾何,含拒絕權限分支,以及**定位在清泉崗跑道旁必須命中民航局紅區
並顯示 30 萬–150 萬罰則**——這是雙來源判定最重要的驗收點)。另有 a11y(axe wcag2a/2aa/21a/21aa,淺色與深色各一,critical/serious 零容忍)、
官方場域下拉的鍵盤路徑(Tab 到得了 + 方向鍵選得到),以及 375/820px 的水平溢出保護。
另有 `npm run test:e2e:pwa` 離線驗證:
連網首載 → 斷網 → reload,app shell 與官方資料橫幅必須照常渲染(需連網與完整 build,手動選跑)。

## 致謝與資料來源

- 交通部民用航空局:遙控無人機管理資訊系統
- 臺中市政府交通局:遙控無人機公告(當期版次見 `public/data/zones-manifest.json`)
- 交通部民用航空局:無人機空域圖資(`dronegis.caa.gov.tw` 公開 ArcGIS 服務)
- 內政部國土測繪中心:鄉鎮市區界線(TWD97 經緯度,政府資料開放授權第 1 版)
- 底圖:[OpenFreeMap](https://openfreemap.org/) / [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
- 地圖引擎:[MapLibre GL JS](https://maplibre.org/)

## 外部地點搜尋的發布條件

Nominatim 公開服務的每秒最多 1 次是整個應用所有使用者合計，不是每個瀏覽器各 1 次。前端序列排程與 1100ms 起始間隔只限制同一頁面，不能保證正式站的總流量合規。發布前須重新確認政策、實際流量與供應商適用性，選擇合適供應商，或由既有可控服務實施全應用限速與快取。本次未新增後端。保留可辨識的 Referer 與 OpenStreetMap 署名，且只在使用者提交或重試時搜尋，不做 autocomplete。

搜尋供應商設定在 `public/search-provider.json`，格式為 `{ "url": "https://供應商/search" }`；供應商須相容 Nominatim 的查詢參數與 `jsonv2` 結果。託管端可獨立更新此檔，無須重新編譯 bundle。每次外部提交都以 `no-store` 重新讀取，且 service worker 不預快取；HTTPS 跨來源供應商須允許瀏覽器 CORS。設定缺失、停用或無效時只停用外部搜尋，本地搜尋仍可使用。

成功的外部結果只保留於頁面記憶體，最多 50 筆、每筆 5 分鐘，key 包含供應商與查詢；取消與失敗不快取。每次請求的 10 秒期限包含排隊、讀取設定與解析回應。CI 的外部搜尋一律 route/mock，不呼叫公開 API。
