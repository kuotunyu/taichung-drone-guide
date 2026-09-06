// A8 GPS 查詢點標記:假 Map/Source 物件驗證 setData 收到正確的 GeoJSON(理由同其他
// map/* 互動測試——不依賴真實 WebGL 渲染)。
import { describe, expect, it, vi } from "vitest";
import { GPS_MARKER_SOURCE_ID, setGpsMarkerPoint } from "../src/map/layers/gpsMarker.ts";

function createFakeMap() {
  const setData = vi.fn();
  return {
    getSource: vi.fn((id: string) => (id === GPS_MARKER_SOURCE_ID ? { setData } : undefined)),
    _setData: setData,
  };
}

describe("setGpsMarkerPoint", () => {
  it("傳入座標時,setData 收到單一 Point feature", () => {
    const map = createFakeMap();
    setGpsMarkerPoint(map as never, [120.65, 24.16]);
    expect(map._setData).toHaveBeenCalledWith({
      type: "FeatureCollection",
      features: [{ type: "Feature", geometry: { type: "Point", coordinates: [120.65, 24.16] }, properties: {} }],
    });
  });

  it("傳入 null 時,setData 收到空 FeatureCollection(清除標記)", () => {
    const map = createFakeMap();
    setGpsMarkerPoint(map as never, null);
    expect(map._setData).toHaveBeenCalledWith({ type: "FeatureCollection", features: [] });
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("setGpsMarkerPoint 對底圖未就緒的防禦", { timeout: 20_000 }, () => {
  it("source 尚未存在(底圖未就緒、圖層還沒加)時不拋錯、不做事", async () => {
    const { setGpsMarkerPoint } = await import("../src/map/layers/gpsMarker.ts");
    const map = { getSource: () => undefined };
    expect(() => setGpsMarkerPoint(map as never, [120.6, 24.2])).not.toThrow();
  });
});

// 動態 import 的 transform 成本算進這條測試的 timeout,機器忙時會破 vitest 預設的 5000ms(第 4 節 R2-P1-7)。
describe("addGpsMarkerLayer 的圖層契約", { timeout: 20_000 }, () => {
  it("註冊一個空的 geojson source 與一個 circle 圖層(不帶 promoteId:只有一個點,沒有 feature-state)", async () => {
    const { addGpsMarkerLayer, GPS_MARKER_LAYER_ID, GPS_MARKER_SOURCE_ID } = await import(
      "../src/map/layers/gpsMarker.ts"
    );
    const { MAP_PALETTE } = await import("../src/map/palette.ts");
    const map = { addSource: vi.fn(), addLayer: vi.fn() };
    addGpsMarkerLayer(map as never, MAP_PALETTE.light);
    expect(map.addSource).toHaveBeenCalledTimes(1);
    const [sourceId, sourceSpec] = map.addSource.mock.calls[0]!;
    expect(sourceId).toBe(GPS_MARKER_SOURCE_ID);
    expect(sourceSpec).not.toHaveProperty("promoteId");
    expect(sourceSpec.data.features).toEqual([]);
    expect(map.addLayer).toHaveBeenCalledTimes(1);
    const layer = map.addLayer.mock.calls[0]![0];
    expect(layer.id).toBe(GPS_MARKER_LAYER_ID);
    expect(layer.type).toBe("circle");
    expect(layer.source).toBe(GPS_MARKER_SOURCE_ID);
  });
});
