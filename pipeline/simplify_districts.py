# -*- coding: utf-8 -*-
"""A5:MOI 29 區界(fetch_districts.py 中間產物)簡化為 web 交付 GeoJSON。

輸入:data/intermediate/moi/taichung-districts.json(47,429 頂點,1.97MB,MOI 1140318 原始精度)
輸出:app/public/data/districts.geojson

策略:shapely.simplify(Douglas-Peucker, preserve_topology)逐區獨立簡化 + 座標圓整 6 位小數。
逐區獨立簡化不保證相鄰行政區共享邊界頂點完全重合(非 topology-preserving 多邊形簡化),
但本圖層用途是「城市尺度底圖 + 點選互動」,肉眼可見的邊界縫隙在容差(~5m)下可忽略;
515 處官方場域圖層(精度攸關法律文字)不受影響,精度需求不同。

properties 保留 legacy taichungDistrictMap 的 group 分類(urban/hills/mountain/coast),
供 A5 五組預設視角(全臺中/海線/都會/山城/和平)以成員區聯集 bounds 計算。

用法:python simplify_districts.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import shapely
from shapely.geometry import mapping, shape

PIPELINE_ROOT = Path(__file__).resolve().parent
INTERMEDIATE_PATH = PIPELINE_ROOT / "data" / "intermediate" / "moi" / "taichung-districts.json"
APP_DATA_DIR = PIPELINE_ROOT.parent / "app" / "public" / "data"

SIMPLIFY_TOLERANCE_DEG = 1e-4  # ≈11m,城市尺度底圖(點選互動用,非精度攸關圖層)可接受
ROUND_DECIMALS = 6

# 原樣移植自 legacy js/data.js taichungDistrictMap.districts 的 group 分類(2026-07-03 抽取確認)
DISTRICT_GROUPS = {
    "urban": ["中區", "東區", "南區", "西區", "北區", "西屯區", "南屯區", "北屯區", "潭子區", "烏日區", "太平區", "大里區"],
    "hills": ["豐原區", "后里區", "神岡區", "大雅區"],
    "mountain": ["東勢區", "新社區", "石岡區", "霧峰區", "和平區"],
    "coast": ["大甲區", "清水區", "沙鹿區", "梧棲區", "外埔區", "大安區", "大肚區", "龍井區"],
}
NAME_TO_GROUP = {name: group for group, names in DISTRICT_GROUPS.items() for name in names}


def main() -> int:
    data = json.loads(INTERMEDIATE_PATH.read_text("utf-8"))
    districts = data["districts"]
    if len(districts) != 29:
        print(f"[stop] 區數 {len(districts)}(預期 29)", file=sys.stderr)
        return 2
    missing_group = [d["name"] for d in districts if d["name"] not in NAME_TO_GROUP]
    if missing_group:
        print(f"[stop] 無法歸類分組:{missing_group}", file=sys.stderr)
        return 2

    features = []
    vertices_before = vertices_after = 0
    grid = 10 ** -ROUND_DECIMALS
    for district in districts:
        geometry = shape(district["geometry"])
        vertices_before += sum(len(ring.coords) for ring in [geometry.exterior, *geometry.interiors])
        simplified = geometry.simplify(SIMPLIFY_TOLERANCE_DEG, preserve_topology=True)
        simplified = shapely.set_precision(simplified, grid)
        if not simplified.is_valid or simplified.is_empty:
            print(f"[stop] {district['name']} 簡化後幾何無效", file=sys.stderr)
            return 2
        geo = mapping(simplified)
        if geo["type"] == "Polygon":
            vertices_after += sum(len(ring) for ring in geo["coordinates"])
        else:
            vertices_after += sum(len(ring) for poly in geo["coordinates"] for ring in poly)
        features.append(
            {
                "type": "Feature",
                "geometry": geo,
                "properties": {
                    "name": district["name"],
                    "code": district["code"],
                    "group": NAME_TO_GROUP[district["name"]],
                },
            }
        )

    collection = {
        "type": "FeatureCollection",
        "metadata": {
            "source": data["source"],
            "sourceVersion": data["version"],
            "license": data["license"],
            "simplification": f"Douglas-Peucker 容差 {SIMPLIFY_TOLERANCE_DEG} 度(≈3.3m)+ 座標圓整 {ROUND_DECIMALS} 位小數",
        },
        "features": features,
    }

    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_path = APP_DATA_DIR / "districts.geojson"
    payload = json.dumps(collection, ensure_ascii=False, separators=(",", ":"))
    out_path.write_text(payload, "utf-8")

    print(f"29 區簡化完成:頂點 {vertices_before}{vertices_after}(減少 {100 * (1 - vertices_after / vertices_before):.0f}%)")
    print(f"輸出 {out_path}{out_path.stat().st_size:,} bytes")
    for group, names in DISTRICT_GROUPS.items():
        print(f"  {group}: {len(names)} 區")
    return 0


if __name__ == "__main__":
    sys.exit(main())
