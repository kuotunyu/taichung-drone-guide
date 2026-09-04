# -*- coding: utf-8 -*-
"""C1:把民航局 dronegis 原始快照整理成前端可消費的臺中空域圖層。

輸入:data/raw/caa/<日期>/uav-fs-ryg.geojson.gz(fetch_caa.py 產出)
     data/intermediate/moi/taichung-districts.json(行政區界,用來裁定臺中相關性)
輸出:app/public/data/caa-airspace.geojson + app/public/data/caa-manifest.json

篩選規則(每一條都是有意識的取捨,不是預設值):

1. 排除「縣市政府限制使用範圍」。這 808 筆是各縣市政府自己公告的區域,其中臺中的
   部分本專案已由市府 PDF 自行解析(no-fly-zones.geojson),重複上圖只會讓使用者
   分不清哪一份才是權威來源。這些資料改用於 crosscheck.py 做對帳。
2. 排除綠區(試辦開放區)。本工具的立場是標示限制、不核發許可;把一塊區域畫成綠色
   等同暗示「這裡可以飛」,與全站「絕不輸出可以飛/合法」的原則牴觸。此決定寫入
   coverageNote,不是靜默丟棄。
3. 只保留幾何與臺中市界相交者。原始查詢用的是 bbox,會掃進彰化、南投、苗栗甚至
   花蓮的圖徵。ArcGIS 的 GeoJSON 輸出把 countyname / 有效日期 等欄位一律回成 null,
   無法用屬性過濾,故改以幾何裁定。

用法:python assemble_caa.py [--snapshot 2026-09-04]
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

from assemble import assign_districts, load_districts

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_CAA_ROOT = PIPELINE_ROOT / "data" / "raw" / "caa"
APP_DATA_DIR = PIPELINE_ROOT.parent / "app" / "public" / "data"

EXCLUDED_CATEGORY = "縣市政府限制使用範圍"
EXCLUDED_COLOR = "綠區"
ROUND_DECIMALS = 6

SEVERITY_BY_COLOR = {"紅區": "prohibited", "黃區": "altitude"}

COVERAGE_NOTE = (
    "交通部民航局 dronegis 官方圖資中,與臺中市相交且非由縣市政府公告的空域範圍。"
    "涵蓋機場四周禁止施放範圍、機場四周 200 呎以上禁止施放範圍與飛航情報限航區。"
    "已排除:(a) 縣市政府限制使用範圍——臺中部分由本專案自市府公告 PDF 另行解析;"
    "(b) 綠區試辦開放區——本工具只標示限制、不表示任何地點可以飛行。"
    "本圖層不等於完整空域資訊,臨時管制、演習公告與各項飛行規定仍須另行查詢官方系統。"
)


class CaaAssembleError(RuntimeError):
    pass


def latest_snapshot() -> str:
    names = sorted(d.name for d in RAW_CAA_ROOT.iterdir() if d.is_dir())
    if not names:
        raise CaaAssembleError(f"{RAW_CAA_ROOT} 下沒有快照,請先執行 fetch_caa.py")
    return names[-1]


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


def clean(value) -> str:
    if value is None:
        return ""
    return str(value).strip()


def main() -> int:
    parser = argparse.ArgumentParser(description="整理民航局空域圖層(C1)")
    parser.add_argument("--snapshot", default=None)
    args = parser.parse_args()

    snapshot = args.snapshot or latest_snapshot()
    snapshot_dir = RAW_CAA_ROOT / snapshot
    print(f"[1/4] 讀取快照 {snapshot}")

    with gzip.open(snapshot_dir / "uav-fs-ryg.geojson.gz", "rt", encoding="utf-8") as handle:
        raw = json.load(handle)
    source = json.loads((snapshot_dir / "source.json").read_text("utf-8"))
    districts = load_districts()
    taichung = unary_union([d["geom"] for d in districts])
    print(f"  原始 {len(raw['features'])} 筆 / 行政區 {len(districts)}")

    stats = {"total": len(raw["features"]), "countyZone": 0, "green": 0, "outsideTaichung": 0, "kept": 0}
    features: list[dict] = []

    for item in raw["features"]:
        properties = item.get("properties") or {}
        category = clean(properties.get("空域類別名稱"))
        color = clean(properties.get("空域顏色"))

        if category == EXCLUDED_CATEGORY:
            stats["countyZone"] += 1
            continue
        if color == EXCLUDED_COLOR:
            stats["green"] += 1
            continue

        geometry = shape(item["geometry"])
        if not geometry.is_valid:
            geometry = make_valid(geometry)
        if not geometry.intersects(taichung):
            stats["outsideTaichung"] += 1
            continue

        geo = round_geo(mapping(geometry))
        primary, touching = assign_districts(geometry, districts)
        name = clean(properties.get("空域名稱"))
        if not name:
            raise CaaAssembleError(
                f"保留的圖徵缺空域名稱(類別={category!r} 顏色={color!r})——"
                "無名稱的區域無法在 UI 上誠實說明,請人工確認後再決定是否納入"
            )
        features.append(
            {
                "type": "Feature",
                "geometry": geo,
                "properties": {
                    "name": name,
                    "category": category,
                    "color": color,
                    "severity": SEVERITY_BY_COLOR.get(color, "other"),
                    "authority": clean(properties.get("主管機關名稱")),
                    "coordAuthority": clean(properties.get("會商機關名稱")),
                    "contact": clean(properties.get("聯絡方式")),
                    "description": clean(properties.get("空域說明")),
                    "penalty": clean(properties.get("罰則")),
                    "district": primary,
                    "districts": touching,
                    "vertexCount": vertex_count(geo),
                },
            }
        )
        stats["kept"] += 1

    if not features:
        raise CaaAssembleError("篩選後沒有任何圖徵——篩選條件或上游資料可能已變,請人工確認")

    features.sort(key=lambda f: (f["properties"]["color"] != "紅區", f["properties"]["name"]))

    collection = {
        "type": "FeatureCollection",
        "metadata": {
            "schemaVersion": "1",
            "jurisdiction": "臺中市",
            "layerTitle": "交通部民航局空域範圍",
            "source": "交通部民用航空局 dronegis ArcGIS FeatureServer(UAV_fs_ryg)",
            "sourceUrl": "https://dronegis.caa.gov.tw/",
            "serviceUrl": f"{source['meta']['serviceRoot']}/{source['meta']['layer']}/FeatureServer/{source['meta']['layerId']}",
            "fetchedAt": source["meta"]["fetchedAt"],
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "featureCount": len(features),
            "filterStats": stats,
            "coverageNote": COVERAGE_NOTE,
        },
        "features": features,
    }

    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_path = APP_DATA_DIR / "caa-airspace.geojson"
    payload = json.dumps(collection, ensure_ascii=False, separators=(",", ":"))
    out_path.write_text(payload, "utf-8")
    size = out_path.stat().st_size
    gzip_size = len(gzip.compress(payload.encode("utf-8"), 9))

    manifest = {
        "schemaVersion": "1",
        "layerTitle": collection["metadata"]["layerTitle"],
        "source": collection["metadata"]["source"],
        "sourceUrl": collection["metadata"]["sourceUrl"],
        "serviceUrl": collection["metadata"]["serviceUrl"],
        "fetchedAt": collection["metadata"]["fetchedAt"],
        "generatedAt": collection["metadata"]["generatedAt"],
        "featureCount": len(features),
        "colorCounts": {
            color: sum(1 for f in features if f["properties"]["color"] == color)
            for color in sorted({f["properties"]["color"] for f in features})
        },
        "coverageNote": COVERAGE_NOTE,
        "files": {
            "caa-airspace.geojson": {
                "bytes": size,
                "gzipBytes": gzip_size,
                "sha256": hashlib.sha256(payload.encode("utf-8")).hexdigest(),
            }
        },
    }
    (APP_DATA_DIR / "caa-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), "utf-8"
    )

    print(f"[2/4] 篩選:縣市政府範圍 -{stats['countyZone']} / 綠區 -{stats['green']} / "
          f"非臺中 -{stats['outsideTaichung']} → 保留 {stats['kept']}")
    print("[3/4] 保留圖徵:")
    for feature in features:
        properties = feature["properties"]
        print(f"    [{properties['color']}] {properties['name']}"
              f"{properties['district']};{properties['vertexCount']} 頂點)")
    print(f"[4/4] 輸出 {out_path.name}{size:,} bytes / {gzip_size:,} bytes gzip)"
          f"、caa-manifest.json")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except CaaAssembleError as error:
        print(f"[stop] {error}", file=sys.stderr)
        sys.exit(2)
