// 官方場域下拉的接線:value 以 "caa:" 前綴區分民航局空域,因為兩種來源共用一個
// <select>,而市府 id(中1)與民航局空域名稱(臺中清泉崗機場禁止施放範圍)不同命名空間。
import { CAA_OPTION_PREFIX } from "../panel.ts";

export { CAA_OPTION_PREFIX };

export function bindZoneSelect(
  select: HTMLSelectElement,
  deps: { onZone(id: string): void; onAirspace(name: string): void },
): void {
  select.addEventListener("change", () => {
    const value = select.value;
    if (!value) return; // 第一個 placeholder option
    if (value.startsWith(CAA_OPTION_PREFIX)) deps.onAirspace(value.slice(CAA_OPTION_PREFIX.length));
    else deps.onZone(value);
  });
}
