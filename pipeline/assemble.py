# -*- coding: utf-8 -*-
"""B3:組裝 515 處官方場域為全精度 GeoJSON。

輸入:data/intermediate/<快照>/zones.jsonl(B1)、overflow.json(B2)、
     data/intermediate/moi/taichung-districts.json(fetch_districts)
輸出:data/processed/<快照>/taichung-drone-zones.full.geojson
     data/processed/<快照>/ledger.csv(座標帳本:每場域的座標去向可審計)

資料模型(與 app/src/data/schema.ts 合約一致):
- 一個 Feature 的 properties.seqs 為它涵蓋的公告項次(通常 1 個)。
- 例外:高速公路兩側範圍(中區)1–4(項次 6–9)在官方檔案中為單一欄、48 個不相連環,
  未提供環與個別項次的歸屬 → 輸出為一個聯合 Feature(seqs=[6,7,8,9]),不做臆測拆分。
- 512 個 Features 恰好不重不漏覆蓋項次 1..515。

座標:官方為度分秒緊湊(1204002.64 = 120°40'02.64")或十進位度;TWD97 地理座標視同
WGS84(差 <1m)。輸出圓整 7 位小數(~1cm)。

用法:python assemble.py [--snapshot 2026-06-24_115-1]
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.validation import make_valid

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_ROOT = PIPELINE_ROOT / "data" / "raw"
INTERMEDIATE_ROOT = PIPELINE_ROOT / "data" / "intermediate"
PROCESSED_ROOT = PIPELINE_ROOT / "data" / "processed"

DMS_LON_RE = re.compile(r"^(1[12]\d)(\d{2})(\d{2}(?:\.\d+)?)$")
DMS_LAT_RE = re.compile(r"^(2[34])(\d{2})(\d{2}(?:\.\d+)?)$")
FEET_RE = re.compile(r"(\d+)\s*(?:英)?呎")
PROHIBITED_TEXT = "本區禁止遙控無人機飛航活動。"
DEG2_TO_M2 = 1.23e10  # 粗略換算(緯度 24° 附近),僅用於退化幾何門檻


class AssembleError(RuntimeError):
    pass


DMS_CARRY_STATS = {"count": 0, "tokens": []}


def dms_to_decimal(token: str, is_lon: bool) -> float:
    match = (DMS_LON_RE if is_lon else DMS_LAT_RE).match(token)
    if not match:
        raise AssembleError(f"DMS token 格式不符:{token!r}(is_lon={is_lon})")
    degrees, minutes, seconds = match.groups()
    degrees_value = int(degrees)
    minutes_value = int(minutes)
    seconds_value = float(seconds)
    # 官方資料含秒數恰為 60 的進位殘留(實測全集 6 個 token,無 60.x 小數)→ 正規化進位
    if seconds_value == 60:
        seconds_value = 0
        minutes_value += 1
        DMS_CARRY_STATS["count"] += 1
        DMS_CARRY_STATS["tokens"].append(token)
    if minutes_value == 60:
        minutes_value = 0
        degrees_value += 1
    if minutes_value >= 60 or seconds_value >= 60:
        raise AssembleError(f"DMS 分/秒超界:{token!r}")
    return round(degrees_value + minutes_value / 60 + seconds_value / 3600, 7)


def pair_to_lonlat(pair: list[str]) -> tuple[float, float]:
    lon_raw, lat_raw = pair
    if "." in lon_raw and float(lon_raw) < 180:  # 十進位度
        return round(float(lon_raw), 7), round(float(lat_raw), 7)
    return dms_to_decimal(lon_raw, True), dms_to_decimal(lat_raw, False)


def classify_restriction(text: str) -> str:
    if text == PROHIBITED_TEXT:
        return "prohibited"
    if text.startswith("<有條件開放>"):
        return "conditional"
    if "呎以上禁止" in text:
        return "altitude"
    if "本區禁止遙控無人機飛航活動" in text:
        return "prohibited"
    return "other"


def altitude_limit_ft(text: str) -> int | None:
    match = FEET_RE.search(text)
    return int(match.group(1)) if match else None


def build_geometry(rings_lonlat: list[list[tuple[float, float]]], label: str, ledger_row: dict):
    """環 → shapely (Multi)Polygon;無效幾何 make_valid,記錄修復與退化。"""
    polygons = []
    for ring in rings_lonlat:
        if ring[0] != ring[-1]:
            ring = ring + [ring[0]]
            ledger_row["forcedClosedRings"] += 1
        if len(ring) < 4:
            ledger_row["degenerateRings"] += 1
            continue  # 不足以成面的環:記帳後略過(驗證端比對數量)
        polygons.append(Polygon(ring))

    if not polygons:
        raise AssembleError(f"{label} 沒有任何可成面的環")

    geometry = polygons[0] if len(polygons) == 1 else MultiPolygon(polygons)
    repaired = False
    if not geometry.is_valid:
        geometry = make_valid(geometry)
        repaired = True
        if geometry.geom_type == "GeometryCollection":
            parts = [g for g in geometry.geoms if g.geom_type in ("Polygon", "MultiPolygon")]
            if not parts:
                raise AssembleError(f"{label} make_valid 後無面幾何")
            flattened = []
            for part in parts:
                flattened.extend(part.geoms if part.geom_type == "MultiPolygon" else [part])
            geometry = flattened[0] if len(flattened) == 1 else MultiPolygon(flattened)
    ledger_row["repairedInvalid"] = repaired
    area_m2 = geometry.area * DEG2_TO_M2
    degenerate = repaired or ledger_row["forcedClosedRings"] > 0 or ledger_row["degenerateRings"] > 0 or area_m2 < 1.0
    return geometry, degenerate, area_m2


def load_districts() -> list[dict]:
    path = INTERMEDIATE_ROOT / "moi" / "taichung-districts.json"
    data = json.loads(path.read_text("utf-8"))
    return [
        {"name": d["name"], "code": d["code"], "geom": shape(d["geometry"])}
        for d in data["districts"]
    ]


def assign_districts(geometry, districts: list[dict]) -> tuple[str, list[str]]:
    point = geometry.representative_point()
    primary = None
    for district in districts:
        if district["geom"].contains(point):
            primary = district["name"]
            break
    touching = [d["name"] for d in districts if d["geom"].intersects(geometry)]
    if primary is None:
        nearest = min(districts, key=lambda d: d["geom"].distance(point))
        primary = nearest["name"]
        if primary not in touching:
            touching.append(primary)
    return primary, touching


def geometry_to_geojson(geometry) -> dict:
    geo = mapping(geometry)
    # 圓整 7 位小數
    def round_ring(ring):
        return [[round(x, 7), round(y, 7)] for x, y in ring]
    if geo["type"] == "Polygon":
        geo = {"type": "Polygon", "coordinates": [round_ring(r) for r in geo["coordinates"]]}
    else:
        geo = {
            "type": "MultiPolygon",
            "coordinates": [[round_ring(r) for r in poly] for poly in geo["coordinates"]],
        }
    return geo


def vertex_count(geo: dict) -> int:
    if geo["type"] == "Polygon":
        return sum(len(r) for r in geo["coordinates"])
    return sum(len(r) for poly in geo["coordinates"] for r in poly)


def main() -> int:
    parser = argparse.ArgumentParser(description="組裝 GeoJSON(B3)")
    parser.add_argument("--snapshot", default=None)
    args = parser.parse_args()

    snapshots = sorted(
        d.name for d in RAW_ROOT.iterdir() if d.is_dir() and d.name != "moi"
    )
    snapshot = args.snapshot or snapshots[-1]
    print(f"[1/4] 組裝快照 {snapshot}")

    inter = INTERMEDIATE_ROOT / snapshot
    zones = [json.loads(l) for l in (inter / "zones.jsonl").read_text("utf-8").splitlines()]
    overflow = json.loads((inter / "overflow.json").read_text("utf-8"))
    expected = json.loads((RAW_ROOT / snapshot / "expected.json").read_text("utf-8"))
    source = json.loads((RAW_ROOT / snapshot / "source.json").read_text("utf-8"))
    districts = load_districts()
    print(f"  zones {len(zones)} / overflow 欄 {len(overflow)} / 區界 {len(districts)}")

    features: list[dict] = []
    ledger_rows: list[dict] = []

    def add_feature(seqs, zone_id, name, mgmt, coord_source, rings_raw, raw_pairs):
        ledger_row = {
            "seqs": "+".join(map(str, seqs)),
            "id": zone_id,
            "coordSource": coord_source,
            "rawPairs": raw_pairs,
            "rings": len(rings_raw),
            "forcedClosedRings": 0,
            "degenerateRings": 0,
            "repairedInvalid": False,
        }
        rings_lonlat = [[pair_to_lonlat(p) for p in ring] for ring in rings_raw]
        geometry, degenerate, area_m2 = build_geometry(rings_lonlat, f"seq {seqs}", ledger_row)
        primary, touching = assign_districts(geometry, districts)
        geo = geometry_to_geojson(geometry)
        ledger_row["outputVertices"] = vertex_count(geo)
        ledger_row["areaM2"] = round(area_m2, 1)
        ledger_row["district"] = primary
        ledger_rows.append(ledger_row)
        features.append(
            {
                "type": "Feature",
                "geometry": geo,
                "properties": {
                    "seqs": list(seqs),
                    "id": zone_id,
                    "name": name,
                    "district": primary,
                    "districts": touching,
                    "restriction": classify_restriction(mgmt),
                    "restrictionText": mgmt,
                    "altitudeLimitFt": altitude_limit_ft(mgmt),
                    "coordSource": coord_source,
                    "degenerate": degenerate,
                    "vertexCount": ledger_row["outputVertices"],
                },
            }
        )

    # 504 個內嵌座標場域
    for zone in zones:
        if zone["coordSource"] != "inline":
            continue
        add_feature(
            [zone["seq"]], zone["zoneId"], zone["name"], zone["mgmtText"],
            "inline", [zone["coordsRaw"]], len(zone["coordsRaw"]),
        )

    # 11 個外部參照場域(8 欄;第 6 欄為聯合幾何)
    zone_by_seq = {z["seq"]: z for z in zones}
    for column in overflow:
        seqs = column["seqs"]
        main_zones = [zone_by_seq[s] for s in seqs]
        mgmts = {z["mgmtText"] for z in main_zones}
        if len(mgmts) != 1:
            raise AssembleError(f"聯合欄 {column['header']} 的項次管理事項不一致:{mgmts}")
        if len(seqs) == 1:
            zone = main_zones[0]
            zone_id, name = zone["zoneId"], zone["name"]
        else:
            zone_id = "高速公路兩側範圍(中區)1-4"
            name = "高速公路兩側範圍(中區)1-4(官方檔案未區分個別項次範圍)"
        add_feature(
            seqs, zone_id, name, main_zones[0]["mgmtText"],
            "overflow", column["rings"], column["pairCount"],
        )

    features.sort(key=lambda f: f["properties"]["seqs"][0])

    covered = sorted(s for f in features for s in f["properties"]["seqs"])
    if covered != list(range(1, expected["totalZones"] + 1)):
        raise AssembleError(f"seq 覆蓋不完整:{len(covered)} 個(預期 1..{expected['totalZones']})")

    collection = {
        "type": "FeatureCollection",
        "metadata": {
            "schemaVersion": "1",
            "jurisdiction": "臺中市",
            "announcementVersion": source["meta"]["versionLabel"],
            "announcedAt": expected["announcedAt"],
            "effectiveAt": source["meta"]["effectiveDate"],
            "sourceUrl": source["meta"]["detailUrl"],
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "zoneCount": expected["totalZones"],
            "featureCount": len(features),
            "groupedSeqs": [[6, 7, 8, 9]],
            "sample": False,
            "coverageNote": (
                "僅含臺中市政府公告之禁止或限制區域(515 處);"
                "不含民航局管轄之禁航區、限航區及機場/飛行場四周範圍(無開放圖資)。"
                "本資料為課堂專題自官方 PDF 解析產出,非官方核准圖資,實際飛行前請查詢官方系統。"
            ),
        },
        "features": features,
    }

    out_dir = PROCESSED_ROOT / snapshot
    out_dir.mkdir(parents=True, exist_ok=True)
    geojson_path = out_dir / "taichung-drone-zones.full.geojson"
    geojson_path.write_text(json.dumps(collection, ensure_ascii=False), "utf-8")

    ledger_path = out_dir / "ledger.csv"
    with ledger_path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(ledger_rows[0].keys()))
        writer.writeheader()
        writer.writerows(ledger_rows)

    total_raw = sum(r["rawPairs"] for r in ledger_rows)
    total_out = sum(r["outputVertices"] for r in ledger_rows)
    if DMS_CARRY_STATS["count"]:
        print(f"  DMS 秒=60 進位正規化 {DMS_CARRY_STATS['count']} 個 token:{DMS_CARRY_STATS['tokens']}")
    print(f"[2/4] features {len(features)}(覆蓋 seq 1..{expected['totalZones']})")
    print(f"[3/4] 座標帳:原始對 {total_raw}(inline {expected['inlineCoordPairs']} + overflow {expected['overflowPairTotal']})→ 輸出頂點 {total_out}")
    restrictions: dict[str, int] = {}
    for feature in features:
        r = feature["properties"]["restriction"]
        restrictions[r] = restrictions.get(r, 0) + 1
    print(f"  restriction 分布:{restrictions}")
    others = [f["properties"] for f in features if f["properties"]["restriction"] == "other"]
    for prop in others:
        print(f"  [review] other:{prop['id']} {prop['restrictionText'][:60]}")
    degen = [f["properties"]["id"] for f in features if f["properties"]["degenerate"]]
    print(f"  degenerate {len(degen)} 筆:{degen}")
    print(f"[4/4] 輸出:{geojson_path.name}{ledger_path.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
