# -*- coding: utf-8 -*-
"""資料時效性檢查:本地交付資料是不是官方最新一期?

接手稽核時,這個問題只能靠人工開官網比對——而實際情況是專案落後了一期:
官方 1150724 公告(115年度第2次修正)已於 2026-07-24 生效,本地卻停在 1150624。
這支腳本把它變成一行可重跑的指令。

預設檢查兩件會頻繁變動的事:
1. 臺中市政府公告:官網列表最新一期的生效日 vs app/public/data/zones-manifest.json。
2. 民航局 dronegis 圖資:本地快照抓取日距今多久(該服務沒有版次概念,只能看鮮度)。

--all 另外檢查兩件半年到數年才動一次的:
3. 內政部鄉鎮市區界線:data.gov.tw 資料集 7441 的下載檔名版本 vs 本地快照檔名。
4. 遙控無人機管理規則:全國法規資料庫的修正日期 vs data/reference-sources.json 的基準。

後兩項不放進預設,是因為它們變動極慢,每次跑都查只是白白打擾政府站台;
但也不能永遠不查——接手稽核時這兩項就是靠人工開網頁比對的。

exit code:
  0  本地即為最新
  1  官方有更新(或本地資料明顯過舊)——需要重跑 pipeline
  2  無法判定(網路失敗、頁面改版),需人工確認;絕不靜默當成「最新」

用法:
    python check_freshness.py
    python check_freshness.py --all              # 連界線與法規一起查(多 2 個請求)
    python check_freshness.py --max-caa-age-days 30
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import fetch  # 重用 fetch.py 的列表頁解析,避免兩份會漂移的爬取邏輯

PIPELINE_ROOT = Path(__file__).resolve().parent
APP_DATA_DIR = PIPELINE_ROOT.parent / "app" / "public" / "data"
RAW_CAA_ROOT = PIPELINE_ROOT / "data" / "raw" / "caa"
RAW_MOI_ROOT = PIPELINE_ROOT / "data" / "raw" / "moi"
REFERENCE_SOURCES_PATH = PIPELINE_ROOT / "data" / "reference-sources.json"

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


def _reference_sources() -> dict:
    return json.loads(REFERENCE_SOURCES_PATH.read_text("utf-8"))


def check_moi_districts() -> tuple[int, list[str]]:
    """行政區界線底圖。內政部這份 SHP 從 1140318 起就沒再換版,但「沒換過」不等於
    「不會換」——版本號直接寫在下載檔名裡,對比一次很便宜。"""
    lines: list[str] = []
    reference = _reference_sources()["moiDistricts"]
    expected = reference["expected"]

    local_files = sorted(RAW_MOI_ROOT.glob("moi-districts-*.zip"))
    if len(local_files) != 1:
        return 2, [f"[?] {RAW_MOI_ROOT} 下找到 {len(local_files)} 個 moi-districts-*.zip(預期 1),無法判定本地版本"]
    local_version = local_files[0].stem.rsplit("-", 1)[-1]
    if local_version != expected:
        return 2, [
            f"[?] 本地檔名版本 {local_version} 與 reference-sources.json 記的 {expected} 不一致——",
            "    有人只改了其中一邊,請先確認哪個才對。",
        ]

    try:
        response = fetch.polite_get(reference["apiUrl"])
        payload = response.json()
    except Exception as error:  # noqa: BLE001 - 網路/解析失敗一律當成無法判定
        return 2, [f"[?] 無法取得 data.gov.tw 資料集 metadata:{error}"]

    urls = [
        item.get("resourceDownloadUrl", "")
        for item in payload.get("result", {}).get("distribution", [])
    ]
    versions = sorted({m.group(1) for url in urls for m in [re.search(r"(1\d{6})\.zip", url)] if m})
    if not versions:
        return 2, [
            "[?] data.gov.tw 的下載網址裡找不到 1NNNNNN 版本號——API 或檔名規則可能已改,請人工確認",
            f"    取得的下載網址:{urls[:3]}",
        ]

    latest = versions[-1]
    lines.append(f"    本地:{local_files[0].name}")
    lines.append(f"    官方:{'、'.join(versions)}data.gov.tw 資料集 7441)")
    if latest > local_version:
        lines.append(f"[!] 內政部已釋出新版界線 {latest},本地停在 {local_version}。")
        lines.append("    重跑:python fetch_districts.py && python simplify_districts.py")
        lines.append("    (界線一換,場域的 district / districts 歸屬要重新產出:assemble.py 或 merge.py)")
        return 1, lines
    lines.append(f"[v] 行政區界線:本地即為最新({local_version})。")
    lines.append(f"    上次人工確認:{reference['lastVerifiedAt']}")
    return 0, lines


def check_drone_regulation() -> tuple[int, list[str]]:
    """遙控無人機管理規則。本地沒有對應的資料產出物,基準記在 reference-sources.json;
    法規一改,站上的法規懶人包與風險判定門檻都可能要跟著改,所以值得盯著。"""
    lines: list[str] = []
    reference = _reference_sources()["droneRegulation"]
    expected = reference["expected"]

    try:
        response = fetch.polite_get(reference["url"])
        html = fetch.decode_html(response)
    except Exception as error:  # noqa: BLE001
        return 2, [f"[?] 無法取得全國法規資料庫頁面:{error}"]

    if reference["name"] not in html:
        return 2, [f"[?] 頁面內容不含「{reference['name']}」——pcode {reference['pcode']} 可能已變更,請人工確認"]

    match = re.search(r"修正日期[^0-9]{0,40}(民國\s*\d+\s*年\s*\d+\s*月\s*\d+\s*日)", html)
    if not match:
        return 2, ["[?] 法規頁面解析不到「修正日期」——頁面可能已改版,請人工確認"]

    remote = re.sub(r"\s+", " ", match.group(1)).strip()
    lines.append(f"    本地基準:{expected}(上次人工確認 {reference['lastVerifiedAt']})")
    lines.append(f"    官網現況:{remote}")
    if remote != expected:
        lines.append("[!] 法規已修正,本地基準過期。")
        lines.append("    要做的事:讀新版條文,確認 250g 註冊門檻 / 2kg 操作證 / 400 呎高度限制")
        lines.append("    是否變動,必要時更新 app/src/data/content.ts 的法規懶人包與風險引擎門檻,")
        lines.append("    再更新 pipeline/data/reference-sources.json 的 expected 與 lastVerifiedAt。")
        return 1, lines
    lines.append("[v] 遙控無人機管理規則:現行版本與本地基準一致。")
    return 0, lines


def main() -> int:
    parser = argparse.ArgumentParser(description="資料時效性檢查")
    parser.add_argument("--max-caa-age-days", type=int, default=DEFAULT_MAX_CAA_AGE_DAYS)
    parser.add_argument("--skip-network", action="store_true", help="只檢查本地檔案鮮度,不連官網")
    parser.add_argument("--all", action="store_true",
                        help="連鮮少變動的來源也查:內政部行政區界線、遙控無人機管理規則")
    args = parser.parse_args()

    now = datetime.now(timezone.utc)
    print(f"資料時效性檢查 @ {now.isoformat(timespec='seconds')}")
    if not args.all:
        print("(預設只查市府公告與民航局圖資;界線與法規請加 --all)")
    print()

    steps: list[tuple[str, object]] = [
        ("臺中市政府公告",
         (lambda: (0, ["    (--skip-network:略過官網比對)"])) if args.skip_network
         else (lambda: check_city(now))),
        ("交通部民航局空域圖資", lambda: check_caa(now, args.max_caa_age_days)),
    ]
    if args.all:
        if args.skip_network:
            steps.append(("內政部鄉鎮市區界線",
                          lambda: (0, ["    (--skip-network:略過官網比對)"])))
            steps.append(("遙控無人機管理規則",
                          lambda: (0, ["    (--skip-network:略過官網比對)"])))
        else:
            steps.append(("內政部鄉鎮市區界線", check_moi_districts))
            steps.append(("遙控無人機管理規則", check_drone_regulation))

    codes: list[int] = []
    for index, (title, run) in enumerate(steps, start=1):
        print(f"[{index}/{len(steps)}] {title}")
        step_code, step_lines = run()
        codes.append(step_code)
        for line in step_lines:
            print(line)
        print()

    code = max(codes)
    print({0: "結論:本地資料為最新。", 1: "結論:有資料需要更新(見上)。",
           2: "結論:無法判定,需人工確認(見上)。"}[code])
    return code


if __name__ == "__main__":
    sys.exit(main())
