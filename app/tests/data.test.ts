// A3 內容資料驗證:筆數斷言 + zod schema 全量 parse + 與 legacy fixture 交叉比對。
import { describe, expect, it } from "vitest";
import {
  checklistItems,
  districts,
  droneRules,
  droneTypes,
  flightScenarios,
  metadata,
  purposes,
  quizQuestions,
} from "../src/data/content.ts";
import { DEMO_ZONES_PROVENANCE, demoZones } from "../src/data/demoZones.ts";
import {
  appMetadataSchema,
  checklistItemSchema,
  demoZoneSchema,
  droneRuleSchema,
  droneTypeSchema,
  flightScenarioSchema,
  officialZoneCollectionSchema,
  quizQuestionSchema,
} from "../src/data/schema.ts";
import fixtureJson from "./fixtures/legacy-rules.fixture.json";

const fixture = fixtureJson as unknown as {
  data: {
    taichungRiskZones: unknown[];
    droneTypes: unknown[];
    flightScenarios: Record<string, unknown>[];
  };
};

describe("內容資料筆數(runtime 為準)", () => {
  it("districts 29 / purposes 8", () => {
    expect(districts).toHaveLength(29);
    expect(purposes).toHaveLength(8);
  });

  it("droneRules 14(注意:早期稽核誤記 13,以 runtime 計數為準)", () => {
    expect(droneRules).toHaveLength(14);
  });

  it("checklist 34 / droneTypes 5 / scenarios 25 / quiz 10 / demoZones 42", () => {
    expect(checklistItems).toHaveLength(34);
    expect(droneTypes).toHaveLength(5);
    expect(flightScenarios).toHaveLength(25);
    expect(quizQuestions).toHaveLength(10);
    expect(demoZones).toHaveLength(42);
  });
});

describe("zod schema 全量驗證", () => {
  it("metadata 通過;officialSnapshot 不得再帶任何版次資訊", () => {
    const parsed = appMetadataSchema.parse(metadata);
    expect(parsed.officialSnapshot.jurisdiction).toBe("臺中市");
    expect(parsed.officialSnapshot.officialMapUrl).toContain("drone.caa.gov.tw");
    expect(parsed.sources.length).toBeGreaterThanOrEqual(6);
    // 版次、處數、公告日期一律來自 zones-manifest.json;留在 content.ts 就會在換期時
    // 與畫面上其他來源打架(接手前 515 被寫死在十餘處,官方早已改成 517)。
    const snapshotKeys = Object.keys(parsed.officialSnapshot).sort();
    expect(snapshotKeys).toEqual(["jurisdiction", "note", "officialMapUrl"]);
    const serialized = JSON.stringify(metadata);
    expect(serialized).not.toMatch(/年度第\s*\d+\s*次修正/);
    expect(serialized).not.toMatch(/officialZoneCount/);
  });

  it("droneRules / checklistItems / droneTypes / scenarios / quiz / demoZones 全部通過", () => {
    for (const rule of droneRules) droneRuleSchema.parse(rule);
    for (const item of checklistItems) checklistItemSchema.parse(item);
    for (const type of droneTypes) droneTypeSchema.parse(type);
    for (const scenario of flightScenarios) flightScenarioSchema.parse(scenario);
    for (const question of quizQuestions) quizQuestionSchema.parse(question);
    for (const zone of demoZones) demoZoneSchema.parse(zone);
  });

  it("quiz answerIndex 全部落在 options 範圍內(schema refine 生效檢查)", () => {
    const bad = { ...quizQuestions[0], answerIndex: 99 };
    expect(() => quizQuestionSchema.parse(bad)).toThrow();
  });
});

