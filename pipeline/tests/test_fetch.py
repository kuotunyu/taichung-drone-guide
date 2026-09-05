# -*- coding: utf-8 -*-
"""fetch:接手時的兩個真實事故——列表是附加排序(取第一筆會抓到舊公告)、
版次字串只存在於舊附件檔名(新公告沒有,舊版第一步就 exit 2)。用存檔的頁面重現。"""
from __future__ import annotations

from pathlib import Path

import fetch


def _read(path: Path) -> str:
    return path.read_bytes().decode("utf-8", errors="replace")


def test_roc_compact_to_iso():
    assert fetch.roc_compact_to_iso("1150724") == "2026-07-24"
    assert fetch.roc_compact_to_iso("1141223") == "2025-12-23"


def test_sanitize_filename_strips_windows_reserved_chars():
    assert fetch.sanitize_filename('a:b*c?"d<e>f|g.pdf') == "a_b_c__d_e_f_g.pdf"
    assert fetch.sanitize_filename("   ") == "unnamed"


def test_list_page_115_1_had_single_row(snapshot_115_1: Path):
    items = fetch.discover_announcements(_read(snapshot_115_1 / "list-page.html"))
    assert [i["noticeCode"] for i in items] == ["6769"]
    assert items[0]["effectiveDate"] == "2026-06-24"


def test_list_page_115_2_sorted_by_effective_date_not_html_order(snapshot_115_2: Path):
    # 官網 HTML 順序是 6769(舊)在前、6794(新)在後;解析結果必須依生效日排,新在最後
    items = fetch.discover_announcements(_read(snapshot_115_2 / "list-page.html"))
    assert [i["noticeCode"] for i in items] == ["6769", "6794"]
    assert items[-1]["effectiveDate"] == "2026-07-24"
    assert items[-1]["effectiveCode"] == "1150724"


def test_version_tag_derived_from_position_within_roc_year(snapshot_115_2: Path):
    items = fetch.discover_announcements(_read(snapshot_115_2 / "list-page.html"))
    assert fetch.derive_version_tag(items, items[0])[:2] == ("115-1", "115年度第1次修正")
    assert fetch.derive_version_tag(items, items[1])[:2] == ("115-2", "115年度第2次修正")


def test_cross_check_accepts_chinese_numeral_in_body(snapshot_115_1: Path):
    # 115-1 內文寫「115年第一次修正」(中文數字),推導 115-1 應一致;115-2 應報不符
    html = _read(snapshot_115_1 / "detail-page.html")
    assert fetch.cross_check_version(html, "115-1") is None
    warning = fetch.cross_check_version(html, "115-2")
    assert warning is not None and "不符" in warning


def test_cross_check_is_silent_when_body_has_no_version(snapshot_115_2: Path):
    html = _read(snapshot_115_2 / "detail-page.html")
    assert fetch.cross_check_version(html, "115-2") is None


def test_metadata_115_2_is_delta_with_announced_date(snapshot_115_2: Path):
    items = fetch.discover_announcements(_read(snapshot_115_2 / "list-page.html"))
    meta = fetch.extract_metadata(_read(snapshot_115_2 / "detail-page.html"), items[-1], items)
    assert meta["versionTag"] == "115-2"
    assert meta["effectiveDate"] == "2026-07-24"
    assert meta["announcedAt"] == "2026-07-23"
    assert meta["deltaCount"] == 4
    assert meta["zoneCount"] is None
    assert meta["isDelta"] is True
    assert meta["pageLastModified"] is not None and meta["pageLastModified"].startswith("2026-07-23")


def test_metadata_115_1_is_full_reissue_with_515(snapshot_115_1: Path):
    # 115-1 內文同時提到上一期(114年12月)與本期日期;發布日必須錨定本期生效日回推
    items = fetch.discover_announcements(_read(snapshot_115_1 / "list-page.html"))
    meta = fetch.extract_metadata(_read(snapshot_115_1 / "detail-page.html"), items[-1], items)
    assert meta["versionTag"] == "115-1"
    assert meta["effectiveDate"] == "2026-06-24"
    assert meta["announcedAt"] == "2026-06-15"
    assert meta["zoneCount"] == 515
    assert meta["deltaCount"] is None
    assert meta["isDelta"] is False
