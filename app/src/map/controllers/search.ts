// 地點搜尋:本地 29 區 + 10 地標優先,找不到才 fallback Nominatim(見 map/search.ts)。
// 唯一結果時直接飛過去(常見搜尋框行為);多筆時列出讓使用者選,不擅自猜哪一筆
// (如搜「大」會同時命中大甲鎮瀾宮與多個「大OO區」)。
import type { DistrictCollection } from "../../data/schema.ts";
import { buildSearchConfirmationHtml, buildSearchResultsHtml } from "../panel.ts";
import { searchPlace, type SearchResult } from "../search.ts";

export interface SearchControllerDeps {
  form: HTMLFormElement;
  input: HTMLInputElement;
  results: HTMLElement;
  districtFeatures: DistrictCollection["features"];
  onResult(result: SearchResult): void;
}

export function createSearchController(deps: SearchControllerDeps): void {
  let lastResults: SearchResult[] = [];

  function choose(result: SearchResult): void {
    deps.results.innerHTML = buildSearchConfirmationHtml(result);
    deps.onResult(result);
  }

  deps.form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = deps.input.value;
    deps.results.innerHTML = '<p class="muted">搜尋中…</p>';
    void searchPlace(query, deps.districtFeatures).then((results) => {
      lastResults = results;
      if (results.length === 1) choose(results[0]!);
      else deps.results.innerHTML = buildSearchResultsHtml(query, results);
    });
  });

  deps.results.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-search-result-index]");
    if (!button) return;
    const result = lastResults[Number(button.getAttribute("data-search-result-index"))];
    if (result) choose(result);
  });
}
