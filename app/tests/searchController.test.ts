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
    expect(results.textContent).toContain("已定位到");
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
});
