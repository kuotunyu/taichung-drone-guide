// 「頁面級水平溢出」的量法,responsive.spec.ts 與計畫 23 的手機 spec 共用(規則 19:同一份量法只有一份)。
//
// 「超出視窗」不等於「壞掉」:資料表 <table> 本來就比 375px 寬,它被包在 overflow-x: auto 的
// .table-wrap 裡自己捲,那是刻意的設計。所以只把「沒有任何會捲/會裁切的祖先來收容它」的元素
// 算成違規——第一版沒做這個排除,抓到的五個元素全是那張表格。
import type { Page } from "@playwright/test";

export interface OverflowMetrics {
  scrollWidth: number;
  innerWidth: number;
  /** 最多 5 個沒被收容、又超出視窗右緣的元素(tag#id.class),空陣列 = 沒有溢出 */
  wide: string[];
}

export async function measureHorizontalOverflow(page: Page): Promise<OverflowMetrics> {
  return page.evaluate(() => {
    const limit = window.innerWidth + 1;
    const contained = (el: HTMLElement): boolean => {
      for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
        const overflowX = getComputedStyle(node).overflowX;
        if (overflowX === "auto" || overflowX === "scroll" || overflowX === "hidden") {
          return node.getBoundingClientRect().right <= limit;
        }
      }
      return false;
    };
    const wide = Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .filter((el) => el.getBoundingClientRect().right > limit && !contained(el))
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}.${Array.from(el.classList).join(".")}`);
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, wide };
  });
}
