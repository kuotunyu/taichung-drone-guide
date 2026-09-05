// A11 3D 地形測試:假 Map 物件驗證 enableTerrain/disableTerrain 呼叫的參數與條件邏輯
// (理由同其他 map/* 互動測試——不依賴真實 WebGL 渲染,尤其地形圖磚下載本身需要真的
// render loop 才會觸發,這個 session 的環境測不到,見 ACCEPTANCE.md A11 節)。
import { describe, expect, it, vi } from "vitest";
import { disableTerrain, enableTerrain, TERRAIN_SOURCE_ID } from "../src/map/layers/terrain.ts";

function createFakeMap(pitch: number, hasSource = false) {
  // getSource / addSource 是必要的:enableTerrain 現在會在第一次啟用時自行註冊
  // terrain source(計畫 11 Task 4——沒開 3D 就不該有地形 source)。
  let source: unknown = hasSource ? {} : undefined;
  return {
    setTerrain: vi.fn(),
    setSky: vi.fn(),
    getPitch: vi.fn(() => pitch),
    easeTo: vi.fn(),
    getSource: vi.fn(() => source),
    addSource: vi.fn(() => {
      source = {};
    }),
  };
}

describe("enableTerrain", () => {
  it("設定 terrain source 與誇張係數", () => {
    const map = createFakeMap(0);
    enableTerrain(map as never);
    expect(map.setTerrain).toHaveBeenCalledWith({ source: TERRAIN_SOURCE_ID, exaggeration: 1.5 });
  });

  it("第一次啟用時自行註冊 terrain source(啟動路徑不再預先註冊)", () => {
    const map = createFakeMap(0);
    enableTerrain(map as never);
    expect(map.addSource).toHaveBeenCalledTimes(1);
    expect(map.addSource).toHaveBeenCalledWith(TERRAIN_SOURCE_ID, expect.objectContaining({ type: "raster-dem" }));
  });

  it("source 已存在時不重複註冊(重複按 3D 不會炸)", () => {
    const map = createFakeMap(0, true);
    enableTerrain(map as never);
    expect(map.addSource).not.toHaveBeenCalled();
    expect(map.setTerrain).toHaveBeenCalledTimes(1);
  });

  it("同時設定天空", () => {
    const map = createFakeMap(0);
    enableTerrain(map as never);
    expect(map.setSky).toHaveBeenCalledTimes(1);
  });

  it("目前視角接近平面(pitch<45)時傾斜到 60 度,呈現地形起伏", () => {
    const map = createFakeMap(0);
    enableTerrain(map as never);
    expect(map.easeTo).toHaveBeenCalledWith({ pitch: 60, duration: 600 });
  });

  it("已經傾斜過(pitch>=45)時不重複呼叫 easeTo,避免打斷使用者已調整的視角", () => {
    const map = createFakeMap(50);
    enableTerrain(map as never);
    expect(map.easeTo).not.toHaveBeenCalled();
  });
});

describe("disableTerrain", () => {
  it("terrain 設為 null(清除地形)", () => {
    const map = createFakeMap(60);
    disableTerrain(map as never);
    expect(map.setTerrain).toHaveBeenCalledWith(null);
  });

  it("有傾斜角度時退回平面(pitch:0)", () => {
    const map = createFakeMap(60);
    disableTerrain(map as never);
    expect(map.easeTo).toHaveBeenCalledWith({ pitch: 0, duration: 600 });
  });

  it("已經是平面時不重複呼叫 easeTo", () => {
    const map = createFakeMap(0);
    disableTerrain(map as never);
    expect(map.easeTo).not.toHaveBeenCalled();
  });
});
