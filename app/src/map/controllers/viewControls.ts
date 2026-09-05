// 視角按鈕 / 風險等級篩選 / 重設。接手時 currentMapView 與 currentQueryLevel 是 main.ts
// 模組層的 let,與 store.ts「中央狀態容器」平行存在、任何地方都能改;現在它們只活在
// 這個 controller 裡,外界只能透過 markCustom / restore / getView / getLevel 互動。
import { buildLevelFilterButtonsHtml, buildViewButtonsHtml } from "../panel.ts";
import type { MapStateV2 } from "../mapState.ts";
import type { ViewKey } from "../views.ts";

export interface ViewControlsDeps {
  viewContainer: HTMLElement;
  levelContainer: HTMLElement;
  resetButton: HTMLElement;
  fitView(view: ViewKey): void;
  applyLevel(level: string): void;
  /** 選了視角就不再有任何選取:呼叫端負責清三層與面板 */
  onViewChosen(): void;
  persist(patch: Partial<MapStateV2>): void;
}

export interface ViewControls {
  markCustom(): void;
  restore(saved: Pick<MapStateV2, "view" | "queryLevel">, options: { fitDefault: boolean }): void;
  getView(): ViewKey | "custom";
  getLevel(): string;
}

export function createViewControls(deps: ViewControlsDeps): ViewControls {
  let currentView: ViewKey | "custom" = "all";
  let currentLevel = "all";

  deps.viewContainer.innerHTML = "<span>視角</span>" + buildViewButtonsHtml();
  deps.levelContainer.innerHTML = buildLevelFilterButtonsHtml();

  // 狀態同時以 .active(視覺)與 aria-pressed(輔助技術)表達。
  // 接手時只有 class,螢幕報讀使用者無從得知目前套用的是哪個視角/等級。
  function paintViewButtons(): void {
    deps.viewContainer.querySelectorAll<HTMLElement>("[data-map-view]").forEach((button) => {
      const active = button.getAttribute("data-map-view") === currentView;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function paintLevelButtons(): void {
    deps.levelContainer.querySelectorAll<HTMLElement>("[data-map-level]").forEach((button) => {
      const active = button.getAttribute("data-map-level") === currentLevel;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function chooseView(view: ViewKey): void {
    deps.fitView(view);
    currentView = view;
    deps.onViewChosen();
    paintViewButtons();
    deps.persist({ view, selectedDistrict: "", selectedPointId: null, selectedZoneId: null });
  }

  deps.viewContainer.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-map-view]");
    if (!button) return;
    chooseView(button.getAttribute("data-map-view") as ViewKey);
  });

  deps.resetButton.addEventListener("click", () => chooseView("all"));

  deps.levelContainer.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-map-level]");
    if (!button) return;
    currentLevel = button.getAttribute("data-map-level") ?? "all";
    deps.applyLevel(currentLevel);
    paintLevelButtons();
    deps.persist({ queryLevel: currentLevel });
  });

  return {
    markCustom() {
      currentView = "custom";
      paintViewButtons();
    },
    restore(saved, options) {
      currentLevel = saved.queryLevel;
      deps.applyLevel(currentLevel);
      if (options.fitDefault) {
        deps.fitView("all");
        currentView = "all";
      } else {
        currentView = saved.view;
      }
      paintViewButtons();
      paintLevelButtons();
    },
    getView: () => currentView,
    getLevel: () => currentLevel,
  };
}
