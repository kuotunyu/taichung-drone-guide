// Geolocation API 的 Promise 包裝(Phase A8)。獨立成小模組是為了能在 jsdom 下
// mock `navigator.geolocation` 測試錯誤分支(拒絕權限/逾時/不支援),不必真的觸發瀏覽器定位。
export interface GeolocatedPoint {
  lon: number;
  lat: number;
  accuracy: number;
}

/** 統一錯誤訊息:對應瀏覽器 GeolocationPositionError 的三種 code,以及環境不支援定位 API 的情形。 */
export function geolocationErrorMessage(error: unknown): string {
  if (error instanceof Error && !("code" in error)) return error.message;
  const code = (error as { code?: number } | null)?.code;
  if (code === 1) return "您拒絕了定位權限,請改用點擊地圖查詢。";
  if (code === 2) return "目前無法取得您的位置(定位訊號不足),請改用點擊地圖查詢。";
  if (code === 3) return "定位逾時,請改用點擊地圖查詢。";
  return "定位發生未知錯誤,請改用點擊地圖查詢。";
}

export function getCurrentPosition(): Promise<GeolocatedPoint> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("此瀏覽器不支援定位功能,請改用點擊地圖查詢。"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lon: position.coords.longitude,
          lat: position.coords.latitude,
          accuracy: position.coords.accuracy,
        });
      },
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  });
}
