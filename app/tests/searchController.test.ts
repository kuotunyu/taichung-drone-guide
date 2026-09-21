import { describe, expect, it, vi } from "vitest";

vi.mock("../src/map/search.ts", () => ({ searchPlace: vi.fn() }));
import { searchPlace } from "../src/map/search.ts";
import { createSearchController } from "../src/map/controllers/search.ts";

function mount() {
  document.body.innerHTML =
    '<form id="f"><input id="i"><button type="submit">搜尋</button></form><div id="r"></div>';
  const onResult = vi.fn();
  createSearchController({
    form: document.getElementById("f") as HTMLFormElement,
    input: document.getElementById("i") as HTMLInputElement,
    results: document.getElementById("r")!,
    districtFeatures: [] as never,
    officialZones: [],
    onResult,
  });
  return { onResult, results: document.getElementById("r")! };
}

const one = { name: "清泉崗機場", lon: 120.62, lat: 24.26, source: "landmark" as const };
const two = { name: "大雅區", lon: 120.64, lat: 24.23, source: "district" as const };

describe("createSearchController", () => {
  it("單一結果:直接回呼並顯示確認文字", async () => {
    vi.mocked(searchPlace).mockResolvedValueOnce([one]);
    const { onResult, results } = mount();
    (document.getElementById("i") as HTMLInputElement).value = "清泉崗";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(one));
    expect(results.textContent).toContain("已移到");
  });

  it("多筆結果:列出清單不擅自選;點第 2 筆才回呼", async () => {
    vi.mocked(searchPlace).mockResolvedValueOnce([one, two]);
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
    vi.mocked(searchPlace).mockResolvedValueOnce([]);
    const { results } = mount();
    (document.getElementById("i") as HTMLInputElement).value = "不存在";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(results.textContent).toContain("找不到"));
  });

  it("一筆外部結果仍需選定", async () => {
    const external = { ...one, source: "nominatim" as const };
    vi.mocked(searchPlace).mockResolvedValueOnce([external]);
    const { onResult, results } = mount();
    (document.getElementById("i") as HTMLInputElement).value = "地址";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(results.querySelectorAll("[data-search-result-index]")).toHaveLength(1));
    expect(onResult).not.toHaveBeenCalled();
    results.querySelector<HTMLElement>("[data-search-result-index]")!.click();
    expect(onResult).toHaveBeenCalledWith(external);
  });

  it("把官方場域交給搜尋入口", async () => {
    vi.mocked(searchPlace).mockResolvedValueOnce([]);
    mount();
    (document.getElementById("i") as HTMLInputElement).value = "中303";
    (document.getElementById("f") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(searchPlace).toHaveBeenCalledWith("中303", [], []));
  });
});

describe("下拉的收合(計畫 18:結果浮在搜尋框下方,要能關)", () => {
  async function openList() {
    vi.mocked(searchPlace).mockResolvedValueOnce([one, two]);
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
    let resolveFirst: (value: typeof one[]) => void = () => {};
    let resolveSecond: (value: typeof two[]) => void = () => {};
    vi.mocked(searchPlace)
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
    resolveSecond([two]);
    await vi.waitFor(() => expect(onResult).toHaveBeenCalledWith(two));
    expect(results.textContent).toContain("大雅區");

    // 第一次(過期)才回來:不得覆蓋
    resolveFirst([one]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onResult, "過期的回應不該再回呼一次").toHaveBeenCalledTimes(1);
    expect(results.textContent).toContain("大雅區");
    expect(results.textContent).not.toContain("清泉崗");
  });
});
