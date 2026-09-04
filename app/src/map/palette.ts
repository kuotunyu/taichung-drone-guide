// 地圖色票的唯一來源。
//
// 接手前的問題(2026-09-05 稽核):
// - officialZones.ts 的 COLOR_PROHIBITED 與 markers.ts 的 COLOR_EXTREME 是同一個 #c63e35,
//   但前者是法律效力的禁飛範圍、後者是教學示意標記,兩者長得一模一樣。
// - COLOR_ALTITUDE 與 COLOR_CONDITIONAL 也是同一個 hex,而檔案註解卻寫著
//   「顏色故意選用不同飽和度以區隔」——那句話與程式碼不符。
// - 所有地圖顏色都寫死在各層檔案裡,tokens.css 的 --map-* 變數一個都沒被引用,
//   深色模式下 districts 的 text-color 停在近黑,區名幾乎看不見。
//
// 現在四類東西各有自己的色系,並且都有深色變體:
//   市府公告(法律)   紅 / 琥珀 / 藍綠 / 紫 / 灰   —— 實線外框
//   民航局空域(法律) 洋紅 / 橙                    —— 虛線外框,色系刻意更「燙」
//   風險標記(教學)   石板藍單一色系,以深淺表示等級 —— 不與任何法律圖層搶紅色
//   GPS 查詢點       高飽和藍 + 白環,單點
//
// tokens.css 有一組對應的 --map-swatch-* 供圖例使用;
// tests/palette.test.ts 會斷言兩邊完全一致,避免日後只改一邊。

export type MapTheme = "light" | "dark";

export interface MapPalette {
  official: {
    prohibited: string;
    altitude: string;
    conditional: string;
    eventRestricted: string;
    other: string;
  };
  caa: {
    prohibited: string;
    altitude: string;
    other: string;
  };
  marker: {
    extreme: string;
    high: string;
    medium: string;
    low: string;
    stroke: string;
  };
  district: {
    selected: string;
    hover: string;
    line: string;
    label: string;
    labelHalo: string;
  };
  gps: {
    fill: string;
    stroke: string;
  };
}

export const MAP_PALETTE: Record<MapTheme, MapPalette> = {
  light: {
    official: {
      prohibited: "#c0392b",
      altitude: "#b26a00",
      conditional: "#0f7d6d",
      eventRestricted: "#7a4fb5",
      other: "#6b7a77",
    },
    caa: { prohibited: "#a3125a", altitude: "#d1631a", other: "#4a5a68" },
    marker: {
      extreme: "#33566e",
      high: "#4d7a94",
      medium: "#7aa3b8",
      low: "#a7c0cc",
      stroke: "#ffffff",
    },
    district: {
      selected: "#008b7a",
      hover: "#42d9bd",
      line: "#496164",
      label: "#101918",
      labelHalo: "#ffffff",
    },
    gps: { fill: "#2f6fed", stroke: "#ffffff" },
  },
  dark: {
    official: {
      prohibited: "#ff7a6e",
      altitude: "#ffbe55",
      conditional: "#3fd2b8",
      eventRestricted: "#c39bf0",
      other: "#9fb2ad",
    },
    caa: { prohibited: "#ff6fae", altitude: "#ffa05c", other: "#93a8b8" },
    marker: {
      extreme: "#9fc8dd",
      high: "#7fb0c9",
      medium: "#5f8ea6",
      low: "#4a6b78",
      stroke: "#0b1110",
    },
    district: {
      selected: "#45d4ba",
      hover: "#2f9e8c",
      line: "#7a969a",
      label: "#f2fbf8",
      labelHalo: "#0b1110",
    },
    gps: { fill: "#7fa8ff", stroke: "#0b1110" },
  },
};

export function currentMapTheme(): MapTheme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

export function paletteFor(theme: MapTheme): MapPalette {
  return MAP_PALETTE[theme];
}
