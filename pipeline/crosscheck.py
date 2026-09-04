# -*- coding: utf-8 -*-
"""C2:以民航局官方圖資對帳市府 PDF 解析結果。

原本 VERIFICATION.md 的比對流程是「人工開 drone.caa.gov.tw 逐筆目視 15 個樣本」,
交接時仍有 11 筆未完成。既然民航局的 dronegis ArcGIS 可以整批取得,這件事就不該
再靠人工抽樣——本腳本對**全部**場域做程式化對帳。

比對邏輯:
  民航局 UAV_fs_ryg 圖層裡「縣市政府限制使用範圍」且主管機關為臺中市政府的圖徵,
  其空域名稱帶有官方編號(如「中127 國軍營區(1)」)。以此編號與本專案解析出的
  id 對應,再比幾何位置與禁限性質。

輸出:
  - data/processed/<快照>/CROSSCHECK.md(完整報表)
  - 終端摘要;有「位置不一致」時 exit 1(數量落差只警告,見下方說明)

為什麼數量落差只警告不失敗:兩個官方來源本來就會不同步。民航局圖資是各縣市陸續
報送後彙整,與市府當期公告 PDF 之間存在時間差;此外一個公告項次在民航局端可能
拆成多個圖徵。真正該擋下出貨的是「同一個編號在兩邊指到不同地點」。

用法:python crosscheck.py [--zones-snapshot 2026-07-24_115-2] [--caa-snapshot 2026-09-04]
"""

from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from shapely.geometry import shape
from shapely.validation import make_valid

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_CAA_ROOT = PIPELINE_ROOT / "data" / "raw" / "caa"
PROCESSED_ROOT = PIPELINE_ROOT / "data" / "processed"

TAICHUNG_AUTHORITY = "臺中市政府"
COUNTY_CATEGORY = "縣市政府限制使用範圍"
ZONE_ID_RE = re.compile(r"^(中\d+(?:-\d+)?)\b")
# 代表點距離容差(度)。0.02 度約 2 公里——用意是抓出「指到完全不同地點」的系統性
# 錯誤,不是要求兩個來源的幾何逐點相同。
POSITION_TOLERANCE_DEG = 0.02

# 已查證並確認的跨來源歧異:報表照列,但不擋下出貨。新出現的不一致仍會使本腳本 exit 1。
# 加入這份清單前必須先回頭核對原始 PDF 座標,並把結論寫進 note。
ACKNOWLEDGED_MISMATCHES = {
    "中73": (
        "2026-09-05 查證:本專案解析結果(后里區 120.7336, 24.3053)與 115-1 主 PDF 第 18 頁"
        "原始座標 1204355.64, 241821.17 逐字相符;民航局圖資把同一編號指到清水區"
        "(120.5524, 24.2864)。相鄰的中72、中74 兩邊皆吻合,故非編號位移。市府公告 PDF 是"
        "本專案對市府轄區的權威來源,維持解析結果,歧異照實記錄。"
    ),
}


class CrosscheckError(RuntimeError):
    pass


def latest(root: Path) -> str:
    names = sorted(d.name for d in root.iterdir() if d.is_dir())
    if not names:
        raise CrosscheckError(f"{root} 下沒有快照")
    return names[-1]


def load_caa_taichung(snapshot: str) -> dict[str, list[dict]]:
    """回傳 {官方編號: [ {name, geom} ]}(同一編號可能有多個圖徵)。"""
    path = RAW_CAA_ROOT / snapshot / "uav-fs-ryg.geojson.gz"
    with gzip.open(path, "rt", encoding="utf-8") as handle:
        raw = json.load(handle)
    grouped: dict[str, list[dict]] = {}
    for item in raw["features"]:
        properties = item.get("properties") or {}
        if (properties.get("空域類別名稱") or "") != COUNTY_CATEGORY:
            continue
        if (properties.get("主管機關名稱") or "") != TAICHUNG_AUTHORITY:
            continue
        name = (properties.get("空域名稱") or "").strip()
        match = ZONE_ID_RE.match(name)
        key = match.group(1) if match else name
        geometry = shape(item["geometry"])
        if not geometry.is_valid:
            geometry = make_valid(geometry)
        grouped.setdefault(key, []).append(
            {"name": name, "geom": geometry, "description": (properties.get("空域說明") or "").strip()}
        )
    return grouped


