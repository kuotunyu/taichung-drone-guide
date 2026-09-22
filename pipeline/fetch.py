# -*- coding: utf-8 -*-
"""B0:官方來源快照下載器。

從臺中市政府交通局「遙控無人機」公告列表頁動態發現**最新一期**公告與附件連結,
下載至 pipeline/data/raw/<生效日>_<版次>/,並記錄 SHA256/大小/時間/角色到 source.json。

原則(對應 PROJECT_RECOVERY_PLAN TASK-03,已封存於專案外,見 docs/MAINTENANCE.md〈備份〉):
- 不寫死附件檔名;附件連結一律從公告頁解析取得,角色以 PDF 內容判別。
- 對政府網站保守請求:自訂 User-Agent、請求間隔、有限重試。
- 同版次已下載過則跳過(以生效日 + 公告編號判斷)。
- 下載大小與伺服器 Content-Length 交叉核對,不符即報錯,不靜默接受。

換期教訓(2026-09-05 接手稽核):
- 列表頁是**附加排序**,新公告在後。舊版取 candidates[0] 會抓到舊公告。
  現改為解析全部公告、依標題內的 (NNNNNNN生效) 取生效日最新者。
- 版次字串「NNN年度第N次修正」在 115-1 只存在於附件**檔名**,頁面內文寫的是
  「115年第一次修正」(中文數字)。1150724 的附件沒有版次前綴,舊版因此 exit 2。
  現改為由列表頁的年度序位推導版次,並以內文的中文數字寫法交叉核對。
- 公告頁內文會同時提到上一期與本期的日期,舊版 re.search 取全文第一個日期會取到
  上一期。現改為以標題的 (NNNNNNN生效) 為準,再據此定位發布日。

用法:
    python fetch.py            # 正常執行
    python fetch.py --force    # 忽略已存在的同版次快照,強制重下載
    python fetch.py --list     # 只列出官網目前所有公告,不下載
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urljoin

import requests

import pdf_kind

BASE = "https://www.traffic.taichung.gov.tw"
LIST_URL = BASE + "/form/index.asp?Parser=2,7,523,52"

RAW_ROOT = Path(__file__).resolve().parent / "data" / "raw"
UA = "taichung-drone-guide-pipeline/0.2 (course project; contact: repo docs)"
REQUEST_INTERVAL_SEC = 2.0
TIMEOUT = 60
RETRIES = 2

CN_DIGITS = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10}

session = requests.Session()
session.headers.update({"User-Agent": UA})


class FetchError(RuntimeError):
    pass


def polite_get(url: str, **kwargs) -> requests.Response:
    """帶重試與間隔的 GET。最後一次失敗直接拋出。"""
    last_error: Exception | None = None
    for attempt in range(RETRIES + 1):
        try:
            time.sleep(REQUEST_INTERVAL_SEC if attempt == 0 else REQUEST_INTERVAL_SEC * 2)
            response = session.get(url, timeout=TIMEOUT, **kwargs)
            response.raise_for_status()
            return response
        except Exception as error:  # noqa: BLE001 - 重試後如實上拋
            last_error = error
            print(f"  [retry {attempt + 1}/{RETRIES}] GET 失敗:{url}{error}", file=sys.stderr)
    raise FetchError(f"GET 重試耗盡:{url}") from last_error


def decode_html(response: requests.Response) -> str:
    """政府舊站編碼不可靠:先試 UTF-8,含替換字元再退 Big5。"""
    raw = response.content
    text = raw.decode("utf-8", errors="replace")
    if "�" in text:
        try:
            big5 = raw.decode("big5", errors="replace")
            if big5.count("�") < text.count("�"):
                return big5
        except Exception:  # noqa: BLE001
            pass
    return text


def roc_compact_to_iso(code: str) -> str:
    """1150724 轉為 2026-07-24。"""
    roc_year, month, day = int(code[:3]), int(code[3:5]), int(code[5:7])
    return f"{roc_year + 1911:04d}-{month:02d}-{day:02d}"


def discover_announcements(list_html: str) -> list[dict]:
    """解析列表頁的全部公告。回傳依生效日遞增排序的清單。

    列表頁是附加排序(舊在前、新在後),不可依賴順序,一律以標題內的
    (NNNNNNN生效) 判定新舊。抓不到生效日的列會被保留但排在最前,並標記
    effectiveDate=None,由呼叫端決定是否停下。
    """
    pattern = re.compile(
        r"""<a\s+href=["']?([^"'>\s]*index-1\.asp\?Parser=2,7,523,52[^"'>\s]*)["']?[^>]*>(.*?)</a>""",
        re.IGNORECASE | re.DOTALL,
    )
    announcements: list[dict] = []
    seen: set[str] = set()
    for href, title_html in pattern.findall(list_html):
        url = urljoin(BASE + "/form/", href)
        if url in seen:
            continue
        seen.add(url)
        title = re.sub(r"\s+", "", re.sub(r"<[^>]+>", "", title_html))
        code_match = re.search(r"(1\d{6})生效", title)
        notice_match = re.search(r",(\d+)$", url)
        announcements.append(
            {
                "url": url,
                "title": title,
                "noticeCode": notice_match.group(1) if notice_match else None,
                "effectiveCode": code_match.group(1) if code_match else None,
                "effectiveDate": roc_compact_to_iso(code_match.group(1)) if code_match else None,
            }
        )
    announcements.sort(key=lambda a: (a["effectiveDate"] or "", a["noticeCode"] or ""))
    return announcements


