// 地標下拉:20 個教學風險標記的鍵盤可及入口。
import type { RiskPointCollection } from "../../data/schema.ts";

export function populateLandmarkSelect(
  select: HTMLSelectElement,
  points: RiskPointCollection["features"],
  onChoose: (id: string) => void,
): void {
  for (const feature of points) {
    const option = document.createElement("option");
    option.value = feature.properties.id;
    option.textContent = feature.properties.title;
    select.appendChild(option);
  }
  select.addEventListener("change", () => {
    if (select.value) onChoose(select.value);
  });
}
