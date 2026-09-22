import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/map/search.ts", () => ({ searchPlaceOutcome: vi.fn() }));
import { searchPlaceOutcome, type SearchOutcome } from "../src/map/search.ts";
import { createSearchController, installSearchStartupGuard } from "../src/map/controllers/search.ts";

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((destroy) => destroy());
  vi.resetAllMocks();
});

function mount(onSearchStart = vi.fn()) {
  document.body.innerHTML =
    '<form id="f"><input id="i"><button type="submit">搜尋</button></form><div id="r"></div>';
  const onResult = vi.fn();
  const controller = createSearchController({
    form: document.getElementById("f") as HTMLFormElement,
    input: document.getElementById("i") as HTMLInputElement,
    results: document.getElementById("r")!,
    districtFeatures: [] as never,
    officialZones: [],
    onSearchStart,
    onResult,
  });
  cleanups.push(() => controller.destroy());
  return { controller, onResult, onSearchStart, results: document.getElementById("r")! };
}

const one = { name: "清泉崗機場", lon: 120.62, lat: 24.26, source: "landmark" as const };
const two = { name: "大雅區", lon: 120.64, lat: 24.23, source: "district" as const };

describe("installSearchStartupGuard", () => {
  function startupMount() {
    document.body.innerHTML =
      '<form id="f"><input id="i"><button type="submit">搜尋</button></form><div id="r" aria-live="polite"></div>';
    return {
      form: document.getElementById("f") as HTMLFormElement,
      input: document.getElementById("i") as HTMLInputElement,
      results: document.getElementById("r")!,
    };
  }

  it("blocks native submit while loading and preserves the typed query", () => {
    const elements = startupMount();
    const guard = installSearchStartupGuard(elements);
    elements.input.value = "高美";
    const event = new Event("submit", { bubbles: true, cancelable: true });
    expect(elements.form.dispatchEvent(event)).toBe(false);
    expect(elements.input.value).toBe("高美");
    expect(elements.results.textContent).toContain("地圖資料載入中");
    guard.destroy();
  });

  it("keeps blocking with a clear failure status when map data fails", () => {
    const elements = startupMount();
    const guard = installSearchStartupGuard(elements);
    guard.fail();
    const event = new Event("submit", { bubbles: true, cancelable: true });
    expect(elements.form.dispatchEvent(event)).toBe(false);
    expect(elements.results.textContent).toContain("地圖資料載入失敗");
    guard.destroy();
  });

  it("ready removes the temporary owner without replaying the queued query", () => {
    const elements = startupMount();
    const listener = vi.fn((event: Event) => event.preventDefault());
    elements.form.addEventListener("submit", listener);
    const guard = installSearchStartupGuard(elements);
    elements.input.value = "高美";
    guard.ready();
    expect(elements.results.innerHTML).toBe("");
    elements.form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(elements.input.value).toBe("高美");
  });
});

