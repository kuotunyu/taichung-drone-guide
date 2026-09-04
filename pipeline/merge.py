# -*- coding: utf-8 -*-
"""B3-delta:把增修公告套用到前一期的完整清單,產出新一期的完整 GeoJSON。

原本的 pipeline 完全是 full-reissue 導向:每一期都假設官方重發完整清單,
每個階段都硬性要求單次執行就產出 1..totalZones 連續不重不漏的覆蓋。
1150724 是只列 4 筆增修的公告,在舊架構下沒有任何可走的路徑。

輸入:
  - 前一期 data/processed/<前一快照>/taichung-drone-zones.full.geojson
  - 本期   data/intermediate/<本期快照>/delta.json(parse_delta.py 產出)
輸出:
  - data/processed/<本期快照>/taichung-drone-zones.full.geojson
  - data/processed/<本期快照>/changes.csv(本期逐筆異動,資料溯源憑證)

項次(seq)語意:官方增修公告不會重新編號整份清單,因此 seq 定義為
「本工具維護之現行清單序號」——沿用前一期的相對順序、新增者接在最後,
重新編為 1..N 連續。每個 Feature 另帶 sourceVersion 記錄它現在的內容
是由哪一期公告定義的,changeAction 記錄本期對它做了什麼。

用法:python merge.py [--snapshot 2026-07-24_115-2] [--base 2026-06-24_115-1]
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from shapely.geometry import shape

import pdf_kind
from assemble import assign_districts, build_geometry, geometry_to_geojson, load_districts, vertex_count
from geo_utils import altitude_limit_ft, build_coverage_note, circle_ring, classify_restriction, pair_to_lonlat

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_ROOT = PIPELINE_ROOT / "data" / "raw"
INTERMEDIATE_ROOT = PIPELINE_ROOT / "data" / "intermediate"
PROCESSED_ROOT = PIPELINE_ROOT / "data" / "processed"


class MergeError(RuntimeError):
    pass


def previous_snapshot(current: str) -> str:
    names = sorted(d.name for d in PROCESSED_ROOT.iterdir() if d.is_dir() and d.name < current)
    if not names:
        raise MergeError(f"找不到早於 {current} 的已處理快照,無法套用增修公告")
    return names[-1]


def build_delta_geometry(item: dict, ledger_row: dict):
    """把提報表的一筆轉成 shapely 幾何。圓形以 WGS84 測地線 buffer 展開。"""
    if item["geometryType"] == "圓形":
        lon, lat = pair_to_lonlat(item["coords"][0])
        ring = [(x, y) for x, y in circle_ring(lon, lat, item["radiusM"])]
    else:
        ring = [pair_to_lonlat(pair) for pair in item["coords"]]
        # 提報表的多邊形依格式不重複首點,補上閉合點是正常處理、不是幾何缺陷。
        # 若交給 build_geometry 去 forcedClose,會把整筆誤標成 degenerate。
        if ring[0] != ring[-1]:
            ring = ring + [ring[0]]
    return build_geometry([ring], f"{item['zoneId']}({item['action']})", ledger_row)


def make_feature(item: dict, districts: list, version_label: str) -> tuple[dict, dict]:
    ledger_row = {
        "seqs": "",
        "id": item["zoneId"],
        "coordSource": "delta",
        "rawPairs": len(item["coords"]),
        "rings": 1,
        "forcedClosedRings": 0,
        "degenerateRings": 0,
        "repairedInvalid": False,
    }
    geometry, degenerate, area_m2 = build_delta_geometry(item, ledger_row)
    primary, touching = assign_districts(geometry, districts)
    geo = geometry_to_geojson(geometry)
    ledger_row["outputVertices"] = vertex_count(geo)
    ledger_row["areaM2"] = round(area_m2, 1)
    ledger_row["district"] = primary
    feature = {
        "type": "Feature",
        "geometry": geo,
        "properties": {
            "seqs": [],  # 稍後統一重新編號
            "id": item["zoneId"],
            "name": item["name"],
            "district": primary,
            "districts": touching,
            "restriction": classify_restriction(item["restrictionText"]),
            "restrictionText": item["restrictionText"],
            "altitudeLimitFt": altitude_limit_ft(item["restrictionText"]),
            "coordSource": "delta",
            "geometrySource": "circle" if item["geometryType"] == "圓形" else "polygon",
            "radiusM": item["radiusM"],
            "sourceVersion": version_label,
            "changeAction": item["action"],
            "degenerate": degenerate,
            "vertexCount": ledger_row["outputVertices"],
        },
    }
    return feature, ledger_row


def renumber(features: list[dict]) -> list[list[int]]:
    """依現有順序把 seqs 重新編為 1..N 連續,保留聯合幾何的多項次結構。"""
    next_seq = 1
    grouped: list[list[int]] = []
    for feature in features:
        span = max(1, len(feature["properties"]["seqs"]))
        seqs = list(range(next_seq, next_seq + span))
        feature["properties"]["seqs"] = seqs
        if len(seqs) > 1:
            grouped.append(seqs)
        next_seq += span
    return grouped


def main() -> int:
    parser = argparse.ArgumentParser(description="套用增修公告(B3-delta)")
    parser.add_argument("--snapshot", default=None, help="本期快照目錄名")
    parser.add_argument("--base", default=None, help="作為基礎的前一期快照(預設取前一個)")
    args = parser.parse_args()

    snapshot = args.snapshot or pdf_kind.latest_snapshot(RAW_ROOT)
    base = args.base or previous_snapshot(snapshot)
    print(f"[1/5] 以 {base} 為基礎,套用 {snapshot} 的增修公告")

    base_path = PROCESSED_ROOT / base / "taichung-drone-zones.full.geojson"
    collection = json.loads(base_path.read_text("utf-8"))
    base_version = collection["metadata"]["announcementVersion"]
    features: list[dict] = collection["features"]
    delta = json.loads((INTERMEDIATE_ROOT / snapshot / "delta.json").read_text("utf-8"))
    source = json.loads((RAW_ROOT / snapshot / "source.json").read_text("utf-8"))
    districts = load_districts()
    print(f"  基礎 {len(features)} 個圖徵 / 本期 {len(delta['items'])} 筆增修 / 區界 {len(districts)}")

    # 前一期的 Feature 一律先清掉本期標記,避免上一期的 changeAction 殘留
    for feature in features:
        feature["properties"]["changeAction"] = None
        feature["properties"].setdefault("geometrySource", "polygon")
        feature["properties"].setdefault("radiusM", None)
        feature["properties"].setdefault("sourceVersion", collection["metadata"]["announcementVersion"])

    by_id = {f["properties"]["id"]: f for f in features}
    version_label = source["meta"]["versionLabel"]
    change_rows: list[dict] = []
    ledger_rows: list[dict] = []
    added = modified = removed = 0

    for item in delta["items"]:
        zone_id = item["zoneId"]
        action = item["action"]

        if action == "刪除":
            target = by_id.get(zone_id)
            if target is None:
                raise MergeError(f"公告要刪除 {zone_id},但前一期清單中不存在——請人工確認")
            features.remove(target)
            del by_id[zone_id]
            removed += 1
            change_rows.append(
                {
                    "action": action,
                    "id": zone_id,
                    "name": target["properties"]["name"],
                    "beforeRestriction": target["properties"]["restriction"],
                    "afterRestriction": "",
                    "beforeVertices": target["properties"]["vertexCount"],
                    "afterVertices": "",
                    "geometrySource": "",
                    "radiusM": "",
                    "note": "本期公告刪除",
                }
            )
            continue

        feature, ledger_row = make_feature(item, districts, version_label)
        ledger_rows.append(ledger_row)

        if action == "修正":
            target = by_id.get(zone_id)
            if target is None:
                raise MergeError(f"公告要修正 {zone_id},但前一期清單中不存在——請人工確認")
            before = dict(target["properties"])
            feature["properties"]["seqs"] = before["seqs"]  # 佔位,稍後統一重編
            features[features.index(target)] = feature
            by_id[zone_id] = feature
            modified += 1
            change_rows.append(
                {
                    "action": action,
                    "id": zone_id,
                    "name": feature["properties"]["name"],
                    "beforeRestriction": before["restriction"],
                    "afterRestriction": feature["properties"]["restriction"],
                    "beforeVertices": before["vertexCount"],
                    "afterVertices": feature["properties"]["vertexCount"],
                    "geometrySource": feature["properties"]["geometrySource"],
                    "radiusM": item["radiusM"] or "",
                    "note": f"名稱 {before['name']} -> {feature['properties']['name']}",
                }
            )
        elif action == "新增":
            if zone_id in by_id:
                raise MergeError(f"公告要新增 {zone_id},但前一期清單中已存在——請人工確認")
            feature["properties"]["seqs"] = []
            features.append(feature)
            by_id[zone_id] = feature
            added += 1
            change_rows.append(
                {
                    "action": action,
                    "id": zone_id,
                    "name": feature["properties"]["name"],
                    "beforeRestriction": "",
                    "afterRestriction": feature["properties"]["restriction"],
                    "beforeVertices": "",
                    "afterVertices": feature["properties"]["vertexCount"],
                    "geometrySource": feature["properties"]["geometrySource"],
                    "radiusM": item["radiusM"] or "",
                    "note": "本期公告新增",
                }
            )
        else:
            raise MergeError(f"未支援的動作:{action}")

    grouped_seqs = renumber(features)
    zone_count = sum(len(f["properties"]["seqs"]) for f in features)
    covered = sorted(s for f in features for s in f["properties"]["seqs"])
    if covered != list(range(1, zone_count + 1)):
        raise MergeError(f"重新編號後 seq 覆蓋不連續(共 {len(covered)} 個)")

    seqs_by_id = {f["properties"]["id"]: f["properties"]["seqs"] for f in features}
    for row in ledger_rows:
        row["seqs"] = "+".join(map(str, seqs_by_id[row["id"]]))

    collection["metadata"].update(
        {
            "schemaVersion": "2",
            "announcementVersion": version_label,
            "announcedAt": source["meta"].get("announcedAt") or collection["metadata"]["announcedAt"],
            "effectiveAt": source["meta"]["effectiveDate"],
            "sourceUrl": source["meta"]["detailUrl"],
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "zoneCount": zone_count,
            "featureCount": len(features),
            "groupedSeqs": grouped_seqs,
            "sample": False,
            "coverageNote": build_coverage_note(zone_count),
            "basedOn": {"snapshot": base, "announcementVersion": base_version},
            "changeSummary": {"added": added, "modified": modified, "removed": removed},
        }
    )
    collection["features"] = features

    out_dir = PROCESSED_ROOT / snapshot
    out_dir.mkdir(parents=True, exist_ok=True)
    geojson_path = out_dir / "taichung-drone-zones.full.geojson"
    geojson_path.write_text(json.dumps(collection, ensure_ascii=False), "utf-8")

    ledger_path = out_dir / "ledger.csv"
    with ledger_path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(ledger_rows[0].keys()))
        writer.writeheader()
        writer.writerows(ledger_rows)

    changes_path = out_dir / "changes.csv"
    with changes_path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(change_rows[0].keys()))
        writer.writeheader()
        writer.writerows(change_rows)

    print(f"[2/5] 異動:新增 {added} / 修正 {modified} / 刪除 {removed}")
    for row in change_rows:
        before = row["beforeRestriction"] or "—"
        after = row["afterRestriction"] or "—"
        print(f"  {row['action']}  {row['id']:<10} {before} → {after}  ({row['note'][:48]})")
    print(f"[3/5] 清單 {len(features)} 個圖徵,涵蓋項次 1..{zone_count}")
    restrictions: dict[str, int] = {}
    for feature in features:
        key = feature["properties"]["restriction"]
        restrictions[key] = restrictions.get(key, 0) + 1
    print(f"[4/5] restriction 分布:{restrictions}")
    print(f"[5/5] 輸出:{geojson_path.name}{changes_path.name}{ledger_path.name}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (MergeError, RuntimeError) as error:
        print(f"[stop] {error}", file=sys.stderr)
        sys.exit(2)