def derive_version_tag(announcements: list[dict], chosen: dict) -> tuple[str, str, str]:
    """由同一民國年度內的公告序位推導版次。回傳 (versionTag, versionLabel, source)。"""
    if not chosen["effectiveCode"]:
        raise FetchError("選定公告的標題抓不到 (NNNNNNN生效) 代碼,無法推導版次")
    roc_year = chosen["effectiveCode"][:3]
    same_year = [a for a in announcements if (a["effectiveCode"] or "")[:3] == roc_year]
    index = same_year.index(chosen) + 1
    return f"{roc_year}-{index}", f"{roc_year}年度第{index}次修正", "derived-from-list-order"


def cross_check_version(detail_html: str, version_tag: str) -> str | None:
    """以公告內文的版次寫法交叉核對推導結果。不一致回傳警告字串,一致回 None。"""
    roc_year, index = version_tag.split("-")
    text = re.sub(r"<[^>]+>", "", detail_html)
    # 樣式一:115年度第1次修正(多見於附件檔名);樣式二:115年第一次修正(內文)
    explicit = re.search(rf"{roc_year}年度第(\d+)次修正", text)
    if explicit:
        return None if explicit.group(1) == index else (
            f"內文版次「{roc_year}年度第{explicit.group(1)}次修正」與推導的第 {index} 次不符"
        )
    chinese = re.search(rf"{roc_year}年第([一二三四五六七八九十])次修正", text)
    if chinese:
        value = CN_DIGITS.get(chinese.group(1))
        return None if str(value) == index else (
            f"內文版次「{roc_year}年第{chinese.group(1)}次修正」與推導的第 {index} 次不符"
        )
    return None  # 內文沒提版次(增修公告常見),不視為不符


def extract_metadata(detail_html: str, chosen: dict, announcements: list[dict]) -> dict:
    """從公告頁抽出版次/發布日/生效日/場域數;抽不到的欄位記 None(不猜)。"""
    text = re.sub(r"\s+", "", re.sub(r"<[^>]+>", " ", detail_html))
    version_tag, version_label, tag_source = derive_version_tag(announcements, chosen)

    effective_date = chosen["effectiveDate"]
    roc_year, month, day = (
        int(chosen["effectiveCode"][:3]),
        int(chosen["effectiveCode"][3:5]),
        int(chosen["effectiveCode"][5:7]),
    )
    # 內文會同時提到上一期與本期,故以本期生效日為錨點回頭找「已於…發布」
    announced_at = None
    anchor = re.search(
        rf"已於(1\d{{2}})年(\d{{1,2}})月(\d{{1,2}})日發布[^。]{{0,24}}並於{roc_year}年{month}月{day}日生效",
        text,
    )
    if anchor:
        a_year, a_month, a_day = (int(g) for g in anchor.groups())
        announced_at = f"{a_year + 1911:04d}-{a_month:02d}-{a_day:02d}"

    zone_match = re.search(r"禁止或限制遙控無人機飛行區域共(\d+)處", text)
    delta_match = re.search(r"本次新增及修正共(\d+)處", text)
    modified_match = re.search(r"最後異動時間[^0-9]*(\d{4}-\d{2}-\d{2}\s*[\d:]+)", detail_html)

    return {
        "versionLabel": version_label,
        "versionTag": version_tag,
        "versionTagSource": tag_source,
        "announcementTitle": chosen["title"],
        "noticeCode": chosen["noticeCode"],
        "announcedAt": announced_at,
        "effectiveDate": effective_date,
        "zoneCount": int(zone_match.group(1)) if zone_match else None,
        "deltaCount": int(delta_match.group(1)) if delta_match else None,
        "isDelta": delta_match is not None and zone_match is None,
        "pageLastModified": modified_match.group(1).strip() if modified_match else None,
    }


