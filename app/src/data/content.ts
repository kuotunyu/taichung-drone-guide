// ⚠️ 本檔由 scripts/extract-legacy-content.mjs 自 legacy js/data.js 機械抽取產生,請勿手改。
// 重生方式(於 app/ 目錄):node scripts/extract-legacy-content.mjs
// 內容修正:flightScenarios 不含 legacy 過時欄位 riskScore(舊站 UI 未使用;
// 風險分數一律由 core/rules.ts 即時計算)。
import type {
  AppMetadata,
  ChecklistItem,
  DroneRule,
  DroneType,
  FlightScenario,
  MapRiskLegendEntry,
  OfficialTimelineEntry,
  QuizQuestion,
} from "../types.ts";

export const metadata: AppMetadata = {
  "projectTitle": "臺中無人機飛行指南與風險檢查工具",
  "version": "1.0.0",
  "updatedAt": "2026-06-29",
  "disclaimer": "本工具僅供飛行前自我檢查與教學展示，不代表正式核准；實際飛行前仍應查詢交通部民航局遙控無人機管理資訊系統與臺中市政府最新公告。",
  "demoDataNotice": "臺中風險場域為可替換 demo data，並非真實完整禁航區、限制區或即時公告。",
  "officialSnapshot": {
    "jurisdiction": "臺中市",
    "versionLabel": "115 年度第 1 次修正公告",
    "mapMonth": "2026 年 6 月",
    "announcedAt": "2026-06-15",
    "effectiveAt": "2026-06-24",
    "lastModifiedAt": "2026-06-24 08:40:00",
    "officialZoneCount": 515,
    "updateCycle": "配合民航局圖資更新週期，每 6 個月更新 1 次",
    "sourceTitle": "臺中市政府交通局：遙控無人機公告(1150624生效)",
    "sourceUrl": "https://www.traffic.taichung.gov.tw/form/index-1.asp?Parser=2%2C7%2C523%2C52%2C%2C%2C6769",
    "officialMapUrl": "https://drone.caa.gov.tw/",
    "note": "本地圖為課堂專題的區域級風險提示，不是完整禁限區座標與不代表准駁結論。正式飛行前仍應查詢民航局系統與臺中市最新公告。"
  },
  "sources": [
    {
      "name": "交通部民用航空局：遙控無人機管理資訊系統",
      "url": "https://drone.caa.gov.tw/",
      "note": "飛行活動、圖資查詢與管理資訊請以官方系統為準。"
    },
    {
      "name": "交通部民用航空局：一般民眾遙控無人機常見問題",
      "url": "https://www.caa.gov.tw/Article.aspx?a=2425&lang=1",
      "note": "註冊、操作證與民眾常見問題請以最新公告為準。"
    },
    {
      "name": "交通部民用航空局：遙控無人機操作規範",
      "url": "https://www.caa.gov.tw/Article.aspx?a=2430&lang=1",
      "note": "高度、距離、人群、夜間與活動限制請以官方規範為準。"
    },
    {
      "name": "臺中市政府交通局：遙控無人機禁飛場域查詢",
      "url": "https://www.traffic.taichung.gov.tw/form/index.asp?Parser=2%2C7%2C523%2C52",
      "note": "臺中市禁飛或限制場域請以市府查詢頁與公告為準。"
    },
    {
      "name": "臺中市政府交通局：遙控無人機公告(1150624生效)",
      "url": "https://www.traffic.taichung.gov.tw/form/index-1.asp?Parser=2%2C7%2C523%2C52%2C%2C%2C6769",
      "note": "115 年第一次修正公告於 2026-06-15 發布、2026-06-24 生效；市府頁面列示修正後本市禁限區共 515 處。"
    },
    {
      "name": "內政部國土測繪中心：鄉鎮市區界線(TWD97經緯度)",
      "url": "https://data.gov.tw/dataset/7441",
      "note": "臺中市 29 個行政區邊界底圖依 1140318 SHP 資料離線轉製。"
    },
    {
      "name": "臺中市政府相關公告資料",
      "url": "https://www.taichung.gov.tw/",
      "note": "活動、管制與臨時公告請查詢最新市府資訊。"
    }
  ],
  "riskLevels": [
    "低",
    "中",
    "高",
    "極高"
  ]
};

