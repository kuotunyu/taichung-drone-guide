// zod runtime 驗證 schema:
// 1) 內容資料(content.ts / demoZones.ts)—— 防止重生腳本或上游變動悄悄改壞形狀。
// 2) OfficialZone GeoJSON —— 前端載入層(A7 loader)與 Track B pipeline 共用的
//    輸出合約(PROJECT_RECOVERY_PLAN §3.4,已歸檔為 docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md)。pipeline validate.py 另有更嚴的資料級斷言;
//    此處是「進得了前端」的最低門檻。
import { z } from "zod";

// ---- 內容資料 ----

export const sourceRefSchema = z.object({
  name: z.string().min(1),
  url: z.string().url(),
  note: z.string(),
});

// 版次相關欄位已移出:改由 zones-manifest.json 於執行期提供(見 data/manifest.ts)。
// 保留在此的只有與公告期別無關的靜態說明。
export const officialSnapshotSchema = z.object({
  jurisdiction: z.string(),
  officialMapUrl: z.string().url(),
  note: z.string(),
});

export const appMetadataSchema = z.object({
  projectTitle: z.string().min(1),
  version: z.string(),
  updatedAt: z.string(),
  disclaimer: z.string().min(1),
  demoDataNotice: z.string().min(1),
  officialSnapshot: officialSnapshotSchema,
  sources: z.array(sourceRefSchema).min(1),
  riskLevels: z.array(z.string()),
});

export const riskLevelLabelSchema = z.enum(["低", "中", "高", "極高"]);

export const droneRuleSchema = z.object({
  id: z.string().regex(/^rule-/),
  title: z.string().min(1),
  category: z.string().min(1),
  summary: z.string().min(1),
  detail: z.string().min(1),
  riskLevel: riskLevelLabelSchema,
  sourceName: z.string().min(1),
  sourceNote: z.string(),
});

export const checklistItemSchema = z.object({
  id: z.string().regex(/^check-\d{3}$/),
  category: z.string().min(1),
  item: z.string().min(1),
  required: z.boolean(),
  riskIfMissing: z.string().min(1),
});

export const droneTypeSchema = z.object({
  id: z.string().regex(/^type-/),
  name: z.string().min(1),
  minWeight: z.number().int().min(0),
  maxWeight: z.number().int().positive().nullable(),
  registrationHint: z.string(),
  licenseHint: z.string(),
  riskNote: z.string(),
});

export const flightScenarioSchema = z.object({
  id: z.string().regex(/^scenario-\d{3}$/),
  title: z.string().min(1),
  district: z.string().min(1),
  purpose: z.string().min(1),
  altitude: z.number().min(0),
  droneWeight: z.number().min(0),
  isNight: z.boolean(),
  nearCrowd: z.boolean(),
  nearBuilding: z.boolean(),
  nearRoad: z.boolean(),
  nearAirport: z.boolean(),
  suggestion: z.string().min(1),
});

export const quizQuestionSchema = z
  .object({
    id: z.string().regex(/^quiz-\d{3}$/),
    question: z.string().min(1),
    options: z.array(z.string().min(1)).min(2),
    answerIndex: z.number().int().min(0),
    explanation: z.string().min(1),
  })
  .refine((q) => q.answerIndex < q.options.length, {
    message: "answerIndex 必須落在 options 範圍內",
  });

export const demoZoneSchema = z.object({
  id: z.string().regex(/^zone-\d{3}$/),
  name: z.string().min(1),
  district: z.string().min(1),
  zoneType: z.string().min(1),
  riskLevel: riskLevelLabelSchema,
  reason: z.string().min(1),
  suggestedAction: z.string().min(1),
  needOfficialCheck: z.boolean(),
});

// ---- OfficialZone GeoJSON(前端 ↔ pipeline 共用合約)----

/** 臺中市 bbox(含少量緩衝;PROJECT_RECOVERY_PLAN §9 reviewer 檢查值,
 *  已歸檔為 docs/history/2026-07-03-PROJECT_RECOVERY_PLAN.md)。 */
export const TAICHUNG_BBOX = { minLon: 120.4, maxLon: 121.5, minLat: 23.9, maxLat: 24.5 } as const;

