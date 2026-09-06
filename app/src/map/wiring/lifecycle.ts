// mountMap 的兩段式生命週期樣板(計畫 12 引入、計畫 14 抽出來)。
//
// 為什麼要兩段:底圖(OpenFreeMap)不可達時 style.load 永遠不來。接手時整個 mountMap
// 都排在它後面,於是 GPS 判定、場域下拉、搜尋這些根本不需要底圖的功能也一起不初始化,
// 使用者看到「地圖載入失敗」就以為整個工具壞了(docs/ROADMAP.md R2-P2-4)。

/** 圖層還沒加時呼叫 setFeatureState / setFilter 會拋錯,所以那類動作先排隊。 */
export interface LayerGate {
  /** 圖層就緒就直接做,否則排隊等 markReady */
  whenReady(action: () => void): void;
  /** 圖層加完後呼叫:把排隊的動作依序做完,之後的 whenReady 直接執行 */
  markReady(): void;
}

export function createLayerGate(): LayerGate {
  let ready = false;
  const pending: (() => void)[] = [];
  return {
    whenReady(action) {
      if (ready) action();
      else pending.push(action);
    },
    markReady() {
      ready = true;
      for (const action of pending) action();
      pending.length = 0;
    },
  };
}

/** 只用到 MapLibre 的這兩個成員,方便用假物件測。 */
export interface StyleAwareMap {
  isStyleLoaded(): boolean | void;
  once(type: "style.load", listener: () => void): unknown;
}

/**
 * 等底圖 style 就緒,但不無限等。回傳 true 表示逾時了(呼叫端要對使用者明說,
 * 第 6 節規則 5:不能靜默),並且**仍然要繼續 await styleReady**——底圖之後真的
 * 到了還是要把圖層補上。
 */
export function waitForStyle(map: StyleAwareMap, timeoutMs: number): { ready: Promise<void>; timedOut: Promise<boolean> } {
  const ready = new Promise<void>((resolve) => {
    if (map.isStyleLoaded()) resolve();
    else map.once("style.load", () => resolve());
  });
  const timedOut = Promise.race([
    ready.then(() => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(true), timeoutMs)),
  ]);
  return { ready, timedOut };
}
