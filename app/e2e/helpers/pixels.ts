// 讀截圖像素。Playwright 本身不解 PNG,把 locator.screenshot({ scale: "css" }) 的圖丟回頁面用 canvas 讀
// (scale: "css" 讓 1 CSS px = 1 像素,iPhone 13 的 dpr 2 才不會把座標弄成兩倍)。
// 用途:MapLibre 的縮放與 ⓘ 圖示是 background-image 的 SVG,computed style 量不到它的顏色。
import type { Page } from "@playwright/test";
import type { Rgba } from "./contrast.ts";

export async function samplePixels(
  page: Page,
  png: Buffer,
  points: ReadonlyArray<readonly [number, number]>,
): Promise<Rgba[]> {
  const raw = await page.evaluate(
    async ({ data, points }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return points.map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data));
    },
    { data: png.toString("base64"), points: points.map(([x, y]) => [x, y] as [number, number]) },
  );
  return raw.map(([r, g, b, a]) => ({ r: r!, g: g!, b: b!, a: a! / 255 }));
}
