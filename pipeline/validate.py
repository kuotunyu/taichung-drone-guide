# -*- coding: utf-8 -*-
"""B3 驗證:對 taichung-drone-zones.full.geojson 做硬斷言 + 地標 sanity check,
並產出 VERIFICATION.md(人工與 drone.caa.gov.tw 目視比對的固定清單)。

任何斷言失敗 → exit 非零。地標檢查用「已知真實地點座標」驗證幾何落點,
防止座標系統/欄位對應層級的系統性錯誤。

接手稽核後的修補(2026-09-05):
- expected.json 改為選用。增修公告(delta)快照沒有這個檔,總數改以 metadata 為準。
- 指標場域檢查一律用 .get(),缺漏時輸出 FAIL 而不是未捕捉的 KeyError traceback。
- 新增 NEGATIVE_CHECKS:指定座標**不得**落在 prohibited 幾何內。這是為了鎖住
  中249/中509 的迴歸(115-1 官方把 5 公里緩衝圈誤標為絕對禁飛,1150724 已修正)。
- 新增圓形幾何檢查:radiusM 與實際頂點距離必須相符。
- VERIFICATION.md 改為保留人工補充區段(MANUAL 標記以下),不再整檔覆寫人工紀錄。

用法:python validate.py [--snapshot 2026-07-24_115-2]
"""

from __future__ import annotations

import argparse
import json
import random
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from shapely.geometry import Point, shape

from geo_utils import vincenty_distance_m

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_ROOT = PIPELINE_ROOT / "data" / "raw"
PROCESSED_ROOT = PIPELINE_ROOT / "data" / "processed"

BBOX = {"minLon": 120.4, "maxLon": 121.5, "minLat": 23.9, "maxLat": 24.5}

MANUAL_MARKER = "<!-- MANUAL:BEGIN -->"


def version_key(tag: str) -> tuple[int, int]:
    """115-2 轉為 (115, 2)。字串比較會讓 115-10 排在 115-2 之前,故一律數值化。"""
    match = re.match(r"^(\d+)-(\d+)$", tag or "")
    return (int(match.group(1)), int(match.group(2))) if match else (0, 0)

# 地標 sanity:已知真實地點 →(必須命中/靠近的場域)
LANDMARK_CHECKS = [
    {"id": "中1", "name": "臺中國家歌劇院", "lon": 120.6407, "lat": 24.1629, "maxDistDeg": 0.01},
    {"id": "中157", "name": "高美重要濕地", "lon": 120.5496, "lat": 24.3120, "maxDistDeg": 0.05},
    {"id": "高鐵-臺中", "name": "高鐵臺中站(走廊沿線)", "lon": 120.6157, "lat": 24.1123, "maxDistDeg": 0.01},
    {"id": "中302", "name": "臺中捷運綠線(北屯端沿線)", "lon": 120.7230, "lat": 24.1850, "maxDistDeg": 0.03},
]

# 指標場域的分類必須維持。缺漏時輸出 FAIL,不 raise。
RESTRICTION_CHECKS = [
    {"id": "中159", "restriction": "altitude", "altitudeLimitFt": 300, "note": "亞拓飛行場"},
    {"id": "中300", "restriction": "conditional", "note": "有條件開放"},
    {"id": "中301", "restriction": "conditional", "note": "有條件開放"},
]

# 反向斷言:這些座標**不得**落在任何 prohibited 幾何內。
# 中509 圓心東 1 公里在 115-1 被誤標為絕對禁飛(官方把 5 公里緩衝圈標成禁止),
# 1150724 已修正為 250 公尺禁止 + 5 公里僅演習期間限制。見 VERIFICATION.md。
NEGATIVE_CHECKS = [
    {
        "name": "中509 中科超高壓變電所圓心東 1 公里",
        "lon": 120.6171,
        "lat": 24.201639,
        "sinceVersionTag": "115-2",
        "note": "應僅落在 event-restricted 的中509-1,不得落在任何 prohibited",
    },
    {
        "name": "中249 臺中液化天然氣廠圓心東 2 公里",
        "lon": 120.5138,
        "lat": 24.255472,
        "sinceVersionTag": "115-2",
        "note": "應僅落在 event-restricted 的中249-1,不得落在任何 prohibited",
    },
]


