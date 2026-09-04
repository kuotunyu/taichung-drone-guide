# -*- coding: utf-8 -*-
"""B0:官方來源快照下載器。

從台中市政府交通局「遙控無人機」公告列表頁動態發現當期公告與附件連結,
下載至 pipeline/data/raw/<生效日>_<版次>/,並記錄 SHA256/大小/時間到 source.json。

原則(對應 docs/PROJECT_RECOVERY_PLAN.md TASK-03):
- 不寫死附件檔名;附件連結一律從公告頁解析取得。
- 對政府網站保守請求:自訂 User-Agent、請求間隔、有限重試。
- 同版次已下載過則跳過(以版次字串判斷)。
- 下載大小與伺服器 Content-Length 交叉核對,不符即報錯,不靜默接受。

用法:
    python fetch.py            # 正常執行
    python fetch.py --force    # 忽略已存在的同版次快照,強制重下載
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

BASE = "https://www.traffic.taichung.gov.tw"
LIST_URL = BASE + "/form/index.asp?Parser=2,7,523,52"
# 規劃時已驗證的當期公告(僅作為列表頁解析失敗時的 fallback,並會印出警告)
FALLBACK_DETAIL_URL = BASE + "/form/index-1.asp?Parser=2,7,523,52,,,6769"

RAW_ROOT = Path(__file__).resolve().parent / "data" / "raw"
UA = "taichung-drone-guide-pipeline/0.1 (course project; contact: repo docs)"
REQUEST_INTERVAL_SEC = 2.0
TIMEOUT = 60
RETRIES = 2

session = requests.Session()
session.headers.update({"User-Agent": UA})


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
    raise RuntimeError(f"GET 重試耗盡:{url}") from last_error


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


def discover_detail_url(list_html: str) -> str:
    """從列表頁找『無人機』相關公告的 index-1.asp 詳情連結(取列表第一筆=當期)。"""
    pattern = re.compile(
        r"""href=["']?([^"'>\s]*index-1\.asp\?Parser=2,7,523,52[^"'>\s]*)["']?""",
        re.IGNORECASE,
    )
    candidates = [urljoin(BASE + "/form/", match) for match in pattern.findall(list_html)]
    if not candidates:
        print("  [warn] 列表頁未解析到公告連結,使用規劃時驗證的 fallback URL", file=sys.stderr)
        return FALLBACK_DETAIL_URL
    return candidates[0]


def extract_metadata(detail_html: str) -> dict:
    """從公告頁抽出版次/生效日/場域數等中繼資料;抽不到的欄位記 None(不猜)。"""
    meta: dict = {"versionLabel": None, "versionTag": None, "effectiveDate": None, "zoneCount": None}

    version_match = re.search(r"(1\d{2})年度第(\d+)次修正", detail_html)
    if version_match:
        roc_year, revision = version_match.groups()
        meta["versionLabel"] = f"{roc_year}年度第{revision}次修正"
        meta["versionTag"] = f"{roc_year}-{revision}"

    # 樣式一:1150624生效;樣式二:115年6月24日…生效
    compact = re.search(r"(1\d{2})(\d{2})(\d{2})生效", detail_html)
    verbose = re.search(r"(1\d{2})年(\d{1,2})月(\d{1,2})日[^。]{0,12}生效", detail_html)
    date_match = compact or verbose
    if date_match:
        roc_year, month, day = (int(g) for g in date_match.groups())
        meta["effectiveDate"] = f"{roc_year + 1911:04d}-{month:02d}-{day:02d}"

    zone_match = re.search(r"共\s*(\d{3,4})\s*處", detail_html)
    if zone_match:
        meta["zoneCount"] = int(zone_match.group(1))

    return meta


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
        raise RuntimeError(
            f"下載不完整:{dest.name} 收到 {size} bytes,header 宣告 {header_length}"
        )
    return {"sha256": digest.hexdigest(), "bytes": size, "contentLengthHeader": header_length}


def main() -> int:
    parser = argparse.ArgumentParser(description="官方來源快照下載器(B0)")
    parser.add_argument("--force", action="store_true", help="同版次已存在仍強制重下載")
    args = parser.parse_args()

    print(f"[1/4] 抓取列表頁:{LIST_URL}")
    list_response = polite_get(LIST_URL)
    list_html = decode_html(list_response)

    detail_url = discover_detail_url(list_html)
    print(f"[2/4] 抓取公告頁:{detail_url}")
    detail_response = polite_get(detail_url)
    detail_html = decode_html(detail_response)

    meta = extract_metadata(detail_html)
    if not meta["versionTag"]:
        print("[stop] 公告頁抽不到『NNN年度第N次修正』版次字串——頁面結構可能已改版,請人工確認。", file=sys.stderr)
        return 2

    snapshot_name = f"{meta['effectiveDate'] or 'unknown-date'}_{meta['versionTag']}"
    snapshot_dir = RAW_ROOT / snapshot_name
    source_json_path = snapshot_dir / "source.json"

    if source_json_path.exists() and not args.force:
        existing = json.loads(source_json_path.read_text("utf-8"))
        if existing.get("meta", {}).get("versionTag") == meta["versionTag"]:
            print(f"[skip] 版次 {meta['versionLabel']} 已有快照:{snapshot_dir}(--force 可強制重抓)")
            return 0

    attachments = discover_attachments(detail_html, detail_url)
    if not attachments:
        print("[stop] 公告頁解析不到任何 df_ufiles 附件連結——頁面結構可能已改版,請人工確認。", file=sys.stderr)
        return 2
    print(f"[3/4] 版次 {meta['versionLabel']}(生效 {meta['effectiveDate']},公告場域數 {meta['zoneCount']}),附件 {len(attachments)} 件")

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
            raise RuntimeError(
                f"HEAD 交叉核對不符:{attachment['filename']} HEAD={head_length} 實收={info['bytes']}"
            )
        records.append(
            {
                "filename": attachment["filename"],
                "url": attachment["url"],
                "sha256": info["sha256"],
                "bytes": info["bytes"],
                "headContentLength": head_length,
                "downloadedAt": datetime.now(timezone.utc).isoformat(),
            }
        )

    source = {
        "meta": {
            **meta,
            "listUrl": LIST_URL,
            "detailUrl": detail_url,
            "fetchedAt": datetime.now(timezone.utc).isoformat(),
            "tool": "pipeline/fetch.py",
        },
        "files": records,
    }
    source_json_path.write_text(json.dumps(source, ensure_ascii=False, indent=2), "utf-8")

    print(f"[4/4] 快照完成:{snapshot_dir}")
    for record in records:
        print(f"  - {record['filename']}  {record['bytes']:,} bytes  sha256={record['sha256'][:16]}…")
    return 0


if __name__ == "__main__":
    sys.exit(main())