const positionSchema = z
  .tuple([z.number(), z.number()])
  .refine(
    ([lon, lat]) =>
      lon >= TAICHUNG_BBOX.minLon &&
      lon <= TAICHUNG_BBOX.maxLon &&
      lat >= TAICHUNG_BBOX.minLat &&
      lat <= TAICHUNG_BBOX.maxLat,
    { message: "座標落在臺中 bbox 之外(可能是座標系統誤判:度分秒/TM2 誤當十進位度)" },
  );

const linearRingSchema = z
  .array(positionSchema)
  .min(4)
  .refine(
    (ring) => {
      const first = ring[0];
      const last = ring[ring.length - 1];
      return first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1];
    },
    { message: "環未閉合(首末點必須相同)" },
  );

const polygonGeometrySchema = z.object({
  type: z.literal("Polygon"),
  coordinates: z.array(linearRingSchema).min(1),
});

const multiPolygonGeometrySchema = z.object({
  type: z.literal("MultiPolygon"),
  coordinates: z.array(z.array(linearRingSchema).min(1)).min(1),
});

export const officialZonePropertiesSchema = z.object({
  /**
   * 此 Feature 涵蓋的公告項次(通常 1 個)。
   * 例外:高速公路兩側範圍(中區)1–4(項次 6–9)在官方檔案為單一欄、48 個不相連環,
   * 未提供環與個別項次的歸屬,故輸出為一個聯合 Feature(seqs=[6,7,8,9]),不做臆測拆分。
   */
  seqs: z.array(z.number().int().min(1)).min(1),
  /** 官方編號(中N)或正規化特殊場域名 */
  id: z.string().min(1),
  name: z.string().min(1),
  /** 代表點所在行政區 */
  district: z.string().min(1),
  /** 幾何觸及的全部行政區 */
  districts: z.array(z.string().min(1)).min(1),
  /**
   * 程式判讀分類;UI 呈現一律以 restrictionText 原文為準。
   * event-restricted 是 1150724 公告新增的型態:平時不禁,只在主管機關公告之演習期間或
   * 重大事件後才禁止。不可併入 prohibited——那會重蹈 115-1 把 5 公里緩衝圈標成絕對禁飛的錯誤。
   */
  restriction: z.enum(["prohibited", "altitude", "conditional", "event-restricted", "other"]),
  /** 「時間及其他管理事項」逐字原文(法律文字,不可改寫) */
  restrictionText: z.string().min(1),
  /** best-effort 解析的限高(呎);交付檔省略 null 值,故為 optional */
  altitudeLimitFt: z.number().positive().nullable().optional(),
  coordSource: z.enum(["inline", "overflow", "delta"]),
  /** 幾何來源:官方逐點座標,或依公告的圓心加半徑推導 */
  geometrySource: z.enum(["polygon", "circle"]).optional(),
  /** 圓形場域的公告半徑(公尺);多邊形省略 */
  radiusM: z.number().positive().nullable().optional(),
  /** 此場域現行內容由哪一期公告定義 */
  sourceVersion: z.string().min(1).optional(),
  /** 本期公告對此場域做了什麼(新增/修正);未異動者省略 */
  changeAction: z.enum(["新增", "修正", "刪除"]).nullable().optional(),
  /** 官方座標需修復(未閉合環/自相交)或面積過小的退化幾何標記 */
  degenerate: z.boolean(),
  vertexCount: z.number().int().positive(),
});

export const officialZoneFeatureSchema = z.object({
  type: z.literal("Feature"),
  geometry: z.union([polygonGeometrySchema, multiPolygonGeometrySchema]),
  properties: officialZonePropertiesSchema,
});

