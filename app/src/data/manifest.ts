// 資料版次的唯一真相來源。
//
// 接手前的狀況:pipeline 早就產出了 public/data/zones-manifest.json,但前端從來沒有
// fetch 過它(grep zones-manifest 在 src/ 零命中)。取而代之的是把「515」與公告日期
// 寫死在 content.ts、panel.ts、kpis.ts、insights.ts、index.html 等十餘處。結果是
// 同一個數字在畫面上相距 40px 的兩處由兩個不同來源渲染,換期就會互相打架——而官方
// 在 2026-07-24 就已經把 515 改成 517。
//
// 這個模組把版次、日期、筆數、分類統計全部集中到 manifest,任何要顯示這些東西的地方
// 一律透過這裡取得。所有函式都是純函式,可單元測試,不碰 DOM。
import { loadValidatedGeoJson } from "./loader.ts";
import {
  caaManifestSchema,
  zonesManifestSchema,
  type CaaManifest,
  type ZonesManifest,
} from "./schema.ts";
import type { SourceRef } from "../types.ts";

export interface DataVersionBundle {
  zones: ZonesManifest;
  caa: CaaManifest | null;
}

export async function loadZonesManifest(url = "data/zones-manifest.json"): Promise<ZonesManifest> {
  return loadValidatedGeoJson(url, zonesManifestSchema);
}

export async function loadCaaManifest(url = "data/caa-manifest.json"): Promise<CaaManifest> {
  return loadValidatedGeoJson(url, caaManifestSchema);
}

/** 民航局圖層是加值資訊,取不到不應讓整個地圖失敗——降級為 null,由 UI 誠實說明缺席。 */
export async function loadDataVersions(): Promise<DataVersionBundle> {
  const zones = await loadZonesManifest();
  let caa: CaaManifest | null;
  try {
    caa = await loadCaaManifest();
  } catch {
    caa = null;
  }
  return { zones, caa };
}

// ---- 顯示用的純函式 ----

/** 2026-07-24 轉為「2026 年 7 月」。取代原本寫死的 metadata.officialSnapshot.mapMonth。 */
export function formatMonthLabel(isoDate: string): string {
  const [year, month] = isoDate.split("-");
  if (!year || !month) return isoDate;
  return `${year} 年 ${Number(month)} 月`;
}

/** 2026-07-24 轉為「2026.07」。用於 KPI 卡片標籤,取代寫死的「2026.06」。 */
export function formatCompactMonth(isoDate: string): string {
  const [year, month] = isoDate.split("-");
  return year && month ? `${year}.${month}` : isoDate;
}

export function monthsBetween(isoDate: string, now: Date): number {
  const then = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(then.getTime())) return 0;
  const months =
    (now.getUTCFullYear() - then.getUTCFullYear()) * 12 + (now.getUTCMonth() - then.getUTCMonth());
  return now.getUTCDate() < then.getUTCDate() ? months - 1 : months;
}

export interface StalenessState {
  status: "current-cycle" | "overdue" | "invalid";
  monthsSinceEffective: number;
  cycleMonths: number;
  overdue: boolean;
  message: string;
}

/**
 * 依 manifest 的生效日與官方更新週期判斷資料是否可能落後。
 * 刻意不寫死任何日期:週期來自 manifest,現在時間由呼叫端注入(好測)。
 */
export function assessStaleness(manifest: ZonesManifest, now: Date): StalenessState {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(manifest.effectiveAt);
  const effectiveAt = match ? new Date(`${manifest.effectiveAt}T00:00:00Z`) : null;
  const valid = effectiveAt !== null && !Number.isNaN(effectiveAt.getTime())
    && effectiveAt.toISOString().slice(0, 10) === manifest.effectiveAt && !Number.isNaN(now.getTime());
  if (!valid) {
    return {
      status: "invalid",
      monthsSinceEffective: 0,
      cycleMonths: manifest.updateCycleMonths,
      overdue: false,
      message: "市府公告生效日期無法判讀，無法提供更新週期提醒。請以官方公告頁為準。",
    };
  }
  const monthsSinceEffective = monthsBetween(manifest.effectiveAt, now);
  const cycleMonths = manifest.updateCycleMonths;
  const overdue = monthsSinceEffective >= cycleMonths;
  const message = overdue
    ? `本資料生效於 ${manifest.effectiveAt},距今已逾官方 ${cycleMonths} 個月的更新週期,` +
      "可能已有更新公告。請以官方公告頁為準。"
    : `本資料生效於 ${manifest.effectiveAt},在官方 ${cycleMonths} 個月更新週期內;` +
      "市府仍可能於週期之間發布增修公告。";
  return { status: overdue ? "overdue" : "current-cycle", monthsSinceEffective, cycleMonths, overdue, message };
}

/** 頁面上顯示「哪一版、幾處」的統一寫法。所有文案都該走這裡,不要各自拼字串。 */
export function formatVersionSummary(manifest: ZonesManifest): string {
  return `${manifest.announcementVersion}(生效 ${manifest.effectiveAt}),共 ${manifest.zoneCount} 處`;
}

/** 提到「市府公告的 N 處」時的統一寫法,取代 panel.ts / index.html 裡三段寫死的「515 處」。 */
export function officialZonePhrase(manifest: ZonesManifest): string {
  return `臺中市政府公告的 ${manifest.zoneCount} 處禁限飛區`;
}

/** 資料來源清單中的官方公告條目,改由 manifest 生成,換期不需要手改 content.ts。 */
export function buildOfficialSourceRef(manifest: ZonesManifest): SourceRef {
  const change = manifest.changeSummary
    ? `本期新增 ${manifest.changeSummary.added} 處、修正 ${manifest.changeSummary.modified} 處、` +
      `刪除 ${manifest.changeSummary.removed} 處;`
    : "";
  return {
    name: `臺中市政府交通局：遙控無人機公告(${manifest.effectiveAt} 生效)`,
    url: manifest.sourceUrl,
    note:
      `${manifest.announcementVersion}於 ${manifest.announcedAt} 發布、${manifest.effectiveAt} 生效;` +
      `${change}本工具收錄 ${manifest.zoneCount} 處、${manifest.featureCount} 個圖徵。`,
  };
}

/** 民航局圖層的來源條目;圖層取不到時回 null,不要憑空宣稱有這份資料。 */
export function buildCaaSourceRef(manifest: CaaManifest | null): SourceRef | null {
  if (!manifest) return null;
  return {
    name: "交通部民用航空局：無人機空域圖資(dronegis)",
    url: manifest.sourceUrl,
    note: `${manifest.source};本工具收錄與臺中相交的 ${manifest.featureCount} 個空域範圍,資料取得於 ${manifest.fetchedAt.slice(0, 10)}。`,
  };
}
