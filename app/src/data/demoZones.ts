// ⚠️ 本檔由 scripts/extract-legacy-content.mjs 自 legacy js/data.js 機械抽取產生,請勿手改。
// 重生方式(於 app/ 目錄):node scripts/extract-legacy-content.mjs
// 42 筆課堂教學 demo 場域 —— 非官方禁限飛區資料,不得在 UI 上呈現為正式圖層。
// 官方 515 處正式資料由 pipeline 產出的 no-fly-zones.geojson 提供(Phase A7/Track B)。
import type { DemoZone } from "../types.ts";

/** 資料出處標記:demo(課堂示意),對應 metadata.demoDataNotice 的免責描述。 */
export const DEMO_ZONES_PROVENANCE = "demo" as const;

export const demoZones: DemoZone[] = [
  {
    "id": "zone-001",
    "name": "清泉崗機場周邊示意帶",
    "district": "沙鹿區",
    "zoneType": "機場周邊",
    "riskLevel": "極高",
    "reason": "可能涉及機場周邊空域與航機起降安全。",
    "suggestedAction": "飛行前務必查詢民航局官方圖資與臺中市公告。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-002",
    "name": "臺中車站周邊人流區",
    "district": "中區",
    "zoneType": "車站",
    "riskLevel": "高",
    "reason": "人流密集且鄰近鐵路、道路與建築物。",
    "suggestedAction": "不建議在站區周邊起降，先確認場站與市府公告。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-003",
    "name": "高鐵臺中站交通節點",
    "district": "烏日區",
    "zoneType": "車站",
    "riskLevel": "高",
    "reason": "高鐵、臺鐵、道路與人潮集中。",
    "suggestedAction": "改選遠離交通設施的空曠場地並查詢官方資料。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-004",
    "name": "臺中市政府周邊示意區",
    "district": "西屯區",
    "zoneType": "政府機關",
    "riskLevel": "高",
    "reason": "政府機關、道路與商辦密集，管理限制較多。",
    "suggestedAction": "確認市府公告與場地管理規範。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-005",
    "name": "臺中公園遊客密集區",
    "district": "北區",
    "zoneType": "公園",
    "riskLevel": "中",
    "reason": "休閒人潮與樹木、建物障礙較多。",
    "suggestedAction": "避開人群並確認公園管理規定。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-006",
    "name": "逢甲商圈夜間人潮區",
    "district": "西屯區",
    "zoneType": "人群聚集區",
    "riskLevel": "極高",
    "reason": "夜間人群、招牌與建築物密集。",
    "suggestedAction": "不建議飛行，若有活動需求需先確認申請與管制。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-007",
    "name": "臺中國家歌劇院活動場域",
    "district": "西屯區",
    "zoneType": "活動場館",
    "riskLevel": "高",
    "reason": "活動人潮、道路與建築物周邊風險高。",
    "suggestedAction": "查詢活動公告與場館規範。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-008",
    "name": "洲際棒球場賽事周邊",
    "district": "北屯區",
    "zoneType": "活動場館",
    "riskLevel": "高",
    "reason": "賽事期間人群聚集且可能有臨時管制。",
    "suggestedAction": "避開活動期間，查詢市府與場館公告。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-009",
    "name": "一中商圈示意區",
    "district": "北區",
    "zoneType": "人群聚集區",
    "riskLevel": "高",
    "reason": "人潮、招牌與道路密集。",
    "suggestedAction": "不建議在人潮時段飛行。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-010",
    "name": "東海大學校園周邊",
    "district": "西屯區",
    "zoneType": "學校",
    "riskLevel": "中",
    "reason": "校園人員、建築與活動管理需求。",
    "suggestedAction": "需取得場地管理單位同意並確認官方圖資。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-011",
    "name": "中興大學校園周邊",
    "district": "南區",
    "zoneType": "學校",
    "riskLevel": "中",
    "reason": "校園活動、建物與人員通行。",
    "suggestedAction": "課堂或研究用途需先完成校內程序。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-012",
    "name": "臺中榮總醫療區",
    "district": "西屯區",
    "zoneType": "醫院",
    "riskLevel": "高",
    "reason": "醫療院所重視安寧、隱私與緊急通行。",
    "suggestedAction": "不建議飛行，必要時須取得管理單位許可。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-013",
    "name": "中國醫藥大學附設醫院周邊",
    "district": "北區",
    "zoneType": "醫院",
    "riskLevel": "高",
    "reason": "醫療人流、救護車動線與隱私風險。",
    "suggestedAction": "避免起降與低空靠近。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-014",
    "name": "國道一號臺中交流道示意區",
    "district": "西屯區",
    "zoneType": "高速公路",
    "riskLevel": "高",
    "reason": "高速車流旁飛行可能造成重大交通風險。",
    "suggestedAction": "保持足夠距離並改選空曠地點。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-015",
    "name": "國道三號霧峰系統周邊",
    "district": "霧峰區",
    "zoneType": "高速公路",
    "riskLevel": "高",
    "reason": "交流道與高架道路結構複雜。",
    "suggestedAction": "避免靠近道路、高架與車流。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-016",
    "name": "臺鐵豐原車站周邊",
    "district": "豐原區",
    "zoneType": "鐵路",
    "riskLevel": "高",
    "reason": "鐵路、道路與商業活動交疊。",
    "suggestedAction": "查詢場域限制並遠離軌道設施。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-017",
    "name": "臺鐵大甲車站周邊",
    "district": "大甲區",
    "zoneType": "鐵路",
    "riskLevel": "中",
    "reason": "車站與道路周邊人流與設施較多。",
    "suggestedAction": "改選遠離鐵路的開放空間。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-018",
    "name": "臺中捷運文心森林公園站周邊",
    "district": "南屯區",
    "zoneType": "鐵路",
    "riskLevel": "高",
    "reason": "捷運高架、道路與公園人潮交會。",
    "suggestedAction": "避免靠近軌道與高架道路。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-019",
    "name": "文心森林公園開放草地",
    "district": "南屯區",
    "zoneType": "公園",
    "riskLevel": "中",
    "reason": "看似空曠但常有人潮、活動與樹木。",
    "suggestedAction": "避開人群並確認公園與市府規範。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-020",
    "name": "秋紅谷周邊示意區",
    "district": "西屯區",
    "zoneType": "公園",
    "riskLevel": "中",
    "reason": "商辦、道路與遊客密集。",
    "suggestedAction": "不以景觀空曠作為可飛依據，仍需官方查詢。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-021",
    "name": "大里運動公園周邊",
    "district": "大里區",
    "zoneType": "公園",
    "riskLevel": "中",
    "reason": "運動人群與球場照明設施。",
    "suggestedAction": "避開運動時段與人群。",
    "needOfficialCheck": false
  },
  {
    "id": "zone-022",
    "name": "太平買菸場文化園區周邊",
    "district": "太平區",
    "zoneType": "活動場館",
    "riskLevel": "中",
    "reason": "活動與建物障礙風險。",
    "suggestedAction": "確認活動公告與場館管理規定。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-023",
    "name": "梧棲漁港觀光人潮區",
    "district": "梧棲區",
    "zoneType": "人群聚集區",
    "riskLevel": "高",
    "reason": "觀光人潮、港區設施與風力變化。",
    "suggestedAction": "避開人群並確認港區管理限制。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-024",
    "name": "清水高美濕地遊客區",
    "district": "清水區",
    "zoneType": "公園",
    "riskLevel": "高",
    "reason": "遊客、自然保護、強風與環境敏感。",
    "suggestedAction": "查詢主管機關與市府公告，不建議自行判斷。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-025",
    "name": "后里花博園區活動場域",
    "district": "后里區",
    "zoneType": "活動場館",
    "riskLevel": "高",
    "reason": "展演活動、人潮與臨時管制可能變動。",
    "suggestedAction": "活動日前查詢場館及市府公告。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-026",
    "name": "麗寶樂園周邊示意區",
    "district": "后里區",
    "zoneType": "活動場館",
    "riskLevel": "高",
    "reason": "遊樂設施、遊客與停車車流密集。",
    "suggestedAction": "需確認園區管理與空域限制。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-027",
    "name": "潭子科技廠辦周邊",
    "district": "潭子區",
    "zoneType": "政府機關",
    "riskLevel": "中",
    "reason": "廠辦、道路與私有場域管理需求。",
    "suggestedAction": "取得場域同意並避開道路與人群。",
    "needOfficialCheck": false
  },
  {
    "id": "zone-028",
    "name": "豐原廟東商圈示意區",
    "district": "豐原區",
    "zoneType": "人群聚集區",
    "riskLevel": "高",
    "reason": "巷弄、招牌與人流密集。",
    "suggestedAction": "不建議飛行，必要時需先確認管制。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-029",
    "name": "大甲鎮瀾宮周邊活動區",
    "district": "大甲區",
    "zoneType": "人群聚集區",
    "riskLevel": "極高",
    "reason": "宗教活動與人潮可能非常密集。",
    "suggestedAction": "活動期間不建議飛行，需查詢官方公告。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-030",
    "name": "烏日展覽館周邊",
    "district": "烏日區",
    "zoneType": "活動場館",
    "riskLevel": "高",
    "reason": "展覽期間車流、人潮與臨時管制。",
    "suggestedAction": "查詢展館活動公告與市府管制。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-031",
    "name": "臺中港區示意區",
    "district": "梧棲區",
    "zoneType": "政府機關",
    "riskLevel": "高",
    "reason": "港區設施、貨運車流與安全管理需求。",
    "suggestedAction": "不得自行判斷，需確認港區與官方限制。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-032",
    "name": "沙鹿靜宜大學周邊",
    "district": "沙鹿區",
    "zoneType": "學校",
    "riskLevel": "中",
    "reason": "校園、宿舍、道路與人員通行。",
    "suggestedAction": "先確認校方同意與官方圖資。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-033",
    "name": "臺中教育大學校園周邊",
    "district": "西區",
    "zoneType": "學校",
    "riskLevel": "中",
    "reason": "市區校園周邊建築與道路密集。",
    "suggestedAction": "避開上下課人潮並查詢場域限制。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-034",
    "name": "草悟道週末活動帶",
    "district": "西區",
    "zoneType": "人群聚集區",
    "riskLevel": "高",
    "reason": "活動、街道、人群與樹木障礙密集。",
    "suggestedAction": "活動期間不建議飛行。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-035",
    "name": "北屯兒童公園周邊",
    "district": "北屯區",
    "zoneType": "公園",
    "riskLevel": "中",
    "reason": "兒童與家庭人潮，低空飛行風險較高。",
    "suggestedAction": "避開人群，確認公園管理規定。",
    "needOfficialCheck": false
  },
  {
    "id": "zone-036",
    "name": "南區學府路商圈周邊",
    "district": "南區",
    "zoneType": "人群聚集區",
    "riskLevel": "中",
    "reason": "商店、道路與學生人潮交會。",
    "suggestedAction": "避免人潮時段與低空靠近建築。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-037",
    "name": "東區大魯閣周邊示意區",
    "district": "東區",
    "zoneType": "活動場館",
    "riskLevel": "中",
    "reason": "商場、車流與人潮集中。",
    "suggestedAction": "查詢場館規範並避開人群。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-038",
    "name": "南屯精密園區道路帶",
    "district": "南屯區",
    "zoneType": "高速公路",
    "riskLevel": "中",
    "reason": "工業道路與車流多，障礙物較複雜。",
    "suggestedAction": "保持距離並確認起降點安全。",
    "needOfficialCheck": false
  },
  {
    "id": "zone-039",
    "name": "和平山區觀光步道",
    "district": "和平區",
    "zoneType": "公園",
    "riskLevel": "中",
    "reason": "山區風場、地形遮蔽與救援難度較高。",
    "suggestedAction": "確認天氣、禁限區與緊急降落點。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-040",
    "name": "谷關溫泉街周邊",
    "district": "和平區",
    "zoneType": "人群聚集區",
    "riskLevel": "中",
    "reason": "道路狹窄、遊客與山谷風影響。",
    "suggestedAction": "避免低空穿越街區與人群。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-041",
    "name": "霧峰亞洲大學周邊",
    "district": "霧峰區",
    "zoneType": "學校",
    "riskLevel": "中",
    "reason": "校園與觀光人潮，建物與道路相鄰。",
    "suggestedAction": "取得校方同意並查詢官方圖資。",
    "needOfficialCheck": true
  },
  {
    "id": "zone-042",
    "name": "大里仁化工業區周邊",
    "district": "大里區",
    "zoneType": "政府機關",
    "riskLevel": "中",
    "reason": "廠房、車流與私有場域較多。",
    "suggestedAction": "確認場域管理、道路距離與緊急降落點。",
    "needOfficialCheck": false
  }
];