describe("與 legacy fixture 交叉比對(抽取零轉寫誤差)", () => {
  it("demoZones 與 fixture 內的 taichungRiskZones 完全一致", () => {
    expect(demoZones).toEqual(fixture.data.taichungRiskZones);
  });

  it("droneTypes 與 fixture 完全一致", () => {
    expect(droneTypes).toEqual(fixture.data.droneTypes);
  });

  it("flightScenarios 與 fixture 一致(唯一差異:已移除過時 riskScore 欄位)", () => {
    const fixtureWithoutStale = fixture.data.flightScenarios.map((scenario) => {
      const { riskScore, ...rest } = scenario;
      void riskScore;
      return rest;
    });
    expect(flightScenarios).toEqual(fixtureWithoutStale);
    expect(flightScenarios.every((s) => !("riskScore" in s))).toBe(true);
  });

  it("demo 資料標示存在", () => {
    expect(DEMO_ZONES_PROVENANCE).toBe("demo");
    expect(metadata.demoDataNotice).toContain("demo");
  });
});

describe("OfficialZone GeoJSON schema(pipeline 輸出合約)", () => {
  const validCollection = {
    type: "FeatureCollection",
    metadata: {
      schemaVersion: "1",
      jurisdiction: "臺中市",
      announcementVersion: "115-1",
      announcedAt: "2026-06-15",
      effectiveAt: "2026-06-24",
      sourceUrl: "https://www.traffic.taichung.gov.tw/form/index-1.asp?Parser=2,7,523,52,,,6769",
      generatedAt: "2026-07-03T00:00:00Z",
      zoneCount: 1,
      featureCount: 1,
      groupedSeqs: [] as number[][],
      sample: true,
      coverageNote: "僅含市府公告場域;不含禁航區/限航區/機場四周",
    },
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [120.62, 24.26],
              [120.63, 24.26],
              [120.63, 24.27],
              [120.62, 24.26],
            ],
          ],
        },
        properties: {
          seqs: [1],
          id: "中1",
          name: "測試場域",
          district: "沙鹿區",
          districts: ["沙鹿區"],
          restriction: "prohibited",
          restrictionText: "本區禁止遙控無人機飛航活動。",
          altitudeLimitFt: null,
          coordSource: "inline",
          degenerate: false,
          vertexCount: 4,
        },
      },
    ],
  };

  it("合法 collection 通過", () => {
    expect(() => officialZoneCollectionSchema.parse(validCollection)).not.toThrow();
  });

  it("座標超出臺中 bbox 被拒(防座標系統誤判)", () => {
    const bad = structuredClone(validCollection);
    bad.features[0]!.geometry.coordinates[0]![0] = [1204002.64, 242351.24]; // DMS 誤當十進位度
    expect(() => officialZoneCollectionSchema.parse(bad)).toThrow(/bbox/);
  });

  it("環未閉合被拒", () => {
    const bad = structuredClone(validCollection);
    bad.features[0]!.geometry.coordinates[0] = [
      [120.62, 24.26],
      [120.63, 24.26],
      [120.63, 24.27],
      [120.64, 24.28],
    ];
    expect(() => officialZoneCollectionSchema.parse(bad)).toThrow(/閉合/);
  });

  it("features 數與 featureCount 不符被拒;seqs 覆蓋不完整或重複被拒", () => {
    const wrongCount = structuredClone(validCollection);
    wrongCount.metadata.featureCount = 2;
    expect(() => officialZoneCollectionSchema.parse(wrongCount)).toThrow(/featureCount/);

    const missingSeq = structuredClone(validCollection);
    missingSeq.metadata.zoneCount = 2; // 只有 seq 1,漏 seq 2
    expect(() => officialZoneCollectionSchema.parse(missingSeq)).toThrow(/不重不漏/);

    const dupSeq = structuredClone(validCollection);
    dupSeq.metadata.zoneCount = 2;
    dupSeq.metadata.featureCount = 2;
    dupSeq.features.push(structuredClone(dupSeq.features[0]!)); // seq 1 重複
    expect(() => officialZoneCollectionSchema.parse(dupSeq)).toThrow(/不重不漏/);
  });

  it("聯合幾何(seqs=[6,7,8,9])模型可通過", () => {
    const grouped = structuredClone(validCollection);
    grouped.metadata.zoneCount = 4;
    grouped.metadata.groupedSeqs = [[1, 2, 3, 4]];
    grouped.features[0]!.properties.seqs = [1, 2, 3, 4];
    expect(() => officialZoneCollectionSchema.parse(grouped)).not.toThrow();
  });
});
