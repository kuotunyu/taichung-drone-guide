// GeoJSON 資產載入層。districts.geojson / no-fly-zones.geojson 是 public/ 下的靜態檔案
// (pipeline 產出,不隨 bundle 打包),執行期用 fetch 讀取並經 zod 驗證,失敗時明確拋錯而非
// 靜默吞掉——地圖圖層寧可顯式報錯,也不要用損毀資料默默渲染。
import type { z } from "zod";

export class DataLoadError extends Error {
  readonly url: string;

  constructor(url: string, cause: unknown) {
    super(`載入資料失敗:${url}`, { cause });
    this.name = "DataLoadError";
    this.url = url;
  }
}

export async function loadValidatedGeoJson<T>(url: string, schema: z.ZodType<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new DataLoadError(url, error);
  }
  if (!response.ok) {
    throw new DataLoadError(url, new Error(`HTTP ${response.status}`));
  }
  // Cloudflare Pages 在沒有 404.html 時會把任何不存在的路徑回成 index.html + 200;
  // 就算 404.html 已經放了,這道防線也留著——JSON 端點拿到 HTML 就是錯,寧可明確拋錯
  // 也不要讓 SyntaxError 的訊息把人引去查 JSON 格式。
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/html")) {
    throw new DataLoadError(
      url,
      new Error(`收到 HTML 而非 JSON(content-type: ${contentType})——路徑可能不存在,被伺服器 fallback 成首頁`),
    );
  }
  const json: unknown = await response.json();
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new DataLoadError(url, parsed.error);
  }
  return parsed.data;
}
