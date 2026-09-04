// 原樣移植自 legacy app.js getFilteredZones()/renderRiskZoneDashboard()。
import { badgeClass, boolText, countBy, escapeHtml, toEntries } from "../core/utils.ts";
import { riskRank, valueDesc } from "../core/sortHelpers.ts";
import type { DemoZone } from "../types.ts";

export interface ZoneFilter {
  district: string;
  zoneType: string;
  riskLevel: string;
}

export function filterZones(zones: DemoZone[], filter: ZoneFilter): DemoZone[] {
  return zones.filter(
    (zone) =>
      (!filter.district || zone.district === filter.district) &&
      (!filter.zoneType || zone.zoneType === filter.zoneType) &&
      (!filter.riskLevel || zone.riskLevel === filter.riskLevel),
  );
}

export function topRiskZones(zones: DemoZone[], limit = 10): DemoZone[] {
  return zones
    .slice()
    .sort(
      (a, b) =>
        (riskRank[b.riskLevel] || 0) - (riskRank[a.riskLevel] || 0) ||
        a.name.localeCompare(b.name, "zh-Hant"),
    )
    .slice(0, limit);
}

export function buildTopZonesList(zones: DemoZone[]): string {
  return zones
    .map(
      (zone) =>
        `<li><strong>${escapeHtml(zone.name)}</strong><br><span class="${badgeClass(zone.riskLevel)}">${escapeHtml(zone.riskLevel)}</span> ${escapeHtml(`${zone.district} / ${zone.zoneType}`)}</li>`,
    )
    .join("");
}

export function buildZoneTableRows(zones: DemoZone[]): string {
  return zones
    .map(
      (zone) =>
        `<tr><td>${escapeHtml(zone.name)}</td><td>${escapeHtml(zone.district)}</td><td>${escapeHtml(zone.zoneType)}</td>` +
        `<td><span class="${badgeClass(zone.riskLevel)}">${escapeHtml(zone.riskLevel)}</span></td>` +
        `<td>${boolText(zone.needOfficialCheck)}</td><td>${escapeHtml(zone.suggestedAction)}</td></tr>`,
    )
    .join("");
}

export interface ZoneDashboardCharts {
  zoneType: { label: string; value: number }[];
  district: { label: string; value: number }[];
  officialCheck: { label: string; value: number }[];
}

export function computeZoneDashboardCharts(zones: DemoZone[]): ZoneDashboardCharts {
  return {
    zoneType: toEntries(countBy(zones, "zoneType")).sort(valueDesc),
    district: toEntries(countBy(zones, "district")).sort(valueDesc),
    officialCheck: [
      { label: "需要查詢", value: zones.filter((zone) => zone.needOfficialCheck).length },
      { label: "未標記", value: zones.filter((zone) => !zone.needOfficialCheck).length },
    ],
  };
}
