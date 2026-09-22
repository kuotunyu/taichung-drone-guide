// 計畫 22(A03):帶入時的環境條件推測只當「建議確認」。
//
// 這支檔案有兩部分:
// 1. 對**全部 514 個真實場域**的資料層回歸,把批次 0 的發現釘住——改前把公告原文餵給推測,
//    「靠近人群」514/514 命中;改成只餵名稱與行政區之後只剩 3 個。哪天有人又把公告原文加回去,
//    這裡會直接紅。
// 2. renderRiskSuggestions 的 DOM 行為:只加標記與說明,**不改變任何勾選狀態**。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { suggestFrom } from "../src/map/wiring/applyToChecker.ts";
import { renderRiskSuggestions, suggestionFields } from "../src/sections/riskChecker.ts";
import { officialZoneCollectionSchema } from "../src/data/schema.ts";

const here = dirname(fileURLToPath(import.meta.url));
const zones = officialZoneCollectionSchema.parse(
  JSON.parse(readFileSync(resolve(here, "../public/data/no-fly-zones.geojson"), "utf-8")),
).features;

describe("對全部 514 個場域:推測只用名稱與行政區(批次 0 的發現)", () => {
  const crowdCount = (text: (p: (typeof zones)[number]["properties"]) => string) =>
    zones.filter((zone) => suggestFrom(text(zone.properties), "x").fields.includes("crowdInput")).length;

  it("前提:交付檔有 514 個場域", () => {
    expect(zones).toHaveLength(514);
  });

  it("若把公告原文也餵進去,514 個全部會被推測成「靠近人群」——這就是改前的行為", () => {
    expect(crowdCount((p) => [p.name, p.district, p.restrictionText].join(" "))).toBe(514);
  });

  it("只餵名稱與行政區(目前的做法):只剩少數幾個", () => {
    // 2026-09-10 實測是 3 個(兩個「機場禁止活動區」+ 谷關公園)。給一點餘裕給換期,
    // 但絕不能回到「幾乎全部」。
    expect(crowdCount((p) => [p.name, p.district].join(" "))).toBeLessThanOrEqual(5);
  });
});

describe("suggestionFields", () => {
  it("依表單上的順序回傳,只收推測為真的", () => {
    expect(
      suggestionFields({ isNight: true, nearCrowd: false, nearBuilding: false, nearRoad: true, nearAirport: true }),
    ).toEqual(["nightInput", "roadInput", "airportInput"]);
    expect(
      suggestionFields({ isNight: false, nearCrowd: false, nearBuilding: false, nearRoad: false, nearAirport: false }),
    ).toEqual([]);
  });
});

describe("renderRiskSuggestions(DOM)", () => {
  beforeEach(() => {
    document.body.innerHTML = [
      '<label><input type="checkbox" id="nightInput" /> <span>夜間飛行</span></label>',
      '<label><input type="checkbox" id="crowdInput" /> <span>靠近人群</span></label>',
      '<label><input type="checkbox" id="buildingInput" /> <span>靠近建築物</span></label>',
      '<label><input type="checkbox" id="roadInput" /> <span>靠近道路</span></label>',
      '<label><input type="checkbox" id="airportInput" /> <span>可能靠近機場</span></label>',
      '<p id="riskSuggestionNote" hidden></p>',
    ].join("");
  });
  const marked = () =>
    [...document.querySelectorAll(".field-suggestion")].map((mark) => mark.closest("label")!.querySelector("input")!.id);

  it("在建議的格子旁加「建議確認」,並顯示推測依據;**不勾任何格子**", () => {
    renderRiskSuggestions({ fields: ["roadInput"], basis: "依場域「高鐵-臺中」的名稱推測" });
    expect(marked()).toEqual(["roadInput"]);
    expect(document.querySelector(".field-suggestion")?.textContent).toBe("建議確認");
    expect((document.getElementById("roadInput") as HTMLInputElement).checked).toBe(false);
    const note = document.getElementById("riskSuggestionNote")!;
    expect(note.hidden).toBe(false);
    expect(note.textContent).toContain("依場域「高鐵-臺中」的名稱推測");
    expect(note.textContent).toContain("不計入分數");
  });

  it("標記放在文字 span 裡(跟著文字換行),不是 label 底下的第三個 flex 子項", () => {
    // 放在 label 底下會與文字搶同一列寬度:「靠近道路、鐵路、捷運或高架道路」被擠成 5 行
    renderRiskSuggestions({ fields: ["roadInput"], basis: "x" });
    const mark = document.querySelector(".field-suggestion")!;
    expect(mark.parentElement?.tagName).toBe("SPAN");
    expect(mark.parentElement?.textContent).toContain("靠近道路");
  });

  it("重畫時先清掉舊標記,不會累積", () => {
    renderRiskSuggestions({ fields: ["roadInput", "airportInput"], basis: "x" });
    renderRiskSuggestions({ fields: ["crowdInput"], basis: "y" });
    expect(marked()).toEqual(["crowdInput"]);
  });

  it("傳 null 或空清單:標記與說明都清掉", () => {
    renderRiskSuggestions({ fields: ["roadInput"], basis: "x" });
    renderRiskSuggestions(null);
    expect(marked()).toEqual([]);
    expect(document.getElementById("riskSuggestionNote")!.hidden).toBe(true);

    renderRiskSuggestions({ fields: [], basis: "x" });
    expect(document.getElementById("riskSuggestionNote")!.hidden).toBe(true);
  });

  it("說明文字不含准駁用語(MAINTENANCE 規則 2)", () => {
    renderRiskSuggestions({ fields: ["crowdInput"], basis: "依場域的名稱推測" });
    expect(document.getElementById("riskSuggestionNote")!.textContent).not.toMatch(/可以飛|合法|安全通過/);
  });
});
