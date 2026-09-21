export interface RuleReference {
  ruleId: string;
  url: string;
  sourceTitle: string;
  checkedAt: string;
  locator: string;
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
    sourceTitle: "交通部民用航空局：第99條之15 賠償責任及管轄篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十五；管理規則釋疑問題五",
  },
  {
    ruleId: "rule-organization",
    url: "https://www.caa.gov.tw/Article.aspx?a=2425&lang=1",
    sourceTitle: "交通部民用航空局：第99條之10 註冊與操作證篇",
    checkedAt: "2026-09-21",
    locator: "第九十九條之十；管理規則釋疑問題三",
  },
];