export const districts: string[] = [
  "中區",
  "東區",
  "南區",
  "西區",
  "北區",
  "西屯區",
  "南屯區",
  "北屯區",
  "豐原區",
  "大里區",
  "太平區",
  "清水區",
  "沙鹿區",
  "梧棲區",
  "大雅區",
  "神岡區",
  "大肚區",
  "龍井區",
  "大甲區",
  "外埔區",
  "大安區",
  "烏日區",
  "潭子區",
  "后里區",
  "石岡區",
  "東勢區",
  "新社區",
  "霧峰區",
  "和平區"
];

export const officialTimeline: OfficialTimelineEntry[] = [
  {
    "date": "2025-12-16",
    "title": "114 年第二次修正發布",
    "detail": "上一輪臺中市遙控無人機公告發布。"
  },
  {
    "date": "2025-12-23",
    "title": "114 年第二次修正生效",
    "detail": "官方頁面作為本次 115 年修正的前一版時間基準。"
  },
  {
    "date": "2026-06-15",
    "title": "115 年第一次修正發布",
    "detail": "臺中市政府發布 115 年度第 1 次修正公告。"
  },
  {
    "date": "2026-06-24",
    "title": "115 年第一次修正生效",
    "detail": "2026 年 6 月版本生效；市府頁面載明禁限區共 515 處。"
  },
  {
    "date": "2026-06-24 08:40",
    "title": "市府頁面最後異動",
    "detail": "本專題地圖與時間軸依此公告頁面摘要整理。"
  }
];

export const mapRiskLegend: MapRiskLegendEntry[] = [
  {
    "level": "極高",
    "label": "務必查詢 / 不建議自行判斷",
    "color": "#d94b2b"
  },
  {
    "level": "高",
    "label": "需查官方圖資與場域管理",
    "color": "#c98205"
  },
  {
    "level": "中",
    "label": "需做現地風險檢查",
    "color": "#347f70"
  }
];

export const purposes: string[] = [
  "休閒空拍",
  "課堂專題",
  "商業攝影",
  "活動拍攝",
  "農業巡檢",
  "建築巡檢",
  "災害勘查",
  "社群內容"
];