export const officialZoneCollectionSchema = z
  .object({
    type: z.literal("FeatureCollection"),
    metadata: z.object({
      schemaVersion: z.string(),
      jurisdiction: z.string(),
      announcementVersion: z.string(),
      announcedAt: z.string(),
      effectiveAt: z.string(),
      sourceUrl: z.string().url(),
      generatedAt: z.string(),
      /** 官方公告項次總數 */
      zoneCount: z.number().int().positive(),
      /** Feature 總數(聯合幾何使 featureCount < zoneCount) */
      featureCount: z.number().int().positive(),
      /** 聯合 Feature 的項次群組(如 [[6,7,8,9]]) */
      groupedSeqs: z.array(z.array(z.number().int())),
      /** 樣本模式標記:true 表示這不是完整官方資料,UI 必須顯著標示 */
      sample: z.boolean(),
      coverageNote: z.string(),
      simplification: z.string().optional(),
      /** 增修公告的基礎版本(full-reissue 時省略) */
      basedOn: z.object({ snapshot: z.string(), announcementVersion: z.string() }).optional(),
      /** 本期異動筆數(增修公告才有) */
      changeSummary: z
        .object({ added: z.number().int(), modified: z.number().int(), removed: z.number().int() })
        .optional(),
    }),
    features: z.array(officialZoneFeatureSchema),
  })
  .refine((fc) => fc.features.length === fc.metadata.featureCount, {
    message: "features 數量必須等於 metadata.featureCount",
  })
  .refine(
    (fc) => {
      const all = fc.features.flatMap((f) => f.properties.seqs);
      const unique = new Set(all);
      if (unique.size !== all.length) return false; // seqs 不可重複(跨 feature 不重)
      if (all.length !== fc.metadata.zoneCount) return false; // 不漏
      for (let seq = 1; seq <= fc.metadata.zoneCount; seq += 1) {
        if (!unique.has(seq)) return false;
      }
      return true;
    },
    { message: "seqs 必須恰好不重不漏覆蓋 1..zoneCount" },
  );

export type OfficialZoneFeature = z.infer<typeof officialZoneFeatureSchema>;
export type OfficialZoneCollection = z.infer<typeof officialZoneCollectionSchema>;

// ---- 29 區行政區界(pipeline/simplify_districts.py 輸出,Phase A5)----

export const districtGroupSchema = z.enum(["urban", "hills", "mountain", "coast"]);

export const districtPropertiesSchema = z.object({
  name: z.string().min(1),
  /** 內政部行政區代碼(如 66000010) */
  code: z.string().regex(/^\d{8}$/),
  group: districtGroupSchema,
});

export const districtFeatureSchema = z.object({
  type: z.literal("Feature"),
  geometry: z.union([polygonGeometrySchema, multiPolygonGeometrySchema]),
  properties: districtPropertiesSchema,
});

export const districtCollectionSchema = z
  .object({
    type: z.literal("FeatureCollection"),
    metadata: z.object({
      source: z.string(),
      sourceVersion: z.string(),
      license: z.string(),
      simplification: z.string(),
    }),
    features: z.array(districtFeatureSchema),
  })
  .refine((fc) => fc.features.length === 29, { message: "行政區數必須恰為 29" })
  .refine(
    (fc) => new Set(fc.features.map((f) => f.properties.code)).size === fc.features.length,
    { message: "行政區代碼不可重複" },
  );

export type DistrictFeature = z.infer<typeof districtFeatureSchema>;
export type DistrictCollection = z.infer<typeof districtCollectionSchema>;
export type DistrictGroup = z.infer<typeof districtGroupSchema>;

// ---- 20 個風險標記(scripts/extract-risk-points.mjs 輸出,Phase A6)----

export const riskPointPropertiesSchema = z.object({
  id: z.string().regex(/^map-\d{3}$/),
  title: z.string().min(1),
  district: z.string().min(1),
  level: riskLevelLabelSchema,
  category: z.string().min(1),
  reason: z.string().min(1),
  action: z.string().min(1),
});

export const riskPointFeatureSchema = z.object({
  type: z.literal("Feature"),
  geometry: z.object({
    type: z.literal("Point"),
    coordinates: positionSchema,
  }),
  properties: riskPointPropertiesSchema,
});

export const riskPointCollectionSchema = z
  .object({
    type: z.literal("FeatureCollection"),
    metadata: z.object({
      note: z.string(),
      pointCount: z.number().int().positive(),
    }),
    features: z.array(riskPointFeatureSchema),
  })
  .refine((fc) => fc.features.length === fc.metadata.pointCount, {
    message: "features 數量必須等於 metadata.pointCount",
  })
  .refine((fc) => new Set(fc.features.map((f) => f.properties.id)).size === fc.features.length, {
    message: "風險標記 id 不可重複",
  });

export type RiskPointFeature = z.infer<typeof riskPointFeatureSchema>;
export type RiskPointCollection = z.infer<typeof riskPointCollectionSchema>;

// ---- 交付 manifest(前端版次的唯一真相來源)----
//
// 接手前,「515」與公告日期被寫死在 content.ts / panel.ts / kpis.ts / index.html 等
// 十餘處,而 pipeline 早就產出了 zones-manifest.json 卻從沒有人 fetch 它。
// 換期(515 → 517)會讓畫面上多處數字互相打架。這裡把 manifest 定為唯一來源。

