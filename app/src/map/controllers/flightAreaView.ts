import type { Map as MapLibreMap } from "maplibre-gl";
import type { PointQueryData } from "../../core/pointQuery.ts";
import { queryArea } from "../../core/areaQuery.ts";
import type { featureBbox } from "../../core/geo.ts";
import { createFlightArea, type FlightAreaState } from "./flightArea.ts";
import { createAreaGeometry } from "../layers/queryGeometry.ts";
import { buildAreaQueryPanel, type QueryPanelOptions } from "../queryPanel.ts";
import { zoneDisplayName } from "../hitList.ts";

export function wireFlightArea(deps: {
  map: MapLibreMap; data: PointQueryData; options: QueryPanelOptions;
  createMarker: Parameters<typeof createAreaGeometry>[1];
  start(): void; resetPoint(): void;
  show(html: string, status: string | null): void;
  fit(feature: Parameters<typeof featureBbox>[0]): void;
}) {
  const el = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
  const radius = el<HTMLInputElement>("areaRadius");
  let current: FlightAreaState | null = null;
  let geometry: ReturnType<typeof createAreaGeometry> | null = null;
  const controller = createFlightArea({
    analyze: async circle => queryArea(circle, deps.data), now: () => new Date().toISOString(),
    render(state) {
      current = state;
      el("flightAreaControls").hidden = !state.active;
      el("areaMode").setAttribute("aria-pressed", String(state.active)); el("pointMode").setAttribute("aria-pressed", String(!state.active));
      el("areaEditFields").hidden = !state.editing;
      el("areaAnalyze").hidden = !state.editing; el<HTMLButtonElement>("areaAnalyze").disabled = state.busy;
      el("areaEdit").hidden = state.editing;
      el("areaCancel").hidden = !state.editing || !state.snapshot;
      el("areaBack").hidden = !state.result;
      el("areaViewing").textContent = "";
      radius.value = state.radius;
      radius.setAttribute("aria-invalid", String(Boolean(state.error)));
      el("areaError").textContent = state.error; el("areaError").hidden = !state.error;
      geometry?.update(state);
      if (!state.active) return;
      const html = state.result && state.snapshot
        ? buildAreaQueryPanel(state.result, state.snapshot.queriedAt, deps.options)
        : `<p class="notice query-status" role="status">${state.busy ? "範圍分析中…" : state.snapshot ? "範圍已修改，請重新分析" : "尚未分析"}</p>` +
          (state.center ? `<p class="query-coordinates">圓心：${state.center[1].toFixed(5)}, ${state.center[0].toFixed(5)}</p>` : "");
      deps.show(html, state.editing ? (state.snapshot ? "範圍已修改，請重新分析" : "尚未分析：請設定圓心與半徑") : null);
    },
  });
  geometry = createAreaGeometry(deps.map, deps.createMarker, value => controller.setRadius(value));
  const fit = deps.fit;
  el("areaMode").addEventListener("click", () => { if (controller.isActive()) return; deps.start(); controller.enter(); });
  el("pointMode").addEventListener("click", () => { controller.leave(); deps.resetPoint(); });
  el("areaCenter").addEventListener("click", () => { const c = deps.map.getCenter(); controller.setCenter([c.lng, c.lat]); });
  radius.addEventListener("input", () => controller.setRadius(radius.value));
  el("areaAnalyze").addEventListener("click", () => { void controller.analyze(); });
  el("areaEdit").addEventListener("click", () => { controller.edit(); radius.focus(); });
  el("areaRedraw").addEventListener("click", () => { geometry?.endDrag(); controller.redraw(); });
  el("areaClear").addEventListener("click", () => { geometry?.endDrag(); controller.clear(); });
  el("areaCancel").addEventListener("click", () => { geometry?.endDrag(); controller.cancel(); });
  el("areaBack").addEventListener("click", () => { if (current?.result) { el("areaViewing").textContent = ""; fit(current.result.geometry); } });
  deps.map.on("remove", () => controller.leave());
  return {
    ...controller,
    viewAnnouncement(target: HTMLElement): boolean {
      if (!current?.active) return false;
      const zone = current.result?.zones.find(f => f.properties.id === target.dataset.viewMapZone);
      const airspace = current.result?.airspace.find(f => f.properties.name === target.dataset.viewMapAirspace);
      const feature = zone ?? airspace;
      if (feature) { fit(feature); el("areaViewing").textContent = `正在查看公告範圍：${zone ? zoneDisplayName(zone.properties.id, zone.properties.name) : airspace!.properties.name}`; }
      return true;
    },
  };
}