export const droneRules: DroneRule[] = [
  {
    "id": "rule-registration-250",
    "title": "250g 以上機體可能需要註冊",
    "category": "註冊",
    "summary": "重量達 250g 以上時，飛行前應確認是否需完成註冊。",
    "detail": "民眾使用遙控無人機前，應依民航局最新規範確認機體重量、用途與註冊要求。課堂展示資料不取代官方判定。",
    "riskLevel": "中",
    "sourceName": "交通部民用航空局：遙控無人機管理資訊系統",
    "sourceNote": "請以官方系統與最新公告為準。"
  },
  {
    "id": "rule-license-2kg",
    "title": "2kg 以上機體可能需要操作證",
    "category": "操作證",
    "summary": "較重機體失控風險較高，操作前需特別確認操作資格。",
    "detail": "2kg 以上機體通常涉及更高操作要求。若為專業、法人或特定活動用途，更應先查詢民航局規範。",
    "riskLevel": "高",
    "sourceName": "交通部民用航空局：一般民眾遙控無人機常見問題",
    "sourceNote": "實際資格與申請條件以官方資料為準。"
  },
  {
    "id": "rule-height-400ft",
    "title": "400 呎約 120 公尺高度提醒",
    "category": "高度限制",
    "summary": "高度越高，越可能影響空域安全與目視操作能力。",
    "detail": "本工具以 60 公尺與 120 公尺作為風險提示門檻；超過 120 公尺會被判定為高風險提醒。",
    "riskLevel": "高",
    "sourceName": "交通部民用航空局：遙控無人機操作規範",
    "sourceNote": "高度限制與例外情形請查詢最新操作規範。"
  },
  {
    "id": "rule-distance-30m",
    "title": "遠離道路、鐵路、捷運與障礙物",
    "category": "距離限制",
    "summary": "靠近交通設施、建築物或障礙物時，風險會快速升高。",
    "detail": "道路、鐵路、捷運、高架道路、建築物與障礙物周邊需要更保守的安全距離與現場風險評估。",
    "riskLevel": "高",
    "sourceName": "交通部民用航空局：遙控無人機操作規範",
    "sourceNote": "距離規範與限制請以官方規範為準。"
  },
  {
    "id": "rule-night",
    "title": "夜間飛行風險較高",
    "category": "夜間飛行",
    "summary": "夜間會降低目視辨識、距離判斷與避障能力。",
    "detail": "夜間飛行應先確認規範、場域限制、燈號、觀察員與緊急處置能力。本工具會加入風險分數。",
    "riskLevel": "高",
    "sourceName": "交通部民用航空局：遙控無人機操作規範",
    "sourceNote": "夜間或特殊操作限制請查詢官方規範。"
  },
  {
    "id": "rule-crowd",
    "title": "避免靠近人群或活動會場",
    "category": "人群",
    "summary": "人群上方或周邊飛行會增加墜落、碰撞與隱私風險。",
    "detail": "活動拍攝、商圈、人潮聚集處、學校活動或大型會場周邊，都應先確認是否有管制與申請需求。",
    "riskLevel": "極高",
    "sourceName": "交通部民用航空局：遙控無人機操作規範",
    "sourceNote": "人群、活動與管制條件請以官方公告為準。"
  },
  {
    "id": "rule-airport",
    "title": "機場或飛行場周邊需官方圖資確認",
    "category": "申請",
    "summary": "靠近機場或飛行場時，不應只靠個人判斷。",
    "detail": "清泉崗機場與相關空域周邊必須優先查詢官方圖資與公告；本工具僅能提示風險。",
    "riskLevel": "極高",
    "sourceName": "交通部民用航空局：遙控無人機管理資訊系統",
    "sourceNote": "請使用官方圖資與申請系統確認。"
  },
  {
    "id": "rule-taichung-zones",
    "title": "臺中禁飛或限制場域需查詢官方系統",
    "category": "申請",
    "summary": "市府公告可能因活動、場館或安全需求而變動。",
    "detail": "臺中市政府交通局提供禁飛場域查詢。飛行前應查詢最新公告，不應以 demo data 作為准駁依據。",
    "riskLevel": "極高",
    "sourceName": "臺中市政府交通局：遙控無人機禁飛場域查詢",
    "sourceNote": "臺中市場域資料以官方查詢頁為準。"
  },
  {
    "id": "rule-insurance",
    "title": "活動或專業用途應確認保險需求",
    "category": "保險",
    "summary": "專業操作、活動拍攝或法人用途可能涉及保險與責任。",
    "detail": "保險不是降低現場危害的唯一手段，但能協助釐清事故責任與風險承擔。",
    "riskLevel": "中",
    "sourceName": "交通部民用航空局：一般民眾遙控無人機常見問題",
    "sourceNote": "保險與責任要求請依活動條件與官方規範確認。"
  },
  {
    "id": "rule-organization",
    "title": "法人、學校、政府機關用途需更完整流程",
    "category": "申請",
    "summary": "非個人休閒用途通常需要更完整的事前確認。",
    "detail": "課堂、公司、學校或政府機關任務應保留申請、核准、操作人員與飛行紀錄。",
    "riskLevel": "高",
    "sourceName": "交通部民用航空局：遙控無人機管理資訊系統",
    "sourceNote": "法人與特定用途規範請以官方系統為準。"
  },
  {
    "id": "rule-privacy",
    "title": "空拍也要注意隱私與肖像",
    "category": "人群",
    "summary": "靠近住宅、校園、醫療院所或人群時應避免侵犯隱私。",
    "detail": "即使場域風險較低，拍攝內容仍可能涉及個資、肖像、場館管理與民事責任。",
    "riskLevel": "中",
    "sourceName": "臺中市政府相關公告資料",
    "sourceNote": "場館管理與隱私規範請以現場公告及法令為準。"
  },
  {
    "id": "rule-weather",
    "title": "風速、降雨與能見度會影響安全",
    "category": "高度限制",
    "summary": "天氣不佳時，低高度也可能不適合飛行。",
    "detail": "風切、陣風、雨霧、低雲與高溫都可能影響電池與姿態穩定，飛行前應保守評估。",
    "riskLevel": "中",
    "sourceName": "交通部民用航空局：遙控無人機操作規範",
    "sourceNote": "天氣與目視條件應納入操作前檢查。"
  },
  {
    "id": "rule-emergency",
    "title": "飛行前需規劃返航與緊急降落點",
    "category": "距離限制",
    "summary": "沒有備援降落點會讓小故障變成高風險事件。",
    "detail": "起飛前應確認返航高度、失聯處置、低電量策略、緊急降落點與現場溝通方式。",
    "riskLevel": "高",
    "sourceName": "交通部民用航空局：遙控無人機操作規範",
    "sourceNote": "緊急處置仍須符合現場安全與法規要求。"
  },
  {
    "id": "rule-record",
    "title": "保留飛行紀錄有助於安全管理",
    "category": "保險",
    "summary": "飛行紀錄可協助課堂報告、風險改善與責任釐清。",
    "detail": "建議記錄日期、地點、目的、操作人、重量、高度、風險檢查結果與異常事件。",
    "riskLevel": "低",
    "sourceName": "臺中市政府相關公告資料",
    "sourceNote": "紀錄格式可依任務與單位要求調整。"
  }
];

