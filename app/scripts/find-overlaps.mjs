// 找出交付資料裡互相重疊的法律範圍(市府場域 x 市府場域、市府場域 x 民航局空域),
// 並對每一對印出一個同時落在兩者內的樣本點。給 e2e/mapMultiHit.spec.ts 用。
// 存在的理由:E2E 需要一個「同時落在兩個法律範圍內」的已知座標,用猜的會做出一條
// 測不到東西的測試。用法(於 app/):node scripts/find-overlaps.mjs
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(resolve(here, "../public/data", name), "utf8"));
const zones = read("no-fly-zones.geojson").features.map((f) => ({
  kind: "zone",
  id: f.properties.id,
  name: f.properties.name,
  f,
}));
const caa = read("caa-airspace.geojson").features.map((f) => ({
  kind: "caa",
  id: f.properties.name,
  name: f.properties.name,
  f,
}));
const all = [...zones, ...caa];

function bbox(feature) {
  const rings =
    feature.geometry.type === "Polygon" ? feature.geometry.coordinates : feature.geometry.coordinates.flat();
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
  }
  return [minLon, minLat, maxLon, maxLat];
}
const boxes = all.map((item) => bbox(item.f));
const inside = (pt, item) => booleanPointInPolygon(pt, item.f.geometry);

const found = [];
for (let i = 0; i < all.length; i += 1) {
  for (let j = i + 1; j < all.length; j += 1) {
    const a = boxes[i];
    const b = boxes[j];
    if (a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]) continue; // bbox 不交
    const minLon = Math.max(a[0], b[0]);
    const maxLon = Math.min(a[2], b[2]);
    const minLat = Math.max(a[1], b[1]);
    const maxLat = Math.min(a[3], b[3]);
    // 在 bbox 交集裡撒 12x12 網格,找第一個同時落在兩者內的點
    let sample = null;
    outer: for (let gx = 1; gx < 12; gx += 1) {
      for (let gy = 1; gy < 12; gy += 1) {
        const pt = [minLon + ((maxLon - minLon) * gx) / 12, minLat + ((maxLat - minLat) * gy) / 12];
        if (inside(pt, all[i]) && inside(pt, all[j])) {
          sample = pt;
          break outer;
        }
      }
    }
    if (sample) found.push({ a: all[i], b: all[j], sample });
  }
}
const crossKind = found.filter((p) => p.a.kind !== p.b.kind);
console.log(`重疊對:${found.length}(其中 市府 x 民航局:${crossKind.length})`);
console.log("\n--- 市府場域 x 民航局空域(優先給 E2E 用,罰則差一個量級)---");
for (const { a, b, sample } of crossKind.slice(0, 10)) {
  console.log(`  [${a.kind}] ${a.id} ${a.name}  x  [${b.kind}] ${b.id} ${b.name}`);
  console.log(`      樣本點 lon=${sample[0].toFixed(6)} lat=${sample[1].toFixed(6)}`);
}
console.log("\n--- 其餘(同類重疊)---");
for (const { a, b, sample } of found.filter((p) => p.a.kind === p.b.kind).slice(0, 5)) {
  console.log(`  [${a.kind}] ${a.id} ${a.name}  x  [${b.kind}] ${b.id} ${b.name}`);
  console.log(`      樣本點 lon=${sample[0].toFixed(6)} lat=${sample[1].toFixed(6)}`);
}
if (!found.length) console.log("(沒有任何重疊——Task 2 的 E2E 要改用行政區 + 場域的組合)");
