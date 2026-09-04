# -*- coding: utf-8 -*-
"""B3 驗證:對 taichung-drone-zones.full.geojson 做硬斷言 + 地標 sanity check,
並產出 VERIFICATION.md(人工與 drone.caa.gov.tw 目視比對的固定清單)。

任何斷言失敗 → exit 非零。地標檢查用「已知真實地點座標」驗證幾何落點,
防止座標系統/欄位對應層級的系統性錯誤。

用法:python validate.py [--snapshot 2026-06-24_115-1]
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from datetime import datetime, timezone
from pathlib import Path

from shapely.geometry import Point, shape

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_ROOT = PIPELINE_ROOT / "data" / "raw"
PROCESSED_ROOT = PIPELINE_ROOT / "data" / "processed"

BBOX = {"minLon": 120.4, "maxLon": 121.5, "minLat": 23.9, "maxLat": 24.5}

# 地標 sanity:已知真實地點 →(必須命中/靠近的場域)
LANDMARK_CHECKS = [
    {"id": "中1", "name": "臺中國家歌劇院", "lon": 120.6407, "lat": 24.1629, "maxDistDeg": 0.01},
    {"id": "中157", "name": "高美重要濕地", "lon": 120.5496, "lat": 24.3120, "maxDistDeg": 0.05},
    {"id": "高鐵-臺中", "name": "高鐵臺中站(走廊沿線)", "lon": 120.6157, "lat": 24.1123, "maxDistDeg": 0.01},
    {"id": "中302", "name": "臺中捷運綠線(北屯端沿線)", "lon": 120.7230, "lat": 24.1850, "maxDistDeg": 0.03},
]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", default=None)
    args = parser.parse_args()

    snapshots = sorted(d.name for d in PROCESSED_ROOT.iterdir() if d.is_dir())
    snapshot = args.snapshot or snapshots[-1]
    out_dir = PROCESSED_ROOT / snapshot
    collection = json.loads((out_dir / "taichung-drone-zones.full.geojson").read_text("utf-8"))
    expected = json.loads((RAW_ROOT / snapshot / "expected.json").read_text("utf-8"))
    features = collection["features"]
    meta = collection["metadata"]
    failures: list[str] = []
    report: list[str] = []

    def check(condition: bool, message: str) -> None:
        (report if condition else failures).append(("PASS " if condition else "FAIL ") + message)

    # 1. 數量與覆蓋
    check(len(features) == meta["featureCount"], f"featureCount {meta['featureCount']} == features {len(features)}")
    covered = sorted(s for f in features for s in f["properties"]["seqs"])
    check(
        covered == list(range(1, expected["totalZones"] + 1)),
        f"seq 1..{expected['totalZones']} 不重不漏(共 {len(covered)})",
    )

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

    # 4. restriction 分布與指標場域
    distribution: dict[str, int] = {}
    by_id = {}
    for feature in features:
        properties = feature["properties"]
        distribution[properties["restriction"]] = distribution.get(properties["restriction"], 0) + 1
        by_id[properties["id"]] = feature
    report.append(f"INFO restriction 分布:{distribution}")
    if "restrictionDistribution" in expected:
        check(distribution == expected["restrictionDistribution"], f"restriction 分布符合預期 {expected['restrictionDistribution']}")
    check(by_id["中159"]["properties"]["restriction"] == "altitude", "中159 亞拓飛行場 → altitude")
    check(by_id["中159"]["properties"]["altitudeLimitFt"] == 300, "中159 限高 300 呎")
    check(by_id["中300"]["properties"]["restriction"] == "conditional", "中300 → conditional")
    check(by_id["中301"]["properties"]["restriction"] == "conditional", "中301 → conditional")
    conditional_ids = sorted(p["id"] for p in (f["properties"] for f in features) if p["restriction"] == "conditional")
    report.append(f"INFO conditional 場域:{conditional_ids}")

    # 5. degenerate 清單
    degenerate_ids = sorted(f["properties"]["id"] for f in features if f["properties"]["degenerate"])
    report.append(f"INFO degenerate:{degenerate_ids}")
    if "degenerateIds" in expected:
        check(degenerate_ids == sorted(expected["degenerateIds"]), "degenerate 清單符合預期")

    # 6. 地標 sanity(防座標系統性錯誤)
    for landmark in LANDMARK_CHECKS:
        feature = by_id.get(landmark["id"])
        if feature is None:
            failures.append(f"FAIL 地標場域 {landmark['id']} 不存在")
            continue
        geometry = shape(feature["geometry"])
        distance = geometry.distance(Point(landmark["lon"], landmark["lat"]))
        check(
            distance <= landmark["maxDistDeg"],
            f"地標 {landmark['id']} {landmark['name']}:幾何距真實座標 {distance * 111:.2f}km(容差 {landmark['maxDistDeg'] * 111:.1f}km)",
        )

    # 7. 產出 VERIFICATION.md(人工比對清單)
    rng = random.Random(115)
    singles = [f for f in features if len(f["properties"]["seqs"]) == 1 and f["properties"]["coordSource"] == "inline"]
    samples = rng.sample(singles, 10)
    fixed = ["中1", "中157", "中302", "高鐵-臺中", "臺鐵-臺中"]
    lines = [
        "# 官方地圖人工比對紀錄(VERIFICATION)",
        "",
        f"資料版本:{meta['announcementVersion']}(生效 {meta['effectiveAt']});產製 {meta['generatedAt']}",
        f"本檔由 validate.py 產生於 {datetime.now(timezone.utc).isoformat()}",
        "",
        "## 比對方法",
        "",
        "開啟 https://drone.caa.gov.tw/ 空域查詢,輸入下列場域中心座標,",
        "確認:(1) 該處確實顯示禁飛/限制區;(2) 形狀與範圍大致吻合;(3) 禁限性質一致。",
        "逐筆勾選並簽名日期;發現不符立即回報,不得出貨。",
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
        lines.append(sample_line(by_id[zone_id]))
    lines += ["", "## 隨機樣本(seed=115,可重現)", ""]
    for feature in samples:
        lines.append(sample_line(feature))
    lines += ["", "## 簽核", "", "- 比對人:", "- 日期:", "- 結果:□ 全數相符 □ 發現差異(說明:)", ""]
    (out_dir / "VERIFICATION.md").write_text("\n".join(lines), "utf-8")

    print(f"驗證快照 {snapshot}{len(features)} features")
    for line in report:
        print("  " + line)
    if failures:
        for line in failures:
            print("  " + line, file=sys.stderr)
        print(f"[stop] {len(failures)} 項驗證失敗", file=sys.stderr)
        return 2
    print(f"  VERIFICATION.md 已產出({len(fixed)} 固定 + {len(samples)} 隨機樣本)")
    print("全部硬斷言通過")
    return 0


if __name__ == "__main__":
    sys.exit(main())
