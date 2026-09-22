// 地點搜尋:本地官方場域 + 29 區 + 10 地標優先,找不到才 fallback Nominatim(見 map/search.ts)。
// 唯一本地結果直接帶入;外部結果與多筆結果都列出讓使用者選,不擅自猜哪一筆
// (如搜「大」會同時命中大甲鎮瀾宮與多個「大OO區」)。
import type { DistrictCollection, OfficialZoneFeature } from "../../data/schema.ts";
import { buildSearchConfirmationHtml, buildSearchResultsHtml, buildSearchUnavailableHtml } from "../panel.ts";
import { searchPlaceOutcome, type SearchResult } from "../search.ts";

export interface SearchControllerDeps {
  form: HTMLFormElement;
  input: HTMLInputElement;
  results: HTMLElement;
  districtFeatures: DistrictCollection["features"];
  officialZones: OfficialZoneFeature[];
  onSearchStart(): void;
  onResult(result: SearchResult): void;
}

export interface SearchStartupGuardElements {
  form: HTMLFormElement;
  input: HTMLInputElement;
  results: HTMLElement;
}

/** Owns the form only until map data is ready and the full search controller takes over. */
export function installSearchStartupGuard(elements: SearchStartupGuardElements): {
  ready(): void;
  fail(): void;
  destroy(): void;
} {
  let state: "loading" | "failed" | "ready" = "loading";
  let destroyed = false;

  const renderStatus = (): void => {
    if (state === "loading") {
      elements.results.innerHTML = '<p class="muted" role="status">地圖資料載入中，請稍後再搜尋。</p>';
    } else if (state === "failed") {
      elements.results.innerHTML = '<p class="notice" role="alert">地圖資料載入失敗，請重新整理後再搜尋。</p>';
    }
  };
  const preventNativeSubmit = (event: SubmitEvent): void => {
    event.preventDefault();
    renderStatus();
  };
  const destroy = (): void => {
    if (destroyed) return;
    destroyed = true;
    elements.form.removeEventListener("submit", preventNativeSubmit);
  };

  elements.form.addEventListener("submit", preventNativeSubmit);
  renderStatus();
  return {
    ready(): void {
      if (destroyed) return;
      state = "ready";
      elements.results.innerHTML = "";
      destroy();
    },
    fail(): void {
      if (destroyed) return;
      state = "failed";
      renderStatus();
    },
    destroy,
  };
}

export function createSearchController(deps: SearchControllerDeps): { destroy(): void; cancel(): void } {
  let lastResults: SearchResult[] = [];
  // 計畫 26(R2-P3-14):本地資料同步比對,但查無時的 Nominatim fallback 是網路請求。
  // 連打兩次不同關鍵字時,先送出的那次可能比較晚回來,把畫面蓋成舊的結果(而且 lastResults 也跟著錯,
  // 之後點第 2 筆會飛到別的地方)。記一個遞增的序號,回來時不是最新就整份丟掉——不寫 DOM、不呼叫 onResult。
  let latestRequestId = 0;
  let active: AbortController | undefined;
  let destroyed = false;

  function dismiss(): void {
    latestRequestId += 1;
    active?.abort();
    active = undefined;
    lastResults = [];
    deps.results.innerHTML = "";
  }

  function choose(result: SearchResult): void {
    deps.onResult(result);
    deps.results.innerHTML = buildSearchConfirmationHtml(result);
  }

  function submit(event?: Event): void {
    event?.preventDefault();
    dismiss();
    const query = deps.input.value.trim();
    if (destroyed || !query) return;
    deps.onSearchStart();
    const requestId = latestRequestId;
    const controller = new AbortController();
    active = controller;
    deps.results.innerHTML = '<p class="muted" role="status">搜尋中…</p>';
    void searchPlaceOutcome(query, deps.districtFeatures, deps.officialZones, { signal: controller.signal }).then((outcome) => {
      if (destroyed || requestId !== latestRequestId || controller.signal.aborted) return;
      active = undefined;
      if (outcome.status === "unavailable") {
        lastResults = [];
        deps.results.innerHTML = buildSearchUnavailableHtml();
        return;
      }
      const results = outcome.status === "ok" ? outcome.results : [];
      lastResults = results;
      if (results.length === 1 && results[0]!.source !== "nominatim") choose(results[0]!);
      else deps.results.innerHTML = buildSearchResultsHtml(query, results);
    });
  }

  function resultClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest("[data-search-retry]")) {
      submit();
      return;
    }
    const button = target.closest<HTMLElement>("[data-search-result-index]");
    if (!button) return;
    const result = lastResults[Number(button.getAttribute("data-search-result-index"))];
    if (result) choose(result);
  }

  // 下拉浮在搜尋框下方(計畫 18):Esc 或點到表單與結果之外就收起。
  // 選定結果後不收——確認文字「已定位到:…」留著給使用者看(mapSearch.spec 守著它)。
  function keydown(event: KeyboardEvent): void {
    if (event.key === "Escape") dismiss();
  }
  // 捕獲階段,不是冒泡:點結果按鈕時上面那個 handler 會把 innerHTML 換成確認文字,
  // 按鈕就從 DOM 拿掉了;冒泡階段輪到這裡時 results.contains(button) 已經是 false,
  // 會把剛寫好的確認文字清掉。捕獲階段先跑,那時按鈕還在。
  function outsideClick(event: MouseEvent): void {
    const target = event.target as Node;
    if (!deps.form.contains(target) && !deps.results.contains(target)) dismiss();
  }

  deps.form.addEventListener("submit", submit);
  deps.results.addEventListener("click", resultClick);
  deps.input.addEventListener("keydown", keydown);
  deps.input.addEventListener("input", dismiss);
  document.addEventListener("click", outsideClick, true);

  return {
    cancel: dismiss,
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      dismiss();
      deps.form.removeEventListener("submit", submit);
      deps.results.removeEventListener("click", resultClick);
      deps.input.removeEventListener("keydown", keydown);
      deps.input.removeEventListener("input", dismiss);
      document.removeEventListener("click", outsideClick, true);
    },
  };
}
