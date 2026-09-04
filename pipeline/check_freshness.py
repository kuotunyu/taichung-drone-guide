# -*- coding: utf-8 -*-
"""資料時效性檢查:本地交付資料是不是官方最新一期?

接手稽核時,這個問題只能靠人工開官網比對——而實際情況是專案落後了一期:
官方 1150724 公告(115年度第2次修正)已於 2026-07-24 生效,本地卻停在 1150624。
這支腳本把它變成一行可重跑的指令。

檢查兩件事:
1. 臺中市政府公告:官網列表最新一期的生效日 vs app/public/data/zones-manifest.json。
2. 民航局 dronegis 圖資:本地快照抓取日距今多久(該服務沒有版次概念,只能看鮮度)。

exit code:
  0  本地即為最新
  1  官方有更新(或本地資料明顯過舊)——需要重跑 pipeline
  2  無法判定(網路失敗、頁面改版),需人工確認;絕不靜默當成「最新」

用法:
    python check_freshness.py
    python check_freshness.py --max-caa-age-days 30
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import fetch  # 重用 fetch.py 的列表頁解析,避免兩份會漂移的爬取邏輯

PIPELINE_ROOT = Path(__file__).resolve().parent
APP_DATA_DIR = PIPELINE_ROOT.parent / "app" / "public" / "data"
RAW_CAA_ROOT = PIPELINE_ROOT / "data" / "raw" / "caa"

DEFAULT_MAX_CAA_AGE_DAYS = 30


def check_city(now: datetime) -> tuple[int, list[str]]:
    lines: list[str] = []
    manifest_path = APP_DATA_DIR / "zones-manifest.json"
    if not manifest_path.exists():
        return 2, [f"[?] 找不到 {manifest_path},無法判定本地版次"]
    manifest = json.loads(manifest_path.read_text("utf-8"))
    local_effective = manifest.get("effectiveAt")
    local_version = manifest.get("announcementVersion")
    local_count = manifest.get("zoneCount")

    try:
        response = fetch.polite_get(fetch.LIST_URL)
        announcements = fetch.discover_announcements(fetch.decode_html(response))
    except Exception as error:  # noqa: BLE001 - 網路/解析失敗一律當成無法判定
        return 2, [f"[?] 無法取得官網公告列表:{error}"]

    dated = [a for a in announcements if a["effectiveDate"]]
    if not dated:
        return 2, ["[?] 官網列表解析不到任何帶生效日的公告——頁面可能已改版,請人工確認"]

    latest = dated[-1]
    lines.append(f"    本地:{local_version}(生效 {local_effective},{local_count} 處)")
    lines.append(f"    官網:{latest['title']}(生效 {latest['effectiveDate']})")

    if latest["effectiveDate"] > (local_effective or ""):
        lines.append("[!] 官方已有更新公告,本地資料落後。")
        lines.append("    重跑:python fetch.py && python parse_delta.py && python merge.py "
                     "&& python validate.py && python simplify.py")
        lines.append("    (若該期是完整重新公告而非增修,改走 parse_main.py + parse_overflow.py + assemble.py)")
        return 1, lines
    if latest["effectiveDate"] < (local_effective or ""):
        lines.append("[?] 本地版次比官網還新——請確認是否誤用了測試資料或官網暫時撤下公告。")
        return 2, lines

    lines.append("[v] 臺中市政府公告:本地即為最新。")
    # 即使版次相同,也提醒官方更新週期
    cycle = manifest.get("updateCycleMonths")
    if cycle and local_effective:
        effective = datetime.fromisoformat(local_effective).replace(tzinfo=timezone.utc)
        age_days = (now - effective).days
        lines.append(f"    生效至今 {age_days} 天(官方更新週期約 {cycle} 個月)")
    return 0, lines


def check_caa(now: datetime, max_age_days: int) -> tuple[int, list[str]]:
    lines: list[str] = []
    manifest_path = APP_DATA_DIR / "caa-manifest.json"
    if not manifest_path.exists():
        return 1, ["[!] 找不到 caa-manifest.json——民航局空域圖層尚未產出,"
                   "GPS 查詢將無法比對機場周邊與限航空域。重跑:python fetch_caa.py && python assemble_caa.py"]
    manifest = json.loads(manifest_path.read_text("utf-8"))
    fetched_at = manifest.get("fetchedAt")
    try:
        fetched = datetime.fromisoformat(fetched_at)
    except (TypeError, ValueError):
        return 2, [f"[?] caa-manifest.json 的 fetchedAt 無法解析:{fetched_at!r}"]
    if fetched.tzinfo is None:
        fetched = fetched.replace(tzinfo=timezone.utc)

    age = now - fetched
    lines.append(f"    本地快照:{fetched.date()}{manifest.get('featureCount')} 處,"
                 f"距今 {age.days} 天)")
    # dronegis 沒有版次概念,官方隨時可能調整;只能以鮮度把關
    if age > timedelta(days=max_age_days):
        lines.append(f"[!] 民航局圖資快照已超過 {max_age_days} 天,建議重抓:"
                     "python fetch_caa.py --force && python assemble_caa.py")
        return 1, lines
    lines.append("[v] 民航局空域圖資:在可接受的鮮度範圍內。")
    return 0, lines


def main() -> int:
    parser = argparse.ArgumentParser(description="資料時效性檢查")
    parser.add_argument("--max-caa-age-days", type=int, default=DEFAULT_MAX_CAA_AGE_DAYS)
    parser.add_argument("--skip-network", action="store_true", help="只檢查本地檔案鮮度,不連官網")
    args = parser.parse_args()

    now = datetime.now(timezone.utc)
    print(f"資料時效性檢查 @ {now.isoformat(timespec='seconds')}")
    print()

    print("[1/2] 臺中市政府公告")
    if args.skip_network:
        city_code, city_lines = 0, ["    (--skip-network:略過官網比對)"]
    else:
        city_code, city_lines = check_city(now)
    for line in city_lines:
        print(line)
    print()

    print("[2/2] 交通部民航局空域圖資")
    caa_code, caa_lines = check_caa(now, args.max_caa_age_days)
    for line in caa_lines:
        print(line)
    print()

    code = max(city_code, caa_code)
    print({0: "結論:本地資料為最新。", 1: "結論:有資料需要更新(見上)。",
           2: "結論:無法判定,需人工確認(見上)。"}[code])
    return code


if __name__ == "__main__":
    sys.exit(main())
