export interface RuleReference {
  ruleId: string;
  url: string;
  sourceTitle: string;
  checkedAt: string;
  locator: string;
  kind?: "legal" | "guidance";
  applicability?: string;
  summary?: string;
}

export const ruleReferences: RuleReference[] = [
  {
    ruleId: "rule-registration-250",
    url: "https://www.caa.gov.tw/Article.aspx?a=3820&lang=1",
    sourceTitle: "交通部民用航空局：遙控無人機註冊業務",
    checkedAt: "2026-09-21",
    locator: "二、註冊規定",
  },
  {
    ruleId: "rule-license-2kg",
    url: "https://www.caa.gov.tw/Article.aspx?a=2425&lang=1",
    sourceTitle: "交通部民用航空局：第99條之10 註冊與操作證篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十；不同重量遙控無人機之管理內容",
  },
  {
    ruleId: "rule-height-400ft",
    url: "https://www.caa.gov.tw/Article.aspx?a=2430&lang=1",
    sourceTitle: "交通部民用航空局：第99條之14 操作規範篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十四第一項第一款；管理規則釋疑問題二",
  },
  {
    ruleId: "rule-distance-30m",
    url: "https://www.caa.gov.tw/Article.aspx?a=2430&lang=1",
    sourceTitle: "交通部民用航空局：第99條之14 操作規範篇",
    checkedAt: "2026-09-21",
    locator: "管理規則釋疑問題一第1點、問題十四",
  },
  {
    ruleId: "rule-night",
    url: "https://www.caa.gov.tw/Article.aspx?a=2430&lang=1",
    sourceTitle: "交通部民用航空局：第99條之14 操作規範篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十四第一項第六款、第二項及第三項",
  },
  {
    ruleId: "rule-crowd",
    url: "https://www.caa.gov.tw/Article.aspx?a=2430&lang=1",
    sourceTitle: "交通部民用航空局：第99條之14 操作規範篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十四第一項第五款、第二項及第三項",
  },
  {
    ruleId: "rule-airport",
    url: "https://www.caa.gov.tw/Article.aspx?a=2429&lang=1",
    sourceTitle: "交通部民用航空局：第99條之13 活動區域篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十三第一項及第三項；管理規則釋疑問題二、三",
  },
  {
    ruleId: "rule-taichung-zones",
    url: "https://www.traffic.taichung.gov.tw/form/index.asp?Parser=2%2C7%2C523%2C52",
    sourceTitle: "臺中市政府交通局：遙控無人機禁飛場域查詢",
    checkedAt: "2026-09-21",
    locator: "公告清單（1150624、1150724生效）",
  },
  {
    ruleId: "rule-insurance",
    url: "https://www.caa.gov.tw/Article.aspx?a=2431&lang=1",
    sourceTitle: "交通部民用航空局：第99條之15 保險篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十五第3項；說明二；釋疑問題五",
    kind: "legal",
    applicability: "政府機關（構）、學校或法人從事第九十九條之十四第3項核准的排除操作限制活動。",
    summary: "從事該類活動前應依規定投保責任保險。",
  },
  {
    ruleId: "rule-organization",
    url: "https://www.caa.gov.tw/Article.aspx?a=2425&lang=1",
    sourceTitle: "交通部民用航空局：第99條之10 註冊與操作證篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十；管理規則釋疑問題三",
  },
  {
    ruleId: "rule-record",
    url: "https://motclaw.motc.gov.tw/webMotcLaw2018/Law/Info?LawID=J0167004",
    sourceTitle: "交通部法規即時檢索：遙控無人機管理規則",
    checkedAt: "2026-09-21",
    locator: "113年11月14日修正版本第35條",
    kind: "legal",
    applicability: "政府機關（構）、學校或法人依規定保存飛航活動資料。",
    summary: "第35條規定的二年保存義務有特定適用主體。",
  },
  {
    ruleId: "rule-privacy",
    url: "https://www.caa.gov.tw/FileAtt.ashx?lang=1&id=27463",
    sourceTitle: "交通部民用航空局：AC 107-008 遙控無人機飛航安全指引附錄",
    checkedAt: "2026-09-21",
    locator: "附錄第4章（五），印刷頁19（PDF第21頁）",
    kind: "guidance",
    applicability: "蒐集或處理任務資料的遙控無人機作業安全建議。",
    summary: "規劃隱私保護、限制任務資料存取，並減少蒐集不必要的個人資料。",
  },
  {
    ruleId: "rule-weather",
    url: "https://www.caa.gov.tw/FileAtt.ashx?lang=1&id=27463",
    sourceTitle: "交通部民用航空局：AC 107-008 遙控無人機飛航安全指引附錄",
    checkedAt: "2026-09-21",
    locator: "附錄第1章建議措施（三），印刷頁5（PDF第7頁）",
    kind: "guidance",
    applicability: "飛航前評估及天候不利時的操作安全建議。",
    summary: "評估風、雨、溫度等因素對性能與安全的影響，不設定通用風速門檻。",
  },
  {
    ruleId: "rule-emergency",
    url: "https://www.caa.gov.tw/FileAtt.ashx?lang=1&id=27463",
    sourceTitle: "交通部民用航空局：AC 107-008 遙控無人機飛航安全指引附錄",
    checkedAt: "2026-09-21",
    locator: "附錄第3章（四），印刷頁16（PDF第18頁）",
    kind: "guidance",
    applicability: "操作人員的飛航前規劃及緊急程序演練建議。",
    summary: "辨識異常並熟悉電力、旋翼、動力及控制鏈路故障的應變程序。",
  },
];