describe("createSearchController", () => {
  it("單一結果:直接回呼並顯示確認文字", async () => {
    vi.mocked(searchPlaceOutcome).mockResolvedValueOnce({ status: "ok", results: [one] });
    const { onResult, results } = mount();
    (document.getElementById("i") as HTMLInputElement).value = "清泉崗";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(one));
    expect(results.textContent).toContain("已移到");
  });

  it("多筆結果:列出清單不擅自選;點第 2 筆才回呼", async () => {
    vi.mocked(searchPlaceOutcome).mockResolvedValueOnce({ status: "ok", results: [one, two] });
    const { onResult, results } = mount();
    // 必須有查詢字:buildSearchResultsHtml 對空字串一律回空(避免首次載入就顯示空清單)
    (document.getElementById("i") as HTMLInputElement).value = "大";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(results.querySelectorAll("[data-search-result-index]")).toHaveLength(2));
    expect(onResult).not.toHaveBeenCalled();
    results.querySelector<HTMLElement>('[data-search-result-index="1"]')!.click();
    expect(onResult).toHaveBeenCalledWith(two);
  });

  it("查無:顯示找不到", async () => {
    vi.mocked(searchPlaceOutcome).mockResolvedValueOnce({ status: "empty" });
    const { results } = mount();
    (document.getElementById("i") as HTMLInputElement).value = "不存在";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(results.textContent).toContain("找不到"));
  });

  it("一筆外部結果仍需選定", async () => {
    const external = { ...one, source: "nominatim" as const };
    vi.mocked(searchPlaceOutcome).mockResolvedValueOnce({ status: "ok", results: [external] });
    const { onResult, results } = mount();
    (document.getElementById("i") as HTMLInputElement).value = "地址";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(results.querySelectorAll("[data-search-result-index]")).toHaveLength(1));
    expect(onResult).not.toHaveBeenCalled();
    results.querySelector<HTMLElement>("[data-search-result-index]")!.click();
    expect(onResult).toHaveBeenCalledWith(external);
  });

  it("把官方場域交給搜尋入口", async () => {
    vi.mocked(searchPlaceOutcome).mockResolvedValueOnce({ status: "empty" });
    mount();
    (document.getElementById("i") as HTMLInputElement).value = "中303";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(searchPlaceOutcome).toHaveBeenCalledWith(
      "中303",
      [],
      [],
      { signal: expect.any(AbortSignal) },
    ));
  });

  it("服務失敗:保留輸入並顯示可重試說明", async () => {
    vi.mocked(searchPlaceOutcome).mockResolvedValueOnce({ status: "unavailable" });
    const { onResult, results } = mount();
    const input = document.getElementById("i") as HTMLInputElement;
    input.value = "外部地址";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(results.textContent).toContain("地址搜尋服務暫時無法使用"));
    expect(results.textContent).toContain("可重試或改用官方場域清單");
    expect(input.value).toBe("外部地址");
    expect(onResult).not.toHaveBeenCalled();
  });

  it("先失敗後再按 Enter 可以成功", async () => {
    vi.mocked(searchPlaceOutcome)
      .mockResolvedValueOnce({ status: "unavailable" })
      .mockResolvedValueOnce({ status: "ok", results: [one] });
    const { onResult, results } = mount();
    const input = document.getElementById("i") as HTMLInputElement;
    const form = document.getElementById("f") as HTMLFormElement;
    input.value = "外部地址";
    form.requestSubmit();
    await vi.waitFor(() => expect(results.textContent).toContain("暫時無法使用"));
    form.requestSubmit();
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(one));
  });
});