export const checklistItems: ChecklistItem[] = [
  {
    "id": "check-001",
    "category": "法規",
    "item": "已查詢民航局遙控無人機管理資訊系統圖資。",
    "required": true,
    "riskIfMissing": "可能忽略禁限區或申請需求。"
  },
  {
    "id": "check-002",
    "category": "法規",
    "item": "已查詢臺中市政府最新禁飛或限制場域公告。",
    "required": true,
    "riskIfMissing": "可能忽略地方公告或臨時管制。"
  },
  {
    "id": "check-003",
    "category": "法規",
    "item": "已確認機體重量是否涉及註冊提醒。",
    "required": true,
    "riskIfMissing": "可能忽略 250g 以上機體要求。"
  },
  {
    "id": "check-004",
    "category": "法規",
    "item": "已確認操作人是否可能需要操作證。",
    "required": true,
    "riskIfMissing": "較重機體或專業用途可能資格不足。"
  },
  {
    "id": "check-005",
    "category": "法規",
    "item": "活動、商業或法人用途已確認申請與保險需求。",
    "required": false,
    "riskIfMissing": "責任與活動管制可能不完整。"
  },
  {
    "id": "check-006",
    "category": "機體",
    "item": "螺旋槳無裂痕、變形或鬆動。",
    "required": true,
    "riskIfMissing": "可能造成震動、失控或墜落。"
  },
  {
    "id": "check-007",
    "category": "機體",
    "item": "雲台、相機與感測器表面清潔。",
    "required": false,
    "riskIfMissing": "可能影響避障、定位或影像品質。"
  },
  {
    "id": "check-008",
    "category": "機體",
    "item": "韌體、遙控器與 App 狀態已確認。",
    "required": false,
    "riskIfMissing": "可能出現相容性或功能異常。"
  },
  {
    "id": "check-009",
    "category": "機體",
    "item": "返航高度與失聯動作已設定。",
    "required": true,
    "riskIfMissing": "失聯或低電量時可能撞擊障礙物。"
  },
  {
    "id": "check-010",
    "category": "電池",
    "item": "飛行電池電量充足且外觀無膨脹。",
    "required": true,
    "riskIfMissing": "可能發生低電量返航或電池故障。"
  },
  {
    "id": "check-011",
    "category": "電池",
    "item": "遙控器與行動裝置電量充足。",
    "required": true,
    "riskIfMissing": "可能中斷操作或監看。"
  },
  {
    "id": "check-012",
    "category": "電池",
    "item": "已準備備用電池並確認安全收納。",
    "required": false,
    "riskIfMissing": "任務時間不足或收納風險增加。"
  },
  {
    "id": "check-013",
    "category": "電池",
    "item": "低電量返航門檻已確認。",
    "required": true,
    "riskIfMissing": "可能來不及返航或緊急降落。"
  },
  {
    "id": "check-014",
    "category": "天氣",
    "item": "已確認風速、陣風與降雨機率。",
    "required": true,
    "riskIfMissing": "強風或雨勢可能造成失控。"
  },
  {
    "id": "check-015",
    "category": "天氣",
    "item": "能見度足以維持目視飛行。",
    "required": true,
    "riskIfMissing": "可能無法判斷姿態、距離與障礙物。"
  },
  {
    "id": "check-016",
    "category": "天氣",
    "item": "已評估高溫、低溫對電池的影響。",
    "required": false,
    "riskIfMissing": "續航與電壓穩定度可能下降。"
  },
  {
    "id": "check-017",
    "category": "天氣",
    "item": "山區、港區或河岸風場已保守評估。",
    "required": false,
    "riskIfMissing": "局部風切可能高於預期。"
  },
  {
    "id": "check-018",
    "category": "場地",
    "item": "起降點遠離人群、道路與建築物。",
    "required": true,
    "riskIfMissing": "起降階段最容易發生碰撞。"
  },
  {
    "id": "check-019",
    "category": "場地",
    "item": "已確認附近無機場、飛行場或限制空域疑慮。",
    "required": true,
    "riskIfMissing": "可能涉及高風險空域。"
  },
  {
    "id": "check-020",
    "category": "場地",
    "item": "已標示緊急降落點與備援路線。",
    "required": true,
    "riskIfMissing": "異常時缺少安全處置空間。"
  },
  {
    "id": "check-021",
    "category": "場地",
    "item": "已確認無高壓線、樹木、天橋或大型招牌。",
    "required": true,
    "riskIfMissing": "可能發生避障失效或撞擊。"
  },
  {
    "id": "check-022",
    "category": "場地",
    "item": "已取得場地管理者同意或確認開放規定。",
    "required": false,
    "riskIfMissing": "可能違反場館、校園或園區規範。"
  },
  {
    "id": "check-023",
    "category": "人員",
    "item": "操作人已熟悉返航、暫停與緊急降落流程。",
    "required": true,
    "riskIfMissing": "臨場反應可能不足。"
  },
  {
    "id": "check-024",
    "category": "人員",
    "item": "需要時已安排觀察員協助注意人群與障礙物。",
    "required": false,
    "riskIfMissing": "操作人可能無法同時監看所有方向。"
  },
  {
    "id": "check-025",
    "category": "人員",
    "item": "已向同行人員說明安全範圍與禁止靠近區。",
    "required": false,
    "riskIfMissing": "旁觀者可能進入起降區。"
  },
  {
    "id": "check-026",
    "category": "人員",
    "item": "已確認操作人身心狀態適合飛行。",
    "required": true,
    "riskIfMissing": "疲勞或分心會增加誤操作風險。"
  },
  {
    "id": "check-027",
    "category": "飛行中",
    "item": "全程維持目視範圍與保守速度。",
    "required": true,
    "riskIfMissing": "可能無法即時避開障礙或航線衝突。"
  },
  {
    "id": "check-028",
    "category": "飛行中",
    "item": "不飛越人群、車流或活動會場。",
    "required": true,
    "riskIfMissing": "墜落時可能造成重大傷害或事故。"
  },
  {
    "id": "check-029",
    "category": "飛行中",
    "item": "持續監看電量、風速與訊號品質。",
    "required": true,
    "riskIfMissing": "異常可能未被及時發現。"
  },
  {
    "id": "check-030",
    "category": "飛行中",
    "item": "若有人群靠近起降點，立即暫停或降落。",
    "required": true,
    "riskIfMissing": "起降區安全距離不足。"
  },
  {
    "id": "check-031",
    "category": "飛行後",
    "item": "已安全關機並檢查機體與電池狀態。",
    "required": true,
    "riskIfMissing": "可能忽略損傷或電池異常。"
  },
  {
    "id": "check-032",
    "category": "飛行後",
    "item": "已記錄飛行時間、地點、目的與異常事件。",
    "required": false,
    "riskIfMissing": "缺少後續檢討與責任紀錄。"
  },
  {
    "id": "check-033",
    "category": "飛行後",
    "item": "已整理影像並檢查是否涉及隱私或敏感場域。",
    "required": false,
    "riskIfMissing": "可能產生隱私、肖像或管理爭議。"
  },
  {
    "id": "check-034",
    "category": "飛行後",
    "item": "已將電池降至適合保存的狀態。",
    "required": false,
    "riskIfMissing": "長期保存可能影響電池壽命與安全。"
  }
];

