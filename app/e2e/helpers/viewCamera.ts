import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Map as LibreMap } from "maplibre-gl";

const districts = JSON.parse(readFileSync(new URL("../../public/data/districts.geojson", import.meta.url), "utf8"));

export async function expectViewCamera(page: Page, view: string): Promise<void> {
  const coords: number[][] = [];
  function collect(value: unknown): void {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number") coords.push(value as number[]);
    else value.forEach(collect);
  }
  for (const feature of districts.features) {
    if (view === "all" || feature.properties.group === view) collect(feature.geometry.coordinates);
  }
  const bounds: [[number, number], [number, number]] = [
    [Math.min(...coords.map(point => point[0]!)), Math.min(...coords.map(point => point[1]!))],
    [Math.max(...coords.map(point => point[0]!)), Math.max(...coords.map(point => point[1]!))],
  ];
  let stableSamples = 0;
  await expect.poll(async () => {
    const ready = await page.evaluate((targetBounds) => {
      const map = (window as unknown as { __taichungMap: LibreMap }).__taichungMap;
      const padding = map.getPadding();
      const canvas = map.getContainer();
      const expected = map.cameraForBounds(targetBounds, { padding: 24 })!;
      const corners = [targetBounds[0], targetBounds[1], [targetBounds[0][0], targetBounds[1][1]], [targetBounds[1][0], targetBounds[0][1]]];
      const visible = corners.every(point => {
        const projected = map.project(point as [number, number]);
        return projected.x >= (padding.left ?? 0) + 22 && projected.x <= canvas.clientWidth - (padding.right ?? 0) - 22
          && projected.y >= (padding.top ?? 0) + 22 && projected.y <= canvas.clientHeight - (padding.bottom ?? 0) - 22;
      });
      const sheet = document.querySelector("#mapDetailPanel")!;
      const rect = sheet.getBoundingClientRect();
      const excludesSheet = window.matchMedia("(max-width: 820px)").matches
        ? (padding.bottom ?? 0) >= Math.round(rect.height)
        : (padding.right ?? 0) >= Math.round(rect.width);
      return !map.isMoving() && sheet.getAnimations().length === 0 && excludesSheet && visible
        && Math.abs(map.getZoom() - expected.zoom!) < 0.02;
    }, bounds);
    stableSamples = ready ? stableSamples + 1 : 0;
    return stableSamples >= 2;
  }, `actual camera fits ${view} inside final sheet padding`).toBe(true);
}