describe("下拉的收合(計畫 18:結果浮在搜尋框下方,要能關)", () => {
  async function openList() {
    vi.mocked(searchPlaceOutcome).mockResolvedValueOnce({ status: "ok", results: [one, two] });
    const mounted = mount();
    (document.getElementById("i") as HTMLInputElement).value = "大";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() =>
      expect(mounted.results.querySelectorAll("[data-search-result-index]")).toHaveLength(2),
    );
    return mounted;
  }

  it("按 Esc 清空結果", async () => {
    const { results } = await openList();
    document.getElementById("i")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(results.innerHTML).toBe("");
  });

  it("點表單外面清空結果;點表單裡面不清", async () => {
    const { results } = await openList();
    document.getElementById("i")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(results.querySelectorAll("[data-search-result-index]")).toHaveLength(2);
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(results.innerHTML).toBe("");
  });

  // 陷阱:選一筆結果之後 choose() 會把 innerHTML 換成確認文字,原本那顆按鈕就從 DOM 拿掉了。
  // 「點外面就收起」若掛在冒泡階段,輪到它時 results.contains(button) 已經是 false,
  // 於是它會把剛寫好的確認文字清掉。掛在 document 的捕獲階段才判得對(按鈕還在)。
  it("點結果選定之後,確認文字不會被「點外面」的收合邏輯清掉", async () => {
    const { results, onResult } = await openList();
    results.querySelector<HTMLElement>('[data-search-result-index="1"]')!.click();
    expect(onResult).toHaveBeenCalledWith(two);
    expect(results.textContent).toContain("已移到");
  });

  // 計畫 26(R2-P3-14):本地查無時會打 Nominatim,那是網路請求。連打兩次不同關鍵字時,
  // 先送出的那一次可能比較晚回來——舊版會把畫面蓋成舊結果,而且 lastResults 也跟著錯
  // (之後點清單第 2 筆會飛到前一次查詢的地點)。
  it("連打兩次:較早送出的回應比較晚回來時,整份丟掉(畫面與 lastResults 都維持最新那次)", async () => {
    let resolveFirst: (value: SearchOutcome) => void = () => {};
    let resolveSecond: (value: SearchOutcome) => void = () => {};
    vi.mocked(searchPlaceOutcome)
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockReturnValueOnce(new Promise((resolve) => (resolveSecond = resolve)));
    const { onResult, results } = mount();
    const input = document.getElementById("i") as HTMLInputElement;
    const form = document.getElementById("f") as HTMLFormElement;

    input.value = "A";
    form.requestSubmit();
    input.value = "B";
    form.requestSubmit();

    // 第二次(最新)先回來:照常顯示
    resolveSecond({ status: "ok", results: [two] });
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(two));
    expect(results.textContent).toContain("大雅區");

    // 第一次(過期)才回來:不得覆蓋
    resolveFirst({ status: "ok", results: [one] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onResult, "過期的回應不該再回呼一次").toHaveBeenCalledTimes(1);
    expect(results.textContent).toContain("大雅區");
    expect(results.textContent).not.toContain("清泉崗");
  });

  it("過期的服務失敗不會蓋掉較新的成功結果", async () => {
    let resolveFirst: (value: SearchOutcome) => void = () => {};
    vi.mocked(searchPlaceOutcome)
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce({ status: "ok", results: [two] });
    const { results } = mount();
    const input = document.getElementById("i") as HTMLInputElement;
    const form = document.getElementById("f") as HTMLFormElement;
    input.value = "A";
    form.requestSubmit();
    input.value = "B";
    form.requestSubmit();
    await vi.waitFor(() => expect(results.textContent).toContain("大雅區"));
    resolveFirst({ status: "unavailable" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(results.textContent).toContain("大雅區");
    expect(results.textContent).not.toContain("暫時無法使用");
  });
});

describe("pending search invalidation", () => {
  it("notifies search start synchronously while an external result is still pending", () => {
    vi.mocked(searchPlaceOutcome).mockReturnValueOnce(new Promise(() => {}));
    const onSearchStart = vi.fn();
    mount(onSearchStart);
    (document.getElementById("i") as HTMLInputElement).value = "delayed external address";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    expect(onSearchStart).toHaveBeenCalledTimes(1);
  });

  it.each(["Escape", "outside", "blank", "edit", "destroy", "cancel"])(
    "%s aborts and late responses cannot restore UI or move focus",
    async (action) => {
      let resolve!: (outcome: SearchOutcome) => void;
      vi.mocked(searchPlaceOutcome).mockReturnValueOnce(new Promise((done) => { resolve = done; }));
      const { results, onResult, controller } = mount();
      const input = document.getElementById("i") as HTMLInputElement;
      input.value = "A";
      input.focus();
      (document.getElementById("f") as HTMLFormElement).requestSubmit();
      const signal = vi.mocked(searchPlaceOutcome).mock.calls[0]![3]!.signal!;

      if (action === "Escape") input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      if (action === "outside") document.body.click();
      if (action === "blank" || action === "edit") {
        input.value = action === "blank" ? " " : "B";
        input.dispatchEvent(new Event("input"));
      }
      if (action === "destroy") controller.destroy();
      if (action === "cancel") controller.cancel();

      expect(signal.aborted).toBe(true);
      resolve({ status: "ok", results: [one] });
      await Promise.resolve();
      expect(results.innerHTML).toBe("");
      expect(onResult).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(input);
    },
  );

  it("blank submit never calls search and typing never autocompletes", () => {
    mount();
    const input = document.getElementById("i") as HTMLInputElement;
    input.value = " ";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    input.value = "typed";
    input.dispatchEvent(new Event("input"));
    expect(searchPlaceOutcome).not.toHaveBeenCalled();
  });

  it("unavailable offers an explicit retry that can recover", async () => {
    vi.mocked(searchPlaceOutcome)
      .mockResolvedValueOnce({ status: "unavailable" })
      .mockResolvedValueOnce({ status: "ok", results: [one] });
    const { results, onResult } = mount();
    (document.getElementById("i") as HTMLInputElement).value = "unknown";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(results.textContent).toContain("地址搜尋服務暫時無法使用"));
    results.querySelector<HTMLButtonElement>("[data-search-retry]")!.click();
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(one));
  });
});

it("destroy removes listeners and is safe to call twice", () => {
  const { controller, results } = mount();
  controller.destroy();
  controller.destroy();
  results.textContent = "detached owner";
  document.body.click();
  expect(results.textContent).toBe("detached owner");
  (document.getElementById("i") as HTMLInputElement).value = "query";
  document.getElementById("f")!.dispatchEvent(new Event("submit", { cancelable: true }));
  expect(searchPlaceOutcome).not.toHaveBeenCalled();
});
