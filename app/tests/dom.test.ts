// core/dom.ts 測試:jsdom 提供真實 document,直接驗證 DOM 存取輔助的行為。
// downloadCsv 特別處理:jsdom 沒有 URL.createObjectURL(不在其實作範圍),用可還原的
// defineProperty stub 假網址;錨點 click 在 jsdom 會觸發「navigation not implemented」
// 噪音,改 spy 掉並藉此捕捉觸發下載的那顆錨點。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byId, downloadCsv, fillSelect, setHtml, setText } from "../src/core/dom.ts";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("byId", () => {
  it("回傳既有元素", () => {
    document.body.innerHTML = '<div id="target">內容</div>';
    expect(byId("target")).toBe(document.getElementById("target"));
  });

  it("元素不存在時拋出含 id 的錯誤(而非回傳 null 讓錯誤延後爆)", () => {
    expect(() => byId("missing")).toThrow("元素不存在:#missing");
  });
});

describe("setHtml / setText", () => {
  it("setHtml 寫入 innerHTML", () => {
    document.body.innerHTML = '<div id="box"></div>';
    setHtml("box", "<strong>hi</strong>");
    expect(byId("box").innerHTML).toBe("<strong>hi</strong>");
  });

  it("setText 寫入 textContent,數字自動轉字串", () => {
    document.body.innerHTML = '<span id="num"></span>';
    setText("num", 42);
    expect(byId("num").textContent).toBe("42");
  });
});

describe("fillSelect", () => {
  beforeEach(() => {
    document.body.innerHTML = '<select id="sel"></select>';
  });

  it("不含「全部」時選項即輸入清單", () => {
    fillSelect("sel", ["甲", "乙"], false);
    const select = byId<HTMLSelectElement>("sel");
    expect(select.options.length).toBe(2);
    expect(select.options[0]!.value).toBe("甲");
    expect(select.options[1]!.textContent).toBe("乙");
  });

  it("includeAll 時第一個選項為空值「全部」", () => {
    fillSelect("sel", ["甲"], true);
    const select = byId<HTMLSelectElement>("sel");
    expect(select.options.length).toBe(2);
    expect(select.options[0]!.value).toBe("");
    expect(select.options[0]!.textContent).toBe("全部");
  });

  it("特殊字元經跳脫後 value 與顯示文字都完整往返,不會截斷或注入元素", () => {
    const tricky = 'A&B<C>"D"';
    fillSelect("sel", [tricky], false);
    const select = byId<HTMLSelectElement>("sel");
    expect(select.options.length).toBe(1);
    expect(select.options[0]!.value).toBe(tricky);
    expect(select.options[0]!.textContent).toBe(tricky);
    expect(select.querySelector("c")).toBeNull();
  });

  it("options 為 null 時不拋錯(僅剩「全部」)", () => {
    fillSelect("sel", null as unknown as unknown[], true);
    expect(byId<HTMLSelectElement>("sel").options.length).toBe(1);
  });
});

describe("downloadCsv", () => {
  const originalCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
  const originalRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
  let createObjectURL: ReturnType<typeof vi.fn<(blob: Blob) => string>>;
  let revokeObjectURL: ReturnType<typeof vi.fn<(url: string) => void>>;
  let clickCount = 0;
  let clickedDownload: string | null;
  let clickedHref: string | null;

  beforeEach(() => {
    createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:vitest-fake");
    revokeObjectURL = vi.fn<(url: string) => void>();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    clickCount = 0;
    clickedDownload = null;
    clickedHref = null;
    // 錨點在 downloadCsv 內點完就被移除,故在 click 當下記錄屬性(而非事後撈節點)。
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clickCount += 1;
      clickedDownload = this.download;
      clickedHref = this.getAttribute("href");
    });
  });

  afterEach(() => {
    if (originalCreate) Object.defineProperty(URL, "createObjectURL", originalCreate);
    else Reflect.deleteProperty(URL, "createObjectURL");
    if (originalRevoke) Object.defineProperty(URL, "revokeObjectURL", originalRevoke);
    else Reflect.deleteProperty(URL, "revokeObjectURL");
  });

  it("建立指向 CSV Blob 的錨點並點擊(檔名/網址正確)", () => {
    downloadCsv("測試清單.csv", [{ a: 1, b: "x" }]);
    expect(clickCount).toBe(1);
    expect(clickedDownload).toBe("測試清單.csv");
    expect(clickedHref).toBe("blob:vitest-fake");
  });

  it("Blob 內容:UTF-8 BOM 開頭 + 引號包覆的表頭與資料列(Excel 中文相容契約)", async () => {
    downloadCsv("x.csv", [{ a: 1, b: "x" }]);
    const blob = createObjectURL.mock.calls[0]![0];
    expect(blob.type).toBe("text/csv;charset=utf-8;");
    // BOM 用位元組驗證(EF BB BF):Blob.text() 依規格以 UTF-8 解碼並「剝除」開頭 BOM,
    // 從解碼後的字串看不到它,只有 raw bytes 能證明檔案真的帶著 Excel 需要的簽名。
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const text = await blob.text();
    expect(text.replace(/^\uFEFF/, "")).toBe('"a","b"\n"1","x"');
  });

  it("下載後撤銷 blob URL 並移除臨時錨點,不留孤兒節點", () => {
    downloadCsv("x.csv", [{ a: 1 }]);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:vitest-fake");
    expect(document.querySelectorAll("a").length).toBe(0);
  });
});
