# -*- coding: utf-8 -*-
"""parse_delta:用 repo 內 1150724 的真實提報表 PDF 做整合測試。"""
from __future__ import annotations

from pathlib import Path

import fitz
import pytest

import parse_delta
import pdf_kind


def test_roc_date_to_iso():
    assert parse_delta.roc_date_to_iso("115/7/24") == ("2026-07-24", False)
    assert parse_delta.roc_date_to_iso("999/12/31") == (None, True)  # 官方「無終止日」哨兵
    with pytest.raises(parse_delta.StructuralError):
        parse_delta.roc_date_to_iso("2026-07-24")


def test_assert_header_accepts_whitespace_variants():
    row = [h.replace("(", " (\n") for h in parse_delta.EXPECTED_HEADERS]
    parse_delta.assert_header(row, 1)  # 不 raise 即通過


def test_assert_header_rejects_reordered_columns():
    row = list(parse_delta.EXPECTED_HEADERS)
    row[1], row[2] = row[2], row[1]
    with pytest.raises(parse_delta.StructuralError):
        parse_delta.assert_header(row, 1)


@pytest.fixture(scope="module")
def delta_items(snapshot_115_2: Path):
    pdf_path = pdf_kind.find_by_kind(snapshot_115_2, "delta")
    document = fitz.open(pdf_path)
    items = []
    for page_index in range(document.page_count):
        page = document[page_index]
        table = page.find_tables().tables[0]
        rows = table.extract()
        parse_delta.assert_header(rows[0], page_index + 1)
        for row_index in range(1, len(rows)):
            items.append(
                parse_delta.parse_row(rows[row_index], page_index + 1, page, table.rows[row_index].cells)
            )
    document.close()
    return items


@pytest.mark.slow
def test_1150724_has_four_items_in_order(delta_items):
    assert [(i["action"], i["zoneId"]) for i in delta_items] == [
        ("修正", "中249"),
        ("新增", "中249-1"),
        ("修正", "中509"),
        ("新增", "中509-1"),
    ]
    assert [i["rowSeq"] for i in delta_items] == [1, 2, 3, 4]


@pytest.mark.slow
def test_geometry_types_and_radii(delta_items):
    by_id = {i["zoneId"]: i for i in delta_items}
    assert by_id["中249"]["geometryType"] == "多邊形"
    assert len(by_id["中249"]["coords"]) == 6, "表格抽取曾把長座標欄截斷;bbox 交叉核對必須抓到 6 對"
    assert by_id["中249"]["radiusM"] is None
    assert by_id["中249-1"]["geometryType"] == "圓形"
    assert by_id["中249-1"]["radiusM"] == 5000.0
    assert by_id["中509"]["radiusM"] == 250.0
    assert by_id["中509-1"]["radiusM"] == 5000.0
    assert by_id["中509"]["coords"] == [["1203625.5", "241205.9"]]


@pytest.mark.slow
def test_conditions_and_validity(delta_items):
    by_id = {i["zoneId"]: i for i in delta_items}
    assert by_id["中249"]["condition"] == "禁止"
    assert by_id["中249-1"]["condition"] == "限制"
    assert "演習期間" in by_id["中509-1"]["restrictionText"]
    for item in delta_items:
        assert item["validFrom"] == "2026-07-24"
        assert item["validTo"] is None and item["validToOpenEnded"] is True
