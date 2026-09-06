# -*- coding: utf-8 -*-
"""C0:抓取民航局官方無人機空域圖資(dronegis ArcGIS FeatureServer)。

背景:專案原本的文件(docs/PROJECT_RECOVERY_PLAN.md、app/README.md)把
「民航局機場管制空域無開放圖資、一般開發者無法取得」列為頭號限制。
2026-09-05 接手稽核實測發現這個結論已不成立——dronegis.caa.gov.tw 跑的是
公開可查的 ArcGIS Server 10.91,標準 REST query 即可取得 WGS84 GeoJSON,
無金鑰、無登入、可由本 pipeline 獨立重現。

這補上的正是市府 517 處**不含**的部分:機場四周禁止施放範圍(紅區)、
機場四周 200 呎以上禁止施放範圍(黃區)、試辦開放區(綠區)等。
站在清泉崗跑道旁,市府圖層會回「未落在公告範圍內」,而那裡的罰則是 30 萬至 150 萬。

只取 UAV_fs_ryg 一個圖層:它就是官方公眾查詢介面所呈現的紅黃綠分區,
屬性最完整(空域名稱/類別/顏色/主管機關/會商機關/罰則/說明)。
其餘圖層評估後不納入,理由記於下方 LAYER_NOTES。

輸出:data/raw/caa/<抓取日>/uav-fs-ryg.geojson.gz + source.json(含 SHA256 與查詢參數)

用法:
    python fetch_caa.py            # 抓取今日快照
    python fetch_caa.py --force    # 同日已抓過仍重抓
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import prune_caa_snapshots

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_CAA_ROOT = PIPELINE_ROOT / "data" / "raw" / "caa"

SERVICE_ROOT = "https://dronegis.caa.gov.tw/server/rest/services/Hosted"
LAYER = "UAV_fs_ryg"
LAYER_ID = 0
PAGE_SIZE = 1000  # 伺服器 maxRecordCount 為 2000,取一半以策安全
TAICHUNG_BBOX = {"xmin": 120.40, "ymin": 23.90, "xmax": 121.50, "ymax": 24.50}
UA = "taichung-drone-guide-pipeline/0.2 (course project; contact: repo docs)"
REQUEST_INTERVAL_SEC = 1.5
TIMEOUT = 120

LAYER_NOTES = {
    "UAV_fs_ryg": "採用。官方紅黃綠分區,屬性完整,含機場四周禁止/200呎以上範圍。",
    "NFZ": "不採用。與 UAV_fs_ryg 大量重疊,欄位為英文代碼且無顏色分級,重複上圖只會加噪。",
    "EMG_Area": "不採用。實測臺中範圍 40 筆但屬性僅系統欄位,且含 2021 年即已到期的殘留資料,"
                "無可靠的有效期間可據以過濾。",
    "National_Park_fs": "不採用。臺中範圍僅 2 筆且屬性不足以形成有意義的圖層說明。",
    "Temporary_Area / Commercial_Port_fs": "不採用。實測查詢未回傳合法 JSON。",
}


class CaaFetchError(RuntimeError):
    pass


def request_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
        raw = response.read()
    try:
        return json.loads(raw.decode("utf-8"))
    except json.JSONDecodeError as error:
        raise CaaFetchError(f"回應不是合法 JSON({len(raw)} bytes):{raw[:200]!r}") from error


def build_query_url(**overrides) -> str:
    params = {
        "geometry": json.dumps({**TAICHUNG_BBOX, "spatialReference": {"wkid": 4326}}),
        "geometryType": "esriGeometryEnvelope",
        "inSR": "4326",
        "spatialRel": "esriSpatialRelIntersects",
        "where": "1=1",
        "outFields": "*",
        "outSR": "4326",
        "f": "geojson",
    }
    params.update(overrides)
    return f"{SERVICE_ROOT}/{LAYER}/FeatureServer/{LAYER_ID}/query?" + urllib.parse.urlencode(params)


def fetch_all() -> tuple[list[dict], int, list[str]]:
    """分頁抓完 bbox 內全部圖徵。回傳 (features, 伺服器宣告總數, 查詢 URL 清單)。"""
    declared = request_json(build_query_url(returnCountOnly="true", f="json")).get("count")
    if declared is None:
        raise CaaFetchError("伺服器未回傳 count,無法確認抓取完整性")

    features: list[dict] = []
    urls: list[str] = []
    offset = 0
    while True:
        time.sleep(REQUEST_INTERVAL_SEC)
        url = build_query_url(resultOffset=str(offset), resultRecordCount=str(PAGE_SIZE))
        urls.append(url)
        payload = request_json(url)
        page = payload.get("features", [])
        features.extend(page)
        print(f"  第 {offset // PAGE_SIZE + 1} 頁:{len(page)} 筆(累計 {len(features)}/{declared}")
        if len(page) < PAGE_SIZE:
            break
        offset += PAGE_SIZE
        if offset > 100_000:
            raise CaaFetchError("分頁超過安全上限,疑似伺服器忽略 resultOffset")

    if len(features) != declared:
        raise CaaFetchError(f"抓取不完整:取得 {len(features)} 筆,伺服器宣告 {declared} 筆")
    return features, declared, urls


def main() -> int:
    parser = argparse.ArgumentParser(description="抓取民航局 dronegis 空域圖資(C0)")
    parser.add_argument("--force", action="store_true", help="同日已抓過仍重抓")
    args = parser.parse_args()

    fetched_at = datetime.now(timezone.utc)
    snapshot = fetched_at.strftime("%Y-%m-%d")
    snapshot_dir = RAW_CAA_ROOT / snapshot
    source_path = snapshot_dir / "source.json"
    if source_path.exists() and not args.force:
        print(f"[skip] 今日({snapshot})已有快照:{snapshot_dir}(--force 可強制重抓)")
        return 0

    print(f"[1/3] 查詢 {SERVICE_ROOT}/{LAYER}(臺中 bbox)")
    features, declared, urls = fetch_all()

    collection = {"type": "FeatureCollection", "features": features}
    payload = json.dumps(collection, ensure_ascii=False, separators=(",", ":"))
    snapshot_dir.mkdir(parents=True, exist_ok=True)
    # 原始快照約 11MB,以 gzip 儲存以免每次抓取都讓 repo 膨脹;
    # 內容仍是完整未經處理的伺服器回應,SHA256 記的是解壓後的位元組。
    geojson_path = snapshot_dir / "uav-fs-ryg.geojson.gz"
    with gzip.open(geojson_path, "wt", encoding="utf-8", compresslevel=9) as handle:
        handle.write(payload)
    legacy_path = snapshot_dir / "uav-fs-ryg.geojson"
    if legacy_path.exists():
        legacy_path.unlink()

    categories: dict[str, int] = {}
    colors: dict[str, int] = {}
    for feature in features:
        properties = feature.get("properties", {})
        category = properties.get("空域類別名稱") or "(無類別)"
        color = properties.get("空域顏色") or "(無顏色)"
        categories[category] = categories.get(category, 0) + 1
        colors[color] = colors.get(color, 0) + 1

    source = {
        "meta": {
            "serviceRoot": SERVICE_ROOT,
            "layer": LAYER,
            "layerId": LAYER_ID,
            "bbox": TAICHUNG_BBOX,
            "declaredCount": declared,
            "fetchedCount": len(features),
            "fetchedAt": fetched_at.isoformat(),
            "tool": "pipeline/fetch_caa.py",
            "license": "民航局公開圖資(dronegis.caa.gov.tw);使用前請確認官方授權條款",
            "layerNotes": LAYER_NOTES,
        },
        "queries": urls,
        "files": {
            "uav-fs-ryg.geojson.gz": {
                "gzipBytes": geojson_path.stat().st_size,
                "rawBytes": len(payload.encode("utf-8")),
                "sha256": hashlib.sha256(payload.encode("utf-8")).hexdigest(),
            }
        },
        "breakdown": {"byCategory": categories, "byColor": colors},
    }
    source_path.write_text(json.dumps(source, ensure_ascii=False, indent=2), "utf-8")

    print(f"[2/3] 取得 {len(features)} 筆(伺服器宣告 {declared})")
    print("  依空域類別:")
    for name, count in sorted(categories.items(), key=lambda kv: -kv[1]):
        print(f"    {count:>5}  {name}")
    print(f"  依空域顏色:{colors}")
    print(f"[3/3] 快照:{geojson_path.name}{geojson_path.stat().st_size:,} bytes gzip / "
          f"{len(payload.encode('utf-8')):,} bytes 原始)")

    # 每份 3 MB 進 repo、每月一份,一年 36 MB;對帳用最近三份就夠(R2-P3-3)。
    # 舊快照的 source.json 留著,所以「當時抓到什麼」仍有紀錄。
    pruned = prune_caa_snapshots.prune(RAW_CAA_ROOT, keep=3)
    if pruned:
        print(f"  已清理 {len(pruned)} 份舊快照的原始檔(保留最近 3 份):{pruned}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except CaaFetchError as error:
        print(f"[stop] {error}", file=sys.stderr)
        sys.exit(2)
