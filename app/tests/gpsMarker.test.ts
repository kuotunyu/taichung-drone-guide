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

describe("setGpsMarkerPoint 對底圖未就緒的防禦", () => {
  it("source 尚未存在(底圖未就緒、圖層還沒加)時不拋錯、不做事", async () => {
    const { setGpsMarkerPoint } = await import("../src/map/layers/gpsMarker.ts");
    const map = { getSource: () => undefined };
    expect(() => setGpsMarkerPoint(map as never, [120.6, 24.2])).not.toThrow();
  });
});