export const droneTypes: DroneType[] = [
  {
    "id": "type-under-249",
    "name": "249g 以下休閒機",
    "minWeight": 0,
    "maxWeight": 249,
    "registrationHint": "通常風險較低，但仍須查詢禁限區與場地規範。",
    "licenseHint": "通常不以重量觸發操作證提醒，仍需看用途與最新規範。",
    "riskNote": "重量低不代表可以忽略人群、道路、機場或活動場域風險。"
  },
  {
    "id": "type-250-2kg",
    "name": "250g 以上 2kg 以下",
    "minWeight": 250,
    "maxWeight": 1999,
    "registrationHint": "可能需要註冊，飛行前應查詢官方系統。",
    "licenseHint": "操作證需求需依用途、場域與最新規範確認。",
    "riskNote": "對人群、道路與建築物仍應採取保守距離。"
  },
  {
    "id": "type-2kg-15kg",
    "name": "2kg 以上 15kg 以下",
    "minWeight": 2000,
    "maxWeight": 14999,
    "registrationHint": "應高度注意註冊與機體管理要求。",
    "licenseHint": "可能需要操作證或更完整操作資格確認。",
    "riskNote": "重量提高會增加墜落能量與第三人風險。"
  },
  {
    "id": "type-over-15kg",
    "name": "15kg 以上",
    "minWeight": 15000,
    "maxWeight": null,
    "registrationHint": "屬高風險重量級距，務必先確認官方要求。",
    "licenseHint": "可能涉及更嚴格資格、檢驗、申請或作業規範。",
    "riskNote": "不適合以一般休閒飛行心態處理，應採任務級風險管理。"
  },
  {
    "id": "type-organization",
    "name": "法人或學校使用",
    "minWeight": 0,
    "maxWeight": null,
    "registrationHint": "即使重量較低，也應建立單位內部審查與紀錄流程。",
    "licenseHint": "需依任務、操作人、場域與最新規範確認資格。",
    "riskNote": "專題、研究、商業或公務用途應保留檢查表、核准與飛行紀錄。"
  }
];

