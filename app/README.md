# 臺中無人機飛行指南與風險檢查工具(2026 重建版)

這是一個純前端教學專題,主題為「臺中無人機飛行前風險檢查與地圖查詢工具」。它的目的不是鼓勵飛行、
也不替使用者判定合法性,而是把飛行前常見的法規提醒、官方禁限飛區資料、GPS 即時比對、checklist、
情境評估與安全知識整理成一個可互動的教學 dashboard。

本工具僅供飛行前自我檢查與教學展示,**不代表正式核准**;實際飛行前仍應查詢交通部民航局遙控無人機
管理資訊系統與臺中市政府最新公告。全站文案刻意避免「可以飛」「合法」等准駁用語。

> 本專案是對舊版(見專案根目錄 `index.html`/`css`/`js`,純 HTML/CSS/JS、零依賴)的重建。
> 舊站保留作為歷史對照,本目錄(`app/`)是目前實際維護與部署的版本。

## 這次重建做了什麼

舊站的核心痛點是地圖:手刻 SVG 地圖引擎(自製投影數學、縮放錨點、拖曳鉗制),以及地圖上呈現的
20 個風險標記與「43,737 個座標密度熱區」其實都是示意/推估資料,不是官方逐筆核准的禁限飛區座標。

重建做了兩件事:

