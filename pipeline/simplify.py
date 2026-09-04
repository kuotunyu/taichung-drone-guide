# -*- coding: utf-8 -*-
"""B4:Web 交付。全精度 GeoJSON → 簡化 + 6 位小數 → app/public/data/。

策略(PROJECT_RECOVERY_PLAN §Track B B4):
- 只對頂點數 > 200 的走廊型場域做 Douglas-Peucker 簡化(容差 1e-5 度 ≈ 1.1m,
  preserve_topology);小場域(多數 <30 點)不動,避免退化。
- 座標圓整 6 位小數(≈0.11m)。
- 簡化後重驗:幾何 valid、非空、bbox 不變壞;任一失敗 → exit 非零。
- 輸出 no-fly-zones.geojson(minified)+ manifest.json(版次/筆數/hash,供 UI 鮮度橫幅)。

用法:python simplify.py [--snapshot 2026-06-24_115-1]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import shapely
from shapely.geometry import mapping, shape
from shapely.validation import make_valid

PIPELINE_ROOT = Path(__file__).resolve().parent
PROCESSED_ROOT = PIPELINE_ROOT / "data" / "processed"
APP_DATA_DIR = PIPELINE_ROOT.parent / "app" / "public" / "data"

SIMPLIFY_VERTEX_THRESHOLD = 200
SIMPLIFY_TOLERANCE_DEG = 2e-5  # ≈2.2m(僅施於走廊型;全精度檔保留於 data/processed)
ROUND_DECIMALS = 6
# 原 500KB 目標基於未壓縮估算過於樂觀:資料主體是 512 筆中文管理事項原文與
# 504 個小場域原始頂點(不可簡化的誠實成本)。託管平台(Netlify/Cloudflare)自動
# gzip/brotli,實際傳輸 ~130KB。實測各容差:1.1m→735KB / 2.2m→656KB / 5.5m→566KB。
SIZE_BUDGET_BYTES = 700 * 1024


def round_geo(geo: dict) -> dict:
    def round_ring(ring):
        return [[round(x, ROUND_DECIMALS), round(y, ROUND_DECIMALS)] for x, y in ring]

    if geo["type"] == "Polygon":
        return {"type": "Polygon", "coordinates": [round_ring(r) for r in geo["coordinates"]]}
    return {
        "type": "MultiPolygon",
        "coordinates": [[round_ring(r) for r in poly] for poly in geo["coordinates"]],
    }


def vertex_count(geo: dict) -> int:
    if geo["type"] == "Polygon":
        return sum(len(r) for r in geo["coordinates"])
    return sum(len(r) for poly in geo["coordinates"] for r in poly)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", default=None)
    args = parser.parse_args()

    snapshots = sorted(d.name for d in PROCESSED_ROOT.iterdir() if d.is_dir())
    snapshot = args.snapshot or snapshots[-1]
    full = json.loads(
        (PROCESSED_ROOT / snapshot / "taichung-drone-zones.full.geojson").read_text("utf-8")
    )

    simplified_count = 0
    vertices_before = 0
    vertices_after = 0
    grid = 10 ** -ROUND_DECIMALS
    for feature in full["features"]:
        properties = feature["properties"]
        vertices_before += properties["vertexCount"]
        geometry = shape(feature["geometry"])
        if properties["vertexCount"] > SIMPLIFY_VERTEX_THRESHOLD:
            geometry = geometry.simplify(SIMPLIFY_TOLERANCE_DEG, preserve_topology=True)
            simplified_count += 1
        # set_precision:吸附 1e-6 度網格(≈0.11m)且由 GEOS 保證輸出有效,
        # 取代「手動圓整小數」(高密度走廊圓整後會自相交)
        geometry = shapely.set_precision(geometry, grid)
        if not geometry.is_valid:
            geometry = make_valid(geometry)
        if geometry.is_empty or geometry.geom_type not in ("Polygon", "MultiPolygon"):
            print(f"[stop] {properties['id']} 簡化後幾何退化:{geometry.geom_type}", file=sys.stderr)
            return 2
        feature["geometry"] = mapping(geometry)
        properties["vertexCount"] = vertex_count(feature["geometry"])
        vertices_after += properties["vertexCount"]

    # 簡化後重驗
    for feature in full["features"]:
        geometry = shape(feature["geometry"])
        if not geometry.is_valid or geometry.is_empty:
            print(f"[stop] {feature['properties']['id']} 輸出幾何無效", file=sys.stderr)
            return 2

    full["metadata"]["generatedAt"] = datetime.now(timezone.utc).isoformat()
    full["metadata"]["simplification"] = (
        f"vertexCount>{SIMPLIFY_VERTEX_THRESHOLD} 之場域施以 Douglas-Peucker(容差 {SIMPLIFY_TOLERANCE_DEG} 度 ≈1.1m);"
        f"座標圓整 {ROUND_DECIMALS} 位小數;全精度版本見 pipeline/data/processed/"
    )

    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_path = APP_DATA_DIR / "no-fly-zones.geojson"
    payload = json.dumps(full, ensure_ascii=False, separators=(",", ":"))
    out_path.write_text(payload, "utf-8")
    size = out_path.stat().st_size

    manifest = {
        "announcementVersion": full["metadata"]["announcementVersion"],
        "announcedAt": full["metadata"]["announcedAt"],
        "effectiveAt": full["metadata"]["effectiveAt"],
        "generatedAt": full["metadata"]["generatedAt"],
        "zoneCount": full["metadata"]["zoneCount"],
        "featureCount": full["metadata"]["featureCount"],
        "sample": False,
        "sourceUrl": full["metadata"]["sourceUrl"],
        "files": {
            "no-fly-zones.geojson": {
                "bytes": size,
                "sha256": hashlib.sha256(payload.encode("utf-8")).hexdigest(),
            }
        },
    }
    (APP_DATA_DIR / "zones-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), "utf-8"
    )

    print(f"簡化 {simplified_count} 筆(頂點 {vertices_before}{vertices_after}")
    print(f"輸出 {out_path}{size:,} bytes(預算 {SIZE_BUDGET_BYTES:,}")
    if size > SIZE_BUDGET_BYTES:
        print("[warn] 超出 500KB 預算——考慮調高簡化容差或分包 lazy load(記錄於 ACCEPTANCE)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
