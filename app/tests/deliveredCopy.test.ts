// 交付資料裡不得出現寫死的版次/日期。
//
// 兩個實際發生過的案例:
// 1. map-001 的建議文字從 legacy 快照帶進「臺中市 2026-06 公告」,而現行公告是
//    115年度第2次修正(2026-07-24 生效)——線上顯示的日期是錯的。已在
//    scripts/extract-risk-points.mjs 進入本專案的邊界正規化掉。
// 2. 官方場域名稱被 PDF 表格擷取汙染成座標碎片(中210 烏日隔離站)。
//    已在 pipeline/parse_main.py 修復並加 StructuralError 擋住。
//
// 這裡守的是「線上使用者看得到的字串」這一層,與 pipeline 的 pytest 互為兩道。
// 規則來源:docs/MAINTENANCE.md 維護規則 3(版次/日期只能來自 manifest)。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string) =>
  JSON.parse(readFileSync(resolve(here, `../public/data/${name}`), "utf-8")) as {
    features: { properties: Record<string, unknown> }[];
  };

/** 「臺中市 2026-06 公告」這種寫死的年月。manifest 的 metadata 欄位不在檢查範圍內。 */
const HARDCODED_DATE = /20\d\d\s*[-./年]\s*\d{1,2}\s*月?\s*公告|1\d\d\s*年度第/;
/** 座標碎片:分號,或緊湊 DMS 的經緯度前綴。 */
const COORD_DEBRIS = /[;；]|1[12]\d{5}|2[34]\d{4}/;

function textValues(file: string): { id: string; field: string; value: string }[] {
  return read(file).features.flatMap((feature) =>
    Object.entries(feature.properties)
      .filter(([, value]) => typeof value === "string")
      .map(([field, value]) => ({
        id: String(feature.properties["id"] ?? feature.properties["name"] ?? "?"),
        field,
        value: value as string,
      })),
  );
}

describe("交付資料的文案", () => {
  it("風險標記不含寫死的公告年月", () => {
    const offenders = textValues("risk-points.geojson").filter((entry) =>
      HARDCODED_DATE.test(entry.value),
    );
    expect(offenders, JSON.stringify(offenders)).toEqual([]);
  });

  it("官方場域的 id 與名稱不含座標碎片", () => {
    const offenders = textValues("no-fly-zones.geojson").filter(
      (entry) => (entry.field === "id" || entry.field === "name") && COORD_DEBRIS.test(entry.value),
    );
    expect(offenders, JSON.stringify(offenders)).toEqual([]);
  });

  it("民航局空域的名稱不含座標碎片", () => {
    const offenders = textValues("caa-airspace.geojson").filter(
      (entry) => entry.field === "name" && COORD_DEBRIS.test(entry.value),
    );
    expect(offenders, JSON.stringify(offenders)).toEqual([]);
  });
});
