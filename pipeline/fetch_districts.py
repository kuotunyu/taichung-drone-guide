# -*- coding: utf-8 -*-
"""下載內政部國土測繪中心「鄉(鎮、市、區)界線」SHP,抽出臺中市 29 區。

來源:data.gov.tw/dataset/7441(政府資料開放授權第 1 版,TWD97 經緯度)
輸出:data/intermediate/moi/taichung-districts.json
    {"version": "...", "districts": [{"name", "code", "rings": [[[lon,lat],...], ...]}]}

僅首次(或 --force)下載;zip 快照留存於 data/raw/moi/。
用法:python fetch_districts.py [--force]
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import requests
import shapefile  # pyshp

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_DIR = PIPELINE_ROOT / "data" / "raw" / "moi"
OUT_DIR = PIPELINE_ROOT / "data" / "intermediate" / "moi"
OUT_PATH = OUT_DIR / "taichung-districts.json"

MOI_ZIP_URL = (
    "https://www.tgos.tw/tgos/VirtualDir/Product/3fe61d4a-ca23-4f45-8aca-4a536f40f290/"
    "鄉(鎮、市、區)界線1140318.zip"
)
MOI_VERSION = "1140318"
UA = "taichung-drone-guide-pipeline/0.1 (course project; contact: repo docs)"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    if OUT_PATH.exists() and not args.force:
        existing = json.loads(OUT_PATH.read_text("utf-8"))
        if existing.get("version") == MOI_VERSION:
            print(f"[skip] 已有 {MOI_VERSION} 版臺中區界:{OUT_PATH}")
            return 0

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = RAW_DIR / f"moi-districts-{MOI_VERSION}.zip"
    if not zip_path.exists() or args.force:
        print(f"[1/3] 下載 MOI 區界 zip:{MOI_ZIP_URL}")
        response = requests.get(MOI_ZIP_URL, headers={"User-Agent": UA}, timeout=300)
        response.raise_for_status()
        zip_path.write_bytes(response.content)
        print(f"  {len(response.content):,} bytes sha256={hashlib.sha256(response.content).hexdigest()[:16]}…")
    else:
        print(f"[1/3] 使用既有 zip:{zip_path}")

    print("[2/3] 解 zip 讀 SHP,過濾臺中市")
    with zipfile.ZipFile(zip_path) as bundle:
        names = bundle.namelist()
        # zip 內含主檔(TOWN_MOI_*)與補充特例檔(Town_Majia_Sanhe),取主檔
        shp_candidates = [n for n in names if n.lower().endswith(".shp") and "MOI" in n.upper()]
        if len(shp_candidates) != 1:
            raise RuntimeError(f"主 SHP 辨識失敗:{[n for n in names if n.lower().endswith('.shp')]}")
        shp_name = shp_candidates[0]
        base = shp_name[:-4]
        shp = io.BytesIO(bundle.read(base + ".shp"))
        dbf = io.BytesIO(bundle.read(base + ".dbf"))
        shx = io.BytesIO(bundle.read(base + ".shx"))
        cpg_name = base + ".cpg"
        encoding = "utf-8"
        if cpg_name in names:
            encoding = bundle.read(cpg_name).decode("ascii", "ignore").strip() or "utf-8"
            if encoding.upper() in ("BIG5", "950"):
                encoding = "big5"
    reader = shapefile.Reader(shp=shp, dbf=dbf, shx=shx, encoding=encoding)
    fields = [f[0] for f in reader.fields[1:]]
    print(f"  SHP 欄位:{fields}(encoding={encoding})")

    name_field = next(f for f in fields if "TOWNNAME" in f.upper())
    code_field = next(f for f in fields if "TOWNCODE" in f.upper())
    county_field = next(f for f in fields if "COUNTYNAME" in f.upper())

    districts = []
    for record in reader.iterShapeRecords():
        attrs = dict(zip(fields, record.record))
        if attrs[county_field] != "臺中市":
            continue
        geo = record.shape.__geo_interface__  # Polygon 或 MultiPolygon
        if geo["type"] == "Polygon":
            rings = [list(map(list, ring)) for ring in geo["coordinates"]]
        else:  # MultiPolygon → 攤平各 polygon 的環(組裝端用 shapely 重建)
            rings = None
        districts.append(
            {
                "name": attrs[name_field],
                "code": str(attrs[code_field]),
                "geometry": geo,
            }
        )

    if len(districts) != 29:
        print(f"[stop] 臺中市區數 {len(districts)}(預期 29),欄位或資料異常", file=sys.stderr)
        return 2

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(
        json.dumps(
            {
                "version": MOI_VERSION,
                "source": MOI_ZIP_URL,
                "license": "政府資料開放授權條款第1版(內政部國土測繪中心)",
                "generatedAt": datetime.now(timezone.utc).isoformat(),
                "districts": districts,
            },
            ensure_ascii=False,
        ),
        "utf-8",
    )
    print(f"[3/3] 輸出 {len(districts)} 區:{OUT_PATH}")
    for district in sorted(districts, key=lambda d: d["code"])[:5]:
        print(f"  {district['code']} {district['name']}")
    print("  …")
    return 0


if __name__ == "__main__":
    sys.exit(main())