def discover_attachments(detail_html: str, detail_url: str) -> list[dict]:
    """抽出公告頁的附件連結(df_ufiles 路徑,pdf/odt/doc 類)。"""
    pattern = re.compile(
        r"""href=["']?([^"'>\s]*df_ufiles[^"'>\s]*\.(?:pdf|odt|doc|docx|xls|xlsx|zip))["']?""",
        re.IGNORECASE,
    )
    seen: list[str] = []
    for match in pattern.findall(detail_html):
        url = urljoin(detail_url, match)
        if url not in seen:
            seen.append(url)
    return [{"url": url, "filename": sanitize_filename(unquote(url.rsplit("/", 1)[-1]))} for url in seen]


def sanitize_filename(name: str) -> str:
    return re.sub(r'[\\/:*?"<>|]', "_", name).strip() or "unnamed"


def head_content_length(url: str) -> int | None:
    """HEAD 交叉核對用;舊 IIS 可能不支援 HEAD,失敗回 None(改用 GET header)。"""
    try:
        time.sleep(REQUEST_INTERVAL_SEC)
        response = session.head(url, timeout=TIMEOUT, allow_redirects=True)
        if response.ok and response.headers.get("Content-Length"):
            return int(response.headers["Content-Length"])
    except Exception:  # noqa: BLE001
        pass
    return None


def download(url: str, dest: Path) -> dict:
    """串流下載;回傳 {sha256, bytes, contentLengthHeader};大小不符即拋錯。"""
    response = polite_get(url, stream=True)
    header_length = response.headers.get("Content-Length")
    digest = hashlib.sha256()
    size = 0
    with dest.open("wb") as handle:
        for chunk in response.iter_content(chunk_size=1 << 16):
            handle.write(chunk)
            digest.update(chunk)
            size += len(chunk)
    if header_length is not None and int(header_length) != size:
        raise FetchError(f"下載不完整:{dest.name} 收到 {size} bytes,header 宣告 {header_length}")
    return {"sha256": digest.hexdigest(), "bytes": size, "contentLengthHeader": header_length}