def main() -> int:
    parser = argparse.ArgumentParser(description="以民航局圖資對帳市府解析結果(C2)")
    parser.add_argument("--zones-snapshot", default=None)
    parser.add_argument("--caa-snapshot", default=None)
    args = parser.parse_args()

    zones_snapshot = args.zones_snapshot or latest(PROCESSED_ROOT)
    caa_snapshot = args.caa_snapshot or latest(RAW_CAA_ROOT)
    print(f"[1/3] 對帳 {zones_snapshot}(市府解析) ↔ {caa_snapshot}(民航局圖資)")

    collection = json.loads(
        (PROCESSED_ROOT / zones_snapshot / "taichung-drone-zones.full.geojson").read_text("utf-8")
    )
    ours = {f["properties"]["id"]: f for f in collection["features"]}
    theirs = load_caa_taichung(caa_snapshot)
    print(f"  本專案 {len(ours)} 個圖徵 / 民航局臺中相關 {len(theirs)} 個編號")

    matched: list[dict] = []
    position_mismatch: list[dict] = []
    only_ours: list[str] = []
    only_theirs = sorted(set(theirs) - set(ours))

    for zone_id, feature in ours.items():
        entries = theirs.get(zone_id)
        if not entries:
            only_ours.append(zone_id)
            continue
        our_geom = shape(feature["geometry"])
        our_point = our_geom.representative_point()
        best = min(entries, key=lambda entry: entry["geom"].distance(our_point))
        distance = best["geom"].distance(our_point)
        record = {
            "id": zone_id,
            "ourName": feature["properties"]["name"],
            "theirName": best["name"],
            "restriction": feature["properties"]["restriction"],
            "distanceDeg": distance,
            "contained": best["geom"].contains(our_point),
        }
        matched.append(record)
        if distance > POSITION_TOLERANCE_DEG:
            record["acknowledged"] = zone_id in ACKNOWLEDGED_MISMATCHES
            record["note"] = ACKNOWLEDGED_MISMATCHES.get(zone_id, "")
            position_mismatch.append(record)

    hit_rate = 100.0 * len(matched) / max(1, len(ours))
    contained = sum(1 for m in matched if m["contained"])

    lines = [
        "# 民航局官方圖資交叉對帳(CROSSCHECK)",
        "",
        f"產生於 {datetime.now(timezone.utc).isoformat()},由 `pipeline/crosscheck.py` 自動產出。",
        "",
        f"- 市府解析版本:{collection['metadata']['announcementVersion']}"
        f"(生效 {collection['metadata']['effectiveAt']}),{len(ours)} 個圖徵",
        f"- 民航局圖資快照:{caa_snapshot},臺中市政府主管的 {len(theirs)} 個官方編號",
        "",
        "## 摘要",
        "",
        f"- 編號比對命中:**{len(matched)} / {len(ours)}{hit_rate:.1f}%)**",
        f"- 命中者中,本專案代表點確實落在民航局同名圖徵內:**{contained} / {len(matched)}**",
        f"- 位置不一致(代表點距民航局圖徵 > {POSITION_TOLERANCE_DEG} 度 ≈ "
        f"{POSITION_TOLERANCE_DEG * 111:.1f} 公里):**{len(position_mismatch)}**"
        f"(其中已查證確認 {sum(1 for r in position_mismatch if r['acknowledged'])} 筆)",
        f"- 只在本專案有的編號:{len(only_ours)}",
        f"- 只在民航局有的編號:{len(only_theirs)}",
        "",
        "數量落差是預期內的:民航局圖資由各縣市陸續報送彙整,與市府當期公告 PDF 之間",
        "存在時間差,且一個公告項次在民航局端可能被拆成多個圖徵。真正需要人工介入的",
        "是下方「位置不一致」清單。",
        "",
    ]

    if position_mismatch:
        lines += ["## 位置不一致", ""]
        for record in sorted(position_mismatch, key=lambda r: -r["distanceDeg"]):
            status = "已查證確認" if record["acknowledged"] else "**待人工確認**"
            lines.append(
                f"- **{record['id']}**{status})距離 {record['distanceDeg'] * 111:.2f} 公里 —— "
                f"本專案「{record['ourName']}」/ 民航局「{record['theirName']}"
            )
            if record["note"]:
                lines.append(f"  - {record['note']}")
        lines.append("")
    else:
        lines += ["## 位置不一致", "", "無。所有命中編號的位置皆在容差內。", ""]

    lines += ["## 只在本專案有的編號(民航局圖資查無同編號)", ""]
    lines.append("、".join(only_ours) if only_ours else "無。")
    lines += ["", "## 只在民航局有的編號(本期市府公告未涵蓋)", ""]
    lines.append("、".join(only_theirs) if only_theirs else "無。")
    lines += ["", "---", "", "本報表取代原 VERIFICATION.md 的人工抽樣比對(交接時尚有 11 筆未執行)。", ""]

    out_path = PROCESSED_ROOT / zones_snapshot / "CROSSCHECK.md"
    out_path.write_text("\n".join(lines), "utf-8")

    print(f"[2/3] 命中 {len(matched)}/{len(ours)}{hit_rate:.1f}%);"
          f"代表點落在對應圖徵內 {contained};位置不一致 {len(position_mismatch)}")
    print(f"  只在本專案 {len(only_ours)} 個 / 只在民航局 {len(only_theirs)} 個")
    for record in sorted(position_mismatch, key=lambda r: -r["distanceDeg"])[:10]:
        status = "已查證" if record["acknowledged"] else "待確認"
        print(f"    [{status}] {record['id']} 距離 {record['distanceDeg'] * 111:.2f} km "
              f"({record['ourName']} / {record['theirName']})")
    unacknowledged = [r for r in position_mismatch if not r["acknowledged"]]
    print(f"[3/3] 報表:{out_path}")
    if unacknowledged:
        print(f"[stop] {len(unacknowledged)} 筆未經查證的位置不一致——請核對原始 PDF 後再出貨",
              file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except CrosscheckError as error:
        print(f"[stop] {error}", file=sys.stderr)
        sys.exit(2)