def load_manual_section(path: Path) -> str:
    """保留既有 VERIFICATION.md 內的人工補充區段(MANUAL 標記以下)。"""
    if not path.exists():
        return ""
    text = path.read_text("utf-8")
    index = text.find(MANUAL_MARKER)
    return text[index:] if index >= 0 else ""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", default=None)
    args = parser.parse_args()

    snapshots = sorted(d.name for d in PROCESSED_ROOT.iterdir() if d.is_dir())
    snapshot = args.snapshot or snapshots[-1]
    out_dir = PROCESSED_ROOT / snapshot
    collection = json.loads((out_dir / "taichung-drone-zones.full.geojson").read_text("utf-8"))

    expected_path = RAW_ROOT / snapshot / "expected.json"
    expected: dict = json.loads(expected_path.read_text("utf-8")) if expected_path.exists() else {}

    features = collection["features"]
    meta = collection["metadata"]
    version_tag = snapshot.split("_", 1)[-1]
    failures: list[str] = []
    report: list[str] = []

    def check(condition: bool, message: str) -> None:
        (report if condition else failures).append(("PASS " if condition else "FAIL ") + message)

    # 1. 數量與覆蓋。expected.json 存在時以它為準(full-reissue),否則以 metadata 為準(delta)
    total_zones = expected.get("totalZones", meta["zoneCount"])
    source_of_total = "expected.json" if "totalZones" in expected else "metadata.zoneCount"
    report.append(f"INFO 期望項次總數 {total_zones}(來源:{source_of_total})")
    check(len(features) == meta["featureCount"], f"featureCount {meta['featureCount']} == features {len(features)}")
    covered = sorted(s for f in features for s in f["properties"]["seqs"])
    check(covered == list(range(1, total_zones + 1)), f"seq 1..{total_zones} 不重不漏(共 {len(covered)})")

    # 2. bbox 與幾何有效性
    out_of_bbox = 0
    invalid = []
    for feature in features:
        geometry = shape(feature["geometry"])
        if not geometry.is_valid:
            invalid.append(feature["properties"]["id"])
        minx, miny, maxx, maxy = geometry.bounds
        if not (BBOX["minLon"] <= minx and maxx <= BBOX["maxLon"] and BBOX["minLat"] <= miny and maxy <= BBOX["maxLat"]):
            out_of_bbox += 1
    check(out_of_bbox == 0, f"全部頂點落在臺中 bbox 內(超界 {out_of_bbox} 筆)")
    check(not invalid, f"全部幾何 shapely valid(無效:{invalid[:5]})")

    # 3. 屬性完整性
    missing_district = [f["properties"]["id"] for f in features if not f["properties"]["district"]]
    check(not missing_district, "全部場域已歸屬行政區")
    empty_text = [f["properties"]["id"] for f in features if not f["properties"]["restrictionText"]]
    check(not empty_text, "全部場域含管理事項原文")
    missing_source = [f["properties"]["id"] for f in features if not f["properties"].get("sourceVersion")]
    check(not missing_source, "全部場域標明 sourceVersion(由哪一期公告定義)")

    # 4. restriction 分布與指標場域
    distribution: dict[str, int] = {}
    by_id = {}
    for feature in features:
        properties = feature["properties"]
        distribution[properties["restriction"]] = distribution.get(properties["restriction"], 0) + 1
        by_id[properties["id"]] = feature
    report.append(f"INFO restriction 分布:{distribution}")
    if "restrictionDistribution" in expected:
        check(
            distribution == expected["restrictionDistribution"],
            f"restriction 分布符合預期 {expected['restrictionDistribution']}",
        )

    for spec in RESTRICTION_CHECKS:
        feature = by_id.get(spec["id"])
        if feature is None:
            check(False, f"指標場域 {spec['id']}{spec['note']})不存在於本期清單")
            continue
        properties = feature["properties"]
        check(
            properties["restriction"] == spec["restriction"],
            f"{spec['id']} {spec['note']}{spec['restriction']}(實得 {properties['restriction']})",
        )
        if "altitudeLimitFt" in spec:
            check(
                properties["altitudeLimitFt"] == spec["altitudeLimitFt"],
                f"{spec['id']} 限高 {spec['altitudeLimitFt']} 呎(實得 {properties['altitudeLimitFt']})",
            )
    conditional_ids = sorted(p["id"] for p in (f["properties"] for f in features) if p["restriction"] == "conditional")
    report.append(f"INFO conditional 場域:{conditional_ids}")
    event_ids = sorted(p["id"] for p in (f["properties"] for f in features) if p["restriction"] == "event-restricted")
    report.append(f"INFO event-restricted 場域:{event_ids}")

    # 5. degenerate 清單
    degenerate_ids = sorted(f["properties"]["id"] for f in features if f["properties"]["degenerate"])
    report.append(f"INFO degenerate:{degenerate_ids}")
    if "degenerateIds" in expected:
        check(degenerate_ids == sorted(expected["degenerateIds"]), "degenerate 清單符合預期")

    # 6. 圓形幾何:宣告半徑必須與實際頂點距離相符(容差 1 公尺)
    circles = [f for f in features if f["properties"].get("geometrySource") == "circle"]
    report.append(f"INFO 圓形幾何 {len(circles)} 筆")
    for feature in circles:
        properties = feature["properties"]
        radius = properties.get("radiusM")
        if not radius:
            check(False, f"{properties['id']} 標為 circle 但沒有 radiusM")
            continue
        ring = feature["geometry"]["coordinates"][0]
        centre = shape(feature["geometry"]).centroid
        distances = [vincenty_distance_m(centre.x, centre.y, x, y) for x, y in ring[:-1]]
        worst = max(abs(d - radius) for d in distances)
        check(worst <= 1.0, f"{properties['id']} 圓半徑 {radius:.0f}m 與頂點實距最大偏差 {worst:.3f}m(容差 1m)")

    # 7. 地標 sanity(防座標系統性錯誤)
    for landmark in LANDMARK_CHECKS:
        feature = by_id.get(landmark["id"])
        if feature is None:
            check(False, f"地標場域 {landmark['id']} 不存在")
            continue
        geometry = shape(feature["geometry"])
        distance = geometry.distance(Point(landmark["lon"], landmark["lat"]))
        check(
            distance <= landmark["maxDistDeg"],
            f"地標 {landmark['id']} {landmark['name']}:幾何距真實座標 {distance * 111:.2f}km"
            f"(容差 {landmark['maxDistDeg'] * 111:.1f}km)",
        )

    # 8. 反向斷言:指定座標不得落在任何 prohibited 幾何內
    prohibited = [(f["properties"]["id"], shape(f["geometry"])) for f in features
                  if f["properties"]["restriction"] == "prohibited"]
    for negative in NEGATIVE_CHECKS:
        if version_key(version_tag) < version_key(negative["sinceVersionTag"]):
            report.append(f"SKIP  反向檢查「{negative['name']}」自 {negative['sinceVersionTag']} 起適用")
            continue
        point = Point(negative["lon"], negative["lat"])
        hits = [zone_id for zone_id, geometry in prohibited if geometry.contains(point)]
        also = [f["properties"]["id"] for f in features
                if f["properties"]["restriction"] != "prohibited" and shape(f["geometry"]).contains(point)]
        check(
            not hits,
            f"反向檢查「{negative['name']}」未落在任何 prohibited(命中 prohibited:{hits};"
            f"其他分類:{also})",
        )

    # 9. 產出 VERIFICATION.md(人工比對清單),保留既有人工補充區段
    verification_path = out_dir / "VERIFICATION.md"
    manual_section = load_manual_section(verification_path)
    rng = random.Random(115)
    singles = [f for f in features if len(f["properties"]["seqs"]) == 1
               and f["properties"]["coordSource"] in ("inline", "delta")]
    samples = rng.sample(singles, min(10, len(singles)))
    fixed = ["中1", "中157", "中302", "高鐵-臺中", "臺鐵-臺中"]
    lines = [
        "# 官方地圖人工比對紀錄(VERIFICATION)",
        "",
        f"資料版本:{meta['announcementVersion']}(生效 {meta['effectiveAt']});產製 {meta['generatedAt']}",
        f"本檔由 validate.py 產生於 {datetime.now(timezone.utc).isoformat()}",
        "",
        f"項次總數 {meta['zoneCount']} / 圖徵 {meta['featureCount']} / restriction 分布 {distribution}",
        "",
    ]
    if meta.get("changeSummary"):
        summary = meta["changeSummary"]
        lines += [
            f"本期異動:新增 {summary['added']} / 修正 {summary['modified']} / 刪除 {summary['removed']}"
            f"(基礎版本 {meta.get('basedOn', {}).get('announcementVersion', '—')});逐筆見 changes.csv",
            "",
        ]
    lines += [
        "## 比對方法",
        "",
        "開啟 https://drone.caa.gov.tw/ 空域查詢,輸入下列場域中心座標,",
        "確認:(1) 該處確實顯示禁飛/限制區;(2) 形狀與範圍大致吻合;(3) 禁限性質一致。",
        "逐筆勾選並簽名日期;發現不符立即回報,不得出貨。",
        "亦可跑 `python crosscheck.py` 以民航局 dronegis 官方圖資做程式化對帳。",
        "",
        "## 固定樣本(關鍵場域)",
        "",
    ]

    def sample_line(feature: dict) -> str:
        properties = feature["properties"]
        centroid = shape(feature["geometry"]).representative_point()
        return (
            f"- [ ] seq {properties['seqs']} **{properties['id']} {properties['name']}**"
            f"{properties['district']})中心 ≈ `{centroid.y:.5f}, {centroid.x:.5f}`"
            f"{properties['restriction']}"
        )

    for zone_id in fixed:
        feature = by_id.get(zone_id)
        lines.append(sample_line(feature) if feature else f"- [!] 固定樣本 {zone_id} 不存在於本期清單")
    lines += ["", "## 隨機樣本(seed=115,可重現)", ""]
    for feature in samples:
        lines.append(sample_line(feature))
    lines += ["", "## 簽核", "", "- 比對人:", "- 日期:", "- 結果:□ 全數相符 □ 發現差異(說明:)", ""]
    if manual_section:
        lines += ["", manual_section]
    verification_path.write_text("\n".join(lines), "utf-8")

    print(f"驗證快照 {snapshot}{len(features)} features")
    for line in report:
        print("  " + line)
    if failures:
        for line in failures:
            print("  " + line, file=sys.stderr)
        print(f"[stop] {len(failures)} 項驗證失敗", file=sys.stderr)
        return 2
    kept = "(已保留人工補充區段)" if manual_section else ""
    print(f"  VERIFICATION.md 已產出({len(fixed)} 固定 + {len(samples)} 隨機樣本){kept}")
    print("全部硬斷言通過")
    return 0


if __name__ == "__main__":
    sys.exit(main())