export const flightScenarios: FlightScenario[] = [
  {
    "id": "scenario-001",
    "title": "東海大學課堂空拍練習",
    "district": "西屯區",
    "purpose": "課堂專題",
    "altitude": 35,
    "droneWeight": 249,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": true,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "先取得場地同意並避開校園人潮。"
  },
  {
    "id": "scenario-002",
    "title": "逢甲夜市宣傳短片",
    "district": "西屯區",
    "purpose": "商業攝影",
    "altitude": 45,
    "droneWeight": 900,
    "isNight": true,
    "nearCrowd": true,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "不建議飛行，可能需要申請並查詢公告。"
  },
  {
    "id": "scenario-003",
    "title": "清水海岸日落空拍",
    "district": "清水區",
    "purpose": "休閒空拍",
    "altitude": 80,
    "droneWeight": 249,
    "isNight": false,
    "nearCrowd": true,
    "nearBuilding": false,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "避開遊客並評估海風與官方限制。"
  },
  {
    "id": "scenario-004",
    "title": "梧棲港區形象影片",
    "district": "梧棲區",
    "purpose": "商業攝影",
    "altitude": 70,
    "droneWeight": 1800,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "需確認港區管理與官方圖資。"
  },
  {
    "id": "scenario-005",
    "title": "后里農地巡檢",
    "district": "后里區",
    "purpose": "農業巡檢",
    "altitude": 50,
    "droneWeight": 1200,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": false,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "仍需查詢官方圖資並確認鄰近道路距離。"
  },
  {
    "id": "scenario-006",
    "title": "大甲宗教活動紀錄",
    "district": "大甲區",
    "purpose": "活動拍攝",
    "altitude": 40,
    "droneWeight": 249,
    "isNight": false,
    "nearCrowd": true,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "活動人潮下不建議飛行，需查詢管制與申請。"
  },
  {
    "id": "scenario-007",
    "title": "烏日展覽開幕紀錄",
    "district": "烏日區",
    "purpose": "活動拍攝",
    "altitude": 55,
    "droneWeight": 950,
    "isNight": false,
    "nearCrowd": true,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "不建議自行飛行，需活動與官方程序。"
  },
  {
    "id": "scenario-008",
    "title": "和平山谷景觀空拍",
    "district": "和平區",
    "purpose": "休閒空拍",
    "altitude": 110,
    "droneWeight": 249,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": false,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "注意山區風場與返航高度，先查詢圖資。"
  },
  {
    "id": "scenario-009",
    "title": "北屯建案外觀紀錄",
    "district": "北屯區",
    "purpose": "建築巡檢",
    "altitude": 65,
    "droneWeight": 2100,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "可能需要操作資格與場域申請。"
  },
  {
    "id": "scenario-010",
    "title": "臺中車站周邊縮時",
    "district": "中區",
    "purpose": "商業攝影",
    "altitude": 60,
    "droneWeight": 800,
    "isNight": false,
    "nearCrowd": true,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "交通節點與人流密集，不建議飛行。"
  },
  {
    "id": "scenario-011",
    "title": "大里運動公園隊伍紀錄",
    "district": "大里區",
    "purpose": "活動拍攝",
    "altitude": 30,
    "droneWeight": 249,
    "isNight": false,
    "nearCrowd": true,
    "nearBuilding": false,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "避開活動人群並確認場地同意。"
  },
  {
    "id": "scenario-012",
    "title": "霧峰校園導覽影片",
    "district": "霧峰區",
    "purpose": "課堂專題",
    "altitude": 45,
    "droneWeight": 600,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": true,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "需校方同意並保持建物安全距離。"
  },
  {
    "id": "scenario-013",
    "title": "沙鹿機場方向測試飛行",
    "district": "沙鹿區",
    "purpose": "休閒空拍",
    "altitude": 40,
    "droneWeight": 249,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": false,
    "nearRoad": false,
    "nearAirport": true,
    "suggestion": "可能靠近機場或飛行場，必須查詢官方圖資。"
  },
  {
    "id": "scenario-014",
    "title": "南屯道路車流空拍",
    "district": "南屯區",
    "purpose": "商業攝影",
    "altitude": 70,
    "droneWeight": 1300,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "道路與建築風險高，需改設安全動線。"
  },
  {
    "id": "scenario-015",
    "title": "豐原鐵道周邊紀錄",
    "district": "豐原區",
    "purpose": "社群內容",
    "altitude": 45,
    "droneWeight": 500,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": false,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "靠近鐵路或道路須保持距離並查詢限制。"
  },
  {
    "id": "scenario-016",
    "title": "太平工地進度巡檢",
    "district": "太平區",
    "purpose": "建築巡檢",
    "altitude": 85,
    "droneWeight": 2500,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": true,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "需確認操作資格、工地同意與緊急降落點。"
  },
  {
    "id": "scenario-017",
    "title": "北區商圈夜間空景",
    "district": "北區",
    "purpose": "社群內容",
    "altitude": 35,
    "droneWeight": 249,
    "isNight": true,
    "nearCrowd": true,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "夜間與人潮風險高，不建議飛行。"
  },
  {
    "id": "scenario-018",
    "title": "西區草悟道活動紀錄",
    "district": "西區",
    "purpose": "活動拍攝",
    "altitude": 50,
    "droneWeight": 700,
    "isNight": false,
    "nearCrowd": true,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "活動場域需查詢申請與市府公告。"
  },
  {
    "id": "scenario-019",
    "title": "潭子廠房屋頂檢查",
    "district": "潭子區",
    "purpose": "建築巡檢",
    "altitude": 40,
    "droneWeight": 1600,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": true,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "確認場域同意與障礙物距離。"
  },
  {
    "id": "scenario-020",
    "title": "南區校園畢業活動",
    "district": "南區",
    "purpose": "活動拍攝",
    "altitude": 45,
    "droneWeight": 249,
    "isNight": false,
    "nearCrowd": true,
    "nearBuilding": true,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "校園活動人群風險高，需先申請與管控。"
  },
  {
    "id": "scenario-021",
    "title": "清水農田灌溉巡檢",
    "district": "清水區",
    "purpose": "農業巡檢",
    "altitude": 55,
    "droneWeight": 900,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": false,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "風險較低但仍需查詢官方圖資。"
  },
  {
    "id": "scenario-022",
    "title": "臺中市府周邊形象照",
    "district": "西屯區",
    "purpose": "商業攝影",
    "altitude": 50,
    "droneWeight": 1200,
    "isNight": false,
    "nearCrowd": true,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "政府機關與道路周邊需查詢公告，不建議自行判斷。"
  },
  {
    "id": "scenario-023",
    "title": "梧棲港夜間碼頭紀錄",
    "district": "梧棲區",
    "purpose": "商業攝影",
    "altitude": 65,
    "droneWeight": 2200,
    "isNight": true,
    "nearCrowd": false,
    "nearBuilding": true,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "夜間、港區與重量級距風險高，需正式程序。"
  },
  {
    "id": "scenario-024",
    "title": "后里花卉空拍練習",
    "district": "后里區",
    "purpose": "休閒空拍",
    "altitude": 30,
    "droneWeight": 249,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": false,
    "nearRoad": false,
    "nearAirport": false,
    "suggestion": "風險較低但仍要確認是否為活動或限制場域。"
  },
  {
    "id": "scenario-025",
    "title": "和平災後道路勘查",
    "district": "和平區",
    "purpose": "災害勘查",
    "altitude": 90,
    "droneWeight": 1800,
    "isNight": false,
    "nearCrowd": false,
    "nearBuilding": false,
    "nearRoad": true,
    "nearAirport": false,
    "suggestion": "靠近道路與山區環境，需任務級安全規劃。"
  }
];