1. **換掉地圖引擎**:改用 [MapLibre GL JS](https://maplibre.org/)(向量圖磚地圖)+
   [OpenFreeMap](https://openfreemap.org/)(免金鑰、無用量限制的免費底圖),砍掉全部手刻投影/
   縮放/拖曳邏輯,新增 GPS 即時定位判定、鍵盤可操作地圖、地點搜尋、3D 地形、PWA 離線支援。
2. **換掉資料**:寫了一套 Python pipeline(見 `../pipeline/`),直接解析臺中市政府公告的官方
   PDF(222 頁主文件 + 303 頁補充座標表),產出真正的 **515 處禁限飛區官方座標**(512 個
   GeoJSON 圖徵,4 項因官方原始資料本身未提供環與項次的對應關係而合併為 1 組聯合圖徵),取代
   舊站的示意資料。詳見〈資料溯源〉一節。

技術棧從「零依賴純 HTML/CSS/JS」改為 Vite + TypeScript(strict)+ MapLibre GL,但**架構決策
維持靜態站**——不上後端、不上資料庫、不做使用者帳號系統。产品本質是「查詢 + 檢查工具」,不需要
伺服器端狀態,靜態部署+官方資料定期更新的 pipeline 已經足夠,沒有理由為了跟風而引入不需要的
後端複雜度。

## 快速開始

> 不熟悉指令列、只是想開網站看看的話,直接雙擊專案根目錄的 `打開新版網站.bat`
> 即可,詳見根目錄的 [`如何開啟網站.md`](../如何開啟網站.md)。以下是給會用終端機的人看的指令版本。

```bash
cd app
npm install
npm run dev        # 開發伺服器,預設 http://localhost:5173
npm run build       # 型別檢查 + production build,輸出到 dist/
npm run preview     # 本機預覽 build 後的 dist/(PWA service worker 只在這裡啟用,dev 模式不啟用)
npm run test        # Vitest,294 個單元測試
npm run coverage    # 同上 + v8 覆蓋率報表(coverage/index.html)
npm run test:e2e    # Playwright E2E,18 個瀏覽器流程測試(自動啟動 dev server :5190,外部網路全 mock)
npm run test:e2e:pwa # PWA 離線驗證(需連網;先 build 再以 preview :4190 執行,手動選跑)
npm run typecheck   # tsc --noEmit(strict 模式)
npm run lint        # ESLint(typescript-eslint,涵蓋 src/tests/e2e)
```

沒有任何步驟需要後端、資料庫或帳號登入。`npm run build` 產出的 `dist/` 是完整靜態站,可直接
上傳到任何靜態託管服務。

## 架構

```text
app/
├── index.html            # 唯一頁面,所有區塊的殼
├── src/
│   ├── main.ts            # 薄編排層:讀 DOM → 呼叫下面的純函式 → 寫 DOM,不含業務邏輯
│   ├── core/               # 與 DOM/MapLibre 無關的純函式(最好測、最少變動)
│   │   ├── rules.ts         # 風險分數引擎
│   │   ├── utils.ts         # 搜尋/排序/分頁/CSV/localStorage 等工具
│   │   ├── geo.ts           # GPS 判定:point-in-polygon 比對(@turf/boolean-point-in-polygon)
│   │   ├── dom.ts           # 極薄的 DOM 讀寫 helper
│   │   ├── store.ts         # 應用程式狀態初始化與 localStorage 持久化
│   │   └── sortHelpers.ts
│   ├── data/                # 內容資料 + zod schema(runtime 驗證)
│   │   ├── content.ts        # 法規/checklist/情境/測驗/metadata(自 legacy data.js 抽出)
│   │   ├── demoZones.ts      # 42 筆教學示意場域(非官方資料,UI 上有明確標示)
│   │   ├── schema.ts         # zod schema:內容資料 + 官方 GeoJSON 格式契約
│   │   └── loader.ts         # fetch + zod 驗證的 GeoJSON 載入器
│   ├── sections/            # 11 個非地圖功能區塊,每個都是「build*() 純函式 + 薄 DOM wrapper」
│   ├── map/                 # MapLibre GL 相關
│   │   ├── engine.ts          # 地圖初始化(底圖、控制項)
│   │   ├── layers/            # districts(29區)/markers(20標記)/officialZones(515處)/gpsMarker/terrain
│   │   ├── interactions.ts    # 點擊/hover/選取邏輯(可用假 Map 物件單元測試)
│   │   ├── enlarge.ts         # 地圖放大燈箱:狀態機/aria 對話框語意/Tab 焦點鎖定(jsdom 可測)
│   │   ├── views.ts           # 預設視角與 bounds 計算(純函式,不碰 MapLibre)
│   │   ├── panel.ts           # 側欄/GPS結果/搜尋結果的 HTML 產生(純函式)
│   │   ├── mapState.ts        # 地圖狀態的 localStorage 持久化(v2 格式)
│   │   ├── geolocate.ts       # Geolocation API 的 Promise 包裝
│   │   └── search.ts          # 地點搜尋:本地地標/行政區優先,fallback Nominatim(A10)
│   ├── charts/renderers.ts  # 原生 SVG/CSS 圖表(無圖表函式庫)
│   └── styles/               # tokens.css(色彩/字體變數)+ base.css(其餘樣式)
├── public/
│   ├── data/                 # 靜態資料檔(districts/no-fly-zones/risk-points.geojson + zones-manifest.json 交付紀錄:版次/sha256,由 officialZones.test.ts 驗證)
│   └── icons/                 # PWA manifest 圖示(192/512,scripts/generate-pwa-icons.mjs 產出)
├── scripts/                  # 一次性資料轉換腳本(從 legacy 抽取內容、合併風險標記座標、產生 PWA 圖示等)
├── vite.config.ts            # vite-plugin-pwa 設定(A12)+ vitest 設定(jsdom/測試圍欄/覆蓋率)
├── playwright.config.ts      # E2E 主設定(dev server :5190,外部網路全 mock)
├── playwright.pwa.config.ts  # PWA 離線驗證獨立設定(build + preview :4190,真網路,手動選跑)
├── e2e/                      # Playwright E2E:9 個 spec(smoke/風險表單/測驗/清單/資料表/主題/放大燈箱/搜尋/GPS/離線)
└── tests/                    # Vitest,294 個單元測試
```

**設計原則**:每個 UI 區塊都拆成「純函式產生 HTML 字串(可測)」+「薄包裝寫入 DOM」,取代舊站
`app.js`(2,117 行)全部邏輯攪在一起、直接操作 DOM 的寫法。地圖互動邏輯(選取/hover/click)用
假 `maplibregl.Map` 物件做單元測試,不需要真的啟動 WebGL。

## 資料溯源

| 圖層 | 檔案 | 來源 | 狀態 |
|---|---|---|---|
| 29 行政區界線 | `public/data/districts.geojson` | 內政部國土測繪中心鄉鎮市區界線 SHP,`pipeline/simplify_districts.py` 簡化 85% 頂點 | 官方資料 |
| 515 處禁限飛區 | `public/data/no-fly-zones.geojson` | 臺中市政府交通局「遙控無人機公告」PDF(115 年度第 1 次修正,2026-06-24 生效),`pipeline/` 全套腳本解析 | **官方資料**(非樣本) |
| 20 個區域風險標記 | `public/data/risk-points.geojson` | 沿用 legacy 的分類與說明文字,座標改為真實經緯度(原本是 SVG 畫布像素座標) | 教學示意 |
| 42 筆「臺中風險場域」demo 資料 | `src/data/demoZones.ts` | legacy 課堂專題資料,供風險檢查器與資料表示範 | 教學示意,非官方清單 |

**515 處禁限飛區是本次重建最重要的資料工程**:交通部民航局本身沒有開放這份資料的下載管道,
臺中市政府是用 PDF 公告。`pipeline/` 底下的腳本鏈(`fetch.py` → `parse_main.py` +
`parse_overflow.py` → `assemble.py` → `validate.py` → `simplify.py`)直接解析這份 222 頁
主文件 + 303 頁補充座標表的官方 PDF,把度分秒座標換算成十進位度、組裝成合法多邊形、跑過
515 筆硬性斷言(項次 1–515 不重不漏、bbox 檢查、多邊形有效性)後才輸出給前端消費。過程中
遇到的資料怪癖(部分秒數標記為 60 需進位、一組 48 個不相連環的高速公路範圍官方本身未提供
與項次的對應而合併為單一聯合圖徵、少數頁面文字重複毀損)都記錄在 pipeline 的處理腳本與
`pipeline/data/processed/*/VERIFICATION.md` 裡。

**GPS 查詢的比對邏輯只針對這 515 處市府公告範圍**,**不含機場周邊、限航空域及其他中央主管機關
公告區域**——這點在查詢結果與地圖橫幅上都會明確標示,避免使用者誤以為「沒命中=可以飛」。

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
  沒有做成完整的離線地圖包(原計畫的 PMTiles 方案)——理由與細節見
  `docs/ACCEPTANCE.md` A12 節。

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
- **不用 git**:此次重建過程刻意不使用版本控制(專案擁有者決定),改以帶日期後綴的完整資料夾
  快照取代版本歷史。
- **Workbox runtime caching 而非 PMTiles 離線包**:第三方底圖圖磚用機會性快取換取「不用自建
  區域圖磚封裝 pipeline」的簡單性,細節見〈v1.1 效果升級〉。

## 已知限制(誠實聲明)

- 515 處官方資料**不含**民航局管轄之禁航區、限航區及機場/飛行場四周範圍——這塊民航局沒有提供
  開放資料,全站文案與 GPS 查詢結果都會明確聲明這個缺口,不會讓「沒命中官方 515 處」被誤讀成
  「這裡可以飛」。
- 20 個風險標記與 42 筆「臺中風險場域」demo 資料是教學示意,不是官方逐筆核准清單,UI 上有明確
  區隔(`sample`/`demo` 標記)。
- GPS 與地圖點擊查詢的結果只是「是否落在市府公告範圍內」的事實比對,不構成飛行許可或合法性
  結論,系統不會、也不應該輸出「可以飛」「合法」這類准駁用語。
- `pipeline/data/processed/*/VERIFICATION.md` 的官方地圖人工比對抽樣尚有部分待補(其餘已用
  Twinkle Hub MCP 的 `dronegis_check_point`——鏡射 `dronegis.caa.gov.tw` 官方圖資——交叉驗證
  過,結果吻合)。

## 資料更新

官方公告每 6 個月可能更新一次。要重新產出資料:

```bash
cd pipeline
python -m venv .venv && .venv/Scripts/activate  # 或 source .venv/bin/activate
pip install -r requirements.txt
python fetch.py            # 下載最新公告 PDF,記錄 SHA256
python parse_main.py       # 解析主文件座標
python parse_overflow.py   # 解析補充座標表
python assemble.py         # 組裝 GeoJSON + 座標帳本
python validate.py         # 515 筆硬斷言 + 產生 VERIFICATION.md
python simplify.py         # 簡化座標,輸出到 app/public/data/no-fly-zones.geojson
```

前端不需要改任何程式碼——`no-fly-zones.geojson` 的 schema 契約(`app/src/data/schema.ts`)
從一開始就是為了讓 pipeline 產出直接替換而設計的。

## 部署

`npm run build` 產出的 `app/dist/` 是完整靜態站,可直接拖拉上傳到 Netlify、Cloudflare Pages
或任何靜態託管服務,不需要 CI/CD、不需要 git 整合、不需要伺服器端設定。

## 測試

**294 個 Vitest 單元測試**涵蓋:風險分數引擎與工具函式的保真測試(與 legacy 逐位元比對)、11 個 UI
區塊的渲染邏輯、官方 GeoJSON 的 zod schema 與硬斷言(seq 覆蓋、bbox、環閉合)、地圖互動邏輯
(假 Map 物件)、GPS point-in-polygon 比對(用真實 512 筆官方資料驗證,含凹多邊形與
MultiPolygon 邊界案例)、Geolocation 錯誤處理、地點搜尋(本地比對 + mock Nominatim)、
3D 地形參數與條件邏輯、DOM/localStorage/資料載入 helper、圖層註冊契約(promoteId/色票/疊放順序)、
地圖放大燈箱(aria 對話框語意 + Tab 焦點循環)。`npm run coverage` 可產出 v8 覆蓋率報表
(src 語句覆蓋約 95%;`main.ts` bootstrap 由 E2E 覆蓋,不計入單元覆蓋率)。

**18 個 Playwright E2E 測試**(`npm run test:e2e`,約 35 秒)在真 Chromium 中驗證整條使用者
流程:smoke(外部底圖全 mock 下 shell 完整渲染且零 console error)、風險檢查表單、測驗評分、
檢查清單跨 reload 持久化、資料表分頁/排序/搜尋、主題切換持久化、地圖放大燈箱(對話框語意 +
焦點鎖定)、地點搜尋(本地優先,以請求計數證明不打 Nominatim;fallback 一律 mock)、GPS 判定
(Playwright 假定位打真實幾何,含拒絕權限分支)。另有 `npm run test:e2e:pwa` 離線驗證:
連網首載 → 斷網 → reload,app shell 與官方資料橫幅必須照常渲染(需連網與完整 build,手動選跑)。

## 致謝與資料來源

- 交通部民用航空局:遙控無人機管理資訊系統
- 臺中市政府交通局:遙控無人機公告(115 年度第 1 次修正,1150624 生效)
- 內政部國土測繪中心:鄉鎮市區界線(TWD97 經緯度,政府資料開放授權第 1 版)
- 底圖:[OpenFreeMap](https://openfreemap.org/) / [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
- 地圖引擎:[MapLibre GL JS](https://maplibre.org/)