export const zonesManifestSchema = z.object({
  schemaVersion: z.string(),
  jurisdiction: z.string().min(1),
  announcementVersion: z.string().min(1),
  announcedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  effectiveAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  generatedAt: z.string().min(1),
  zoneCount: z.number().int().positive(),
  featureCount: z.number().int().positive(),
  restrictionCounts: z.record(z.string(), z.number().int().nonnegative()),
  sample: z.boolean(),
  sourceUrl: z.string().url(),
  coverageNote: z.string().min(1),
  /** 官方公告的更新週期(月);前端據此判斷資料是否可能落後,不寫死任何日期 */
  updateCycleMonths: z.number().int().positive(),
  files: z.record(
    z.string(),
    z.object({ bytes: z.number().int().positive(), gzipBytes: z.number().int().positive().optional(), sha256: z.string() }),
  ),
  basedOn: z.object({ snapshot: z.string(), announcementVersion: z.string() }).optional(),
  changeSummary: z
    .object({ added: z.number().int(), modified: z.number().int(), removed: z.number().int() })
    .optional(),
});

export type ZonesManifest = z.infer<typeof zonesManifestSchema>;

// ---- 民航局空域圖層(pipeline/assemble_caa.py 產出)----
//
// 市府 517 處**不含**機場周邊與限航空域。這一層補的正是那個缺口:站在清泉崗跑道旁,
// 只比對市府圖層會回「未落在公告範圍內」,而那裡的罰則是 30 萬至 150 萬。

export const caaAirspacePropertiesSchema = z.object({
  name: z.string().min(1),
  category: z.string(),
  /** 官方分級:紅區(禁止)/ 黃區(200 呎以上禁止)。綠區在 pipeline 端已排除 */
  color: z.string().min(1),
  severity: z.enum(["prohibited", "altitude", "other"]),
  authority: z.string(),
  coordAuthority: z.string(),
  contact: z.string(),
  description: z.string(),
  /** 官方罰則原文(多行);UI 逐字呈現,不改寫 */
  penalty: z.string(),
  district: z.string().min(1),
  districts: z.array(z.string().min(1)).min(1),
  vertexCount: z.number().int().positive(),
});

export const caaAirspaceFeatureSchema = z.object({
  type: z.literal("Feature"),
  geometry: z.union([polygonGeometrySchema, multiPolygonGeometrySchema]),
  properties: caaAirspacePropertiesSchema,
});

export const caaAirspaceCollectionSchema = z
  .object({
    type: z.literal("FeatureCollection"),
    metadata: z.object({
      schemaVersion: z.string(),
      jurisdiction: z.string(),
      layerTitle: z.string().min(1),
      source: z.string().min(1),
      sourceUrl: z.string().url(),
      serviceUrl: z.string().url(),
      fetchedAt: z.string().min(1),
      generatedAt: z.string().min(1),
      featureCount: z.number().int().positive(),
      filterStats: z.record(z.string(), z.number().int().nonnegative()),
      coverageNote: z.string().min(1),
    }),
    features: z.array(caaAirspaceFeatureSchema).min(1),
  })
  .refine((fc) => fc.features.length === fc.metadata.featureCount, {
    message: "features 數量必須等於 metadata.featureCount",
  });

export type CaaAirspaceFeature = z.infer<typeof caaAirspaceFeatureSchema>;
export type CaaAirspaceCollection = z.infer<typeof caaAirspaceCollectionSchema>;

export const caaManifestSchema = z.object({
  schemaVersion: z.string(),
  layerTitle: z.string().min(1),
  source: z.string().min(1),
  sourceUrl: z.string().url(),
  serviceUrl: z.string().url(),
  fetchedAt: z.string().min(1),
  generatedAt: z.string().min(1),
  featureCount: z.number().int().positive(),
  colorCounts: z.record(z.string(), z.number().int().nonnegative()),
  coverageNote: z.string().min(1),
  files: z.record(
    z.string(),
    z.object({ bytes: z.number().int().positive(), gzipBytes: z.number().int().positive().optional(), sha256: z.string() }),
  ),
});

export type CaaManifest = z.infer<typeof caaManifestSchema>;
