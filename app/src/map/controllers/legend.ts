// 圖例的資料層(純函式)。市府 5 類 + 民航局 2 色 + 教學標記 3 級,三套語彙缺一不可。
import type { CaaAirspaceCollection, OfficialZoneCollection } from "../../data/schema.ts";
import type { LegendGroup } from "../panel.ts";

function countBy<T>(items: T[], key: (item: T) => string): Record<string, number> {
  return items.reduce<Record<string, number>>((acc, item) => {
    const k = key(item);
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});
}

export function buildMapLegendGroups(
  zones: OfficialZoneCollection,
  caa: CaaAirspaceCollection | null,
): LegendGroup[] {
  const restriction = countBy(zones.features, (f) => f.properties.restriction);
  const color = countBy(caa?.features ?? [], (f) => f.properties.color);
  return [
    {
      title: "臺中市政府公告(罰則 3 萬–15 萬)",
      items: [
        { swatchClass: "swatch-official-prohibited", label: "禁止飛航", count: restriction["prohibited"] ?? 0 },
        { swatchClass: "swatch-official-altitude", label: "限高", count: restriction["altitude"] ?? 0 },
        { swatchClass: "swatch-official-conditional", label: "有條件許可", count: restriction["conditional"] ?? 0 },
        {
          swatchClass: "swatch-official-event",
          label: "演習/重大事件期間限制",
          count: restriction["event-restricted"] ?? 0,
        },
      ].filter((item) => item.count > 0),
    },
    {
      title: "交通部民航局空域(罰則 30 萬–150 萬,虛線)",
      items: caa
        ? [
            { swatchClass: "swatch-caa-prohibited", label: "紅區:禁止施放", count: color["紅區"] ?? 0 },
            { swatchClass: "swatch-caa-altitude", label: "黃區:200 呎以上禁止", count: color["黃區"] ?? 0 },
          ].filter((item) => item.count > 0)
        : [{ swatchClass: "swatch-caa-prohibited", label: "圖層未載入", count: null }],
    },
    {
      title: "風險標記(教學示意,非官方)",
      items: [
        { swatchClass: "swatch-marker-extreme", label: "極高", count: null },
        { swatchClass: "swatch-marker-high", label: "高", count: null },
        { swatchClass: "swatch-marker-medium", label: "中", count: null },
      ],
    },
  ];
}