export const quizQuestions: QuizQuestion[] = [
  {
    "id": "quiz-001",
    "question": "250g 以上遙控無人機飛行前，最保守的做法是什麼？",
    "options": [
      "查詢官方系統並確認註冊需求",
      "只要飛低一點就不用管",
      "只在假日起飛即可"
    ],
    "answerIndex": 0,
    "explanation": "重量達 250g 以上時，應以民航局官方系統與最新公告確認註冊及相關要求。"
  },
  {
    "id": "quiz-002",
    "question": "2kg 以上機體為什麼需要更謹慎？",
    "options": [
      "墜落能量與第三人風險較高",
      "因為電池一定比較便宜",
      "因為不會受風影響"
    ],
    "answerIndex": 0,
    "explanation": "重量提高會增加墜落傷害與操作責任，可能涉及操作證或更完整程序。"
  },
  {
    "id": "quiz-003",
    "question": "為什麼飛行高度超過 120 公尺會被本工具列為高風險？",
    "options": [
      "可能影響空域安全與目視操作能力",
      "因為畫面一定不好看",
      "因為無人機會自動關機"
    ],
    "answerIndex": 0,
    "explanation": "高度越高越需要重視空域、目視距離、返航高度與法規限制。"
  },
  {
    "id": "quiz-004",
    "question": "靠近人群時最主要的風險是什麼？",
    "options": [
      "墜落或碰撞可能造成第三人傷害",
      "GPS 一定會消失",
      "照片一定會過曝"
    ],
    "answerIndex": 0,
    "explanation": "人群上方或周邊飛行會放大事故後果，也可能涉及活動管制與隱私問題。"
  },
  {
    "id": "quiz-005",
    "question": "飛行前為什麼需要查詢官方圖資？",
    "options": [
      "確認禁限區、機場周邊與最新公告",
      "用來美化照片",
      "只為了知道天氣"
    ],
    "answerIndex": 0,
    "explanation": "官方圖資與公告才是判斷限制區、申請需求與最新狀態的重要依據。"
  },
  {
    "id": "quiz-006",
    "question": "夜間飛行為什麼會提高風險？",
    "options": [
      "目視辨識、距離判斷與避障能力下降",
      "電池一定會充更快",
      "人群一定比較少所以安全"
    ],
    "answerIndex": 0,
    "explanation": "夜間不代表安全，辨識能力下降會增加誤判與碰撞風險。"
  },
  {
    "id": "quiz-007",
    "question": "靠近道路、鐵路或捷運時應採取什麼態度？",
    "options": [
      "保持保守距離並查詢限制",
      "車流越多越適合拍攝",
      "只要飛在路邊就不算風險"
    ],
    "answerIndex": 0,
    "explanation": "交通設施附近若發生墜落或干擾，後果可能嚴重，應保守處理。"
  },
  {
    "id": "quiz-008",
    "question": "課堂專題或學校用途飛行，以下哪項最適合？",
    "options": [
      "保留檢查表、場地同意與飛行紀錄",
      "只要老師知道就不需檢查",
      "交給同學輪流試飛即可"
    ],
    "answerIndex": 0,
    "explanation": "法人或學校用途應建立明確流程，方便安全管理與責任釐清。"
  },
  {
    "id": "quiz-009",
    "question": "本工具的風險分數代表什麼？",
    "options": [
      "教學用自我檢查提示，不代表正式核准",
      "分數低就一定合法",
      "分數高就一定違法"
    ],
    "answerIndex": 0,
    "explanation": "本工具只做風險提示，不能取代官方申請、公告或現場管理單位決定。"
  },
  {
    "id": "quiz-010",
    "question": "飛行前 checklist 的主要價值是什麼？",
    "options": [
      "把法規、設備、天氣、場地與人員風險資料化",
      "讓飛行速度變快",
      "取代官方查詢"
    ],
    "answerIndex": 0,
    "explanation": "Checklist 可建立可重複的安全流程，但不能取代官方資料與專業判斷。"
  }
];
