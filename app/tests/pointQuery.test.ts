// queryPoint 對 pipeline 真實交付檔的比對(計畫 21 Task 1)。
// 座標全部沿用既有 E2E 的 fixture(e2e/mapMultiHit.spec.ts 的 ZHONGKE、e2e/gpsCheck.spec.ts
// 的歌劇院內點),讓單元層與 E2E 層講同一個事實;換期時若這些點的命中變了,兩層會一起紅。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { queryPoint } from "../src/core/pointQuery.ts";
import {
  caaAirspaceCollectionSchema,
  districtCollectionSchema,
  officialZoneCollectionSchema,
} from "../src/data/schema.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => JSON.parse(readFileSync(resolve(here, "../public/data", name), "utf-8")) as unknown;

const zones = officialZoneCollectionSchema.parse(read("no-fly-zones.geojson")).features;
const airspace = caaAirspaceCollectionSchema.parse(read("caa-airspace.geojson")).features;
const districts = districtCollectionSchema.parse(read("districts.geojson")).features;
const data = { zones, airspace, districts };

/** 使用者 2026-09-06 的中科案例:三個市府場域疊在清泉崗 200 呎黃區裡。 */
const ZHONGKE: [number, number] = [120.6070835, 24.201639];
/** e2e/gpsCheck.spec.ts 的內點:歌劇院,落在 1 處禁止飛航範圍。 */
const OPERA: [number, number] = [120.64059, 24.16261];
/** 臺北市中心,明確在臺中市界外。 */
const TAIPEI: [number, number] = [121.5654, 25.033];

const names = (features: { properties: { name: string } }[]) => features.map((f) => f.properties.name).sort();
// 側欄顯示的「中509 中科超高壓變電所」是 UI 把 id 與 name 拼起來的;資料裡兩個欄位分開放。
const ids = (features: { properties: { id: string } }[]) => features.map((f) => f.properties.id).sort();

describe("queryPoint(對真實交付檔)", () => {
  it("中科點:三個市府場域 + 清泉崗 200 呎黃區,行政區西屯區", () => {
    const result = queryPoint(ZHONGKE, data);
    expect(ids(result.zones)).toEqual(["中509", "中509-1", "中517"]);
    expect(names(result.zones)).toEqual(["中科超高壓變電所", "中科超高壓變電所", "中部科學園區台中園區"]);
    expect(names(result.airspace)).toEqual(["臺中清泉崗機場200呎以上禁止施放範圍"]);
    expect(result.district?.properties.name).toBe("西屯區");
    expect(result.caaAvailable).toBe(true);
  });

  it("歌劇院內點:恰好 1 處市府場域,名稱含歌劇院", () => {
    const result = queryPoint(OPERA, data);
    expect(result.zones).toHaveLength(1);
    expect(result.zones[0]?.properties.name).toContain("臺中國家歌劇院");
    expect(result.district?.properties.name).toBe("西屯區");
  });

  it("市界外:三者皆空、行政區 null——但 caaAvailable 仍為 true,「沒命中」不是「沒資料」", () => {
    const result = queryPoint(TAIPEI, data);
    expect(result.zones).toEqual([]);
    expect(result.airspace).toEqual([]);
    expect(result.district).toBeNull();
    expect(result.caaAvailable).toBe(true);
  });

  it("民航局圖層未載入(airspace: null):airspace 為空陣列且 caaAvailable 為 false,市府命中不受影響", () => {
    const result = queryPoint(ZHONGKE, { ...data, airspace: null });
    expect(result.airspace).toEqual([]);
    expect(result.caaAvailable).toBe(false);
    expect(result.zones).toHaveLength(3);
  });

  it("結果與 geo.ts 各自呼叫完全一致(這個檔只是包裝,沒有自己的幾何邏輯)", async () => {
    const geo = await import("../src/core/geo.ts");
    const result = queryPoint(ZHONGKE, data);
    expect(result.zones).toEqual(geo.findMatchingZones(ZHONGKE, zones));
    expect(result.airspace).toEqual(geo.findMatchingAirspace(ZHONGKE, airspace));
  });
});