def main() -> int:
    parser = argparse.ArgumentParser(description="官方來源快照下載器(B0)")
    parser.add_argument("--force", action="store_true", help="同版次已存在仍強制重下載")
    parser.add_argument("--list", action="store_true", help="只列出官網目前所有公告")
    args = parser.parse_args()

    print(f"[1/4] 抓取列表頁:{LIST_URL}")
    list_response = polite_get(LIST_URL)
    list_html = decode_html(list_response)

    announcements = discover_announcements(list_html)
    if not announcements:
        print("[stop] 列表頁解析不到任何公告連結——頁面結構可能已改版,請人工確認。", file=sys.stderr)
        return 2

    print(f"  官網目前列出 {len(announcements)} 則公告(依生效日遞增):")
    for item in announcements:
        print(f"    - {item['effectiveDate'] or '(無生效日)'}  {item['title']}  [{item['noticeCode']}]")
    if args.list:
        return 0

    chosen = announcements[-1]
    if not chosen["effectiveDate"]:
        print("[stop] 最新一則公告的標題抓不到 (NNNNNNN生效),無法判定期別,請人工確認。", file=sys.stderr)
        return 2

    print(f"[2/4] 抓取公告頁:{chosen['url']}")
    detail_response = polite_get(chosen["url"])
    detail_html = decode_html(detail_response)

    meta = extract_metadata(detail_html, chosen, announcements)
    warning = cross_check_version(detail_html, meta["versionTag"])
    if warning:
        print(f"[stop] 版次交叉核對不符:{warning}——請人工確認後再執行。", file=sys.stderr)
        return 2

    snapshot_name = f"{meta['effectiveDate']}_{meta['versionTag']}"
    snapshot_dir = RAW_ROOT / snapshot_name
    source_json_path = snapshot_dir / "source.json"

    if source_json_path.exists() and not args.force:
        existing = json.loads(source_json_path.read_text("utf-8"))
        if existing.get("meta", {}).get("noticeCode") == meta["noticeCode"]:
            print(f"[skip] {meta['announcementTitle']} 已有快照:{snapshot_dir}(--force 可強制重抓)")
            return 0

    attachments = discover_attachments(detail_html, chosen["url"])
    if not attachments:
        print("[stop] 公告頁解析不到任何 df_ufiles 附件連結——頁面結構可能已改版,請人工確認。", file=sys.stderr)
        return 2
    kind_note = "增修公告" if meta["isDelta"] else "完整公告"
    print(
        f"[3/4] {meta['versionLabel']}{kind_note},發布 {meta['announcedAt']}"
        f"、生效 {meta['effectiveDate']}、公告場域數 {meta['zoneCount']}"
        f"、本次增修 {meta['deltaCount']} 處,附件 {len(attachments)} 件"
    )

    snapshot_dir.mkdir(parents=True, exist_ok=True)
    (snapshot_dir / "list-page.html").write_bytes(list_response.content)
    (snapshot_dir / "detail-page.html").write_bytes(detail_response.content)

    records = []
    for index, attachment in enumerate(attachments, start=1):
        dest = snapshot_dir / attachment["filename"]
        print(f"  [{index}/{len(attachments)}] 下載 {attachment['filename']}")
        info = download(attachment["url"], dest)
        head_length = head_content_length(attachment["url"])
        if head_length is not None and head_length != info["bytes"]:
            raise FetchError(
                f"HEAD 交叉核對不符:{attachment['filename']} HEAD={head_length} 實收={info['bytes']}"
            )
        record = {
            "filename": attachment["filename"],
            "url": attachment["url"],
            "sha256": info["sha256"],
            "bytes": info["bytes"],
            "headContentLength": head_length,
            "downloadedAt": datetime.now(timezone.utc).isoformat(),
        }
        if dest.suffix.lower() == ".pdf":
            probe = pdf_kind.probe(dest)
            record["kind"] = probe["kind"]
            record["scanned"] = probe["scanned"]
            record["pageCount"] = probe["pageCount"]
            record["kindEvidence"] = probe["evidence"]
        records.append(record)

    source = {
        "meta": {
            **meta,
            "listUrl": LIST_URL,
            "detailUrl": chosen["url"],
            "fetchedAt": datetime.now(timezone.utc).isoformat(),
            "tool": "pipeline/fetch.py",
            "allAnnouncements": announcements,
        },
        "files": records,
    }
    source_json_path.write_text(json.dumps(source, ensure_ascii=False, indent=2), "utf-8")

    print(f"[4/4] 快照完成:{snapshot_dir}")
    for record in records:
        role = record.get("kind", "-")
        scanned = "(掃描件)" if record.get("scanned") else ""
        print(
            f"  - [{role}{scanned}] {record['filename']}  "
            f"{record['bytes']:,} bytes  sha256={record['sha256'][:16]}…"
        )
    kinds = [r.get("kind") for r in records if r.get("kind")]
    if meta["isDelta"] and "delta" not in kinds:
        print(
            "  [warn] 頁面宣告為增修公告,但附件中沒有偵測到提報表(delta)——"
            "請人工確認附件內容後再往下跑 parse_delta.py",
            file=sys.stderr,
        )
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except FetchError as error:
        print(f"[stop] {error}", file=sys.stderr)
        sys.exit(2)
