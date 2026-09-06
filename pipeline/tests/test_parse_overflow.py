# -*- coding: utf-8 -*-
"""parse_overflow:座標點過多表的 8 欄對應到主表哪些項次。

接手時這個對應寫死成 COLUMN_SEQS = [[1],[2],[3],[4],[5],[6,7,8,9],[131],[267]],
新一期公告只要項次重編就錯,而且 assemble.py 直接信它、錯了不一定被抓到
(docs/ROADMAP.md R2-P1-5)。改由欄頭與主表推導,寫死的版本降級為 115-1 的回歸斷言。
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

import parse_overflow

HEADERS_115_1 = [
    "公路總局臺61-臺中",
    "公路總局臺63-臺中",
    "公路總局臺74-臺中",
    "高鐵-臺中",
    "臺鐵-臺中",
    "高速公路兩側範圍(中區)",
    "中157 高美重要濕地",
    "中302 臺中捷運綠線",
]


def _zone(seq: int, raw_name: str, external: bool = True) -> dict:
    return {"seq": seq, "rawName": raw_name, "coordSource": "external" if external else "inline"}


def test_derive_matches_115_1_hardcoded_mapping():
    zones = [
        _zone(1, "公路局臺61-臺中"),
        _zone(2, "公路局臺63-臺中"),
        _zone(3, "公路局臺74-臺中"),
        _zone(4, "高鐵-臺中"),
        _zone(5, "臺鐵-臺中"),
        _zone(6, "高速公路兩側範圍(中區)1"),
        _zone(7, "高速公路兩側範圍(中區)2"),
        _zone(8, "高速公路兩側範圍(中區)3"),
        _zone(9, "高速公路兩側範圍(中區)4"),
        _zone(10, "中1 臺中國家歌劇院", external=False),
        _zone(131, "中157 高美重要濕地"),
        _zone(267, "中302 臺中捷運綠線"),
    ]
    assert parse_overflow.derive_column_seqs(HEADERS_115_1, zones) == [
        [1],
        [2],
        [3],
        [4],
        [5],
        [6, 7, 8, 9],
        [131],
        [267],
    ]


def test_derive_survives_renumbering():
    """新公告項次重編:欄對應要跟著主表走,不是跟著上一期的數字走。"""
    zones = [_zone(12, "公路局臺61-臺中"), _zone(13, "高鐵-臺中")]
    assert parse_overflow.derive_column_seqs(["公路總局臺61-臺中", "高鐵-臺中"], zones) == [[12], [13]]


def test_prefix_column_only_claims_external_zones():
    """真實資料的形狀:115-1 的「高速公路兩側範圍(中區)」共 6 項,只有前 4 項的座標在外部表,
    後 2 項在主表內。前綴比對若不過濾 external,會把兩份不同來源的座標混進同一個聯合幾何。"""
    zones = [
        _zone(6, "高速公路兩側範圍(中區)1"),
        _zone(7, "高速公路兩側範圍(中區)2"),
        _zone(8, "高速公路兩側範圍(中區)3"),
        _zone(9, "高速公路兩側範圍(中區)4"),
        _zone(10, "高速公路兩側範圍(中區)5", external=False),
        _zone(11, "高速公路兩側範圍(中區)6", external=False),
    ]
    assert parse_overflow.derive_column_seqs(["高速公路兩側範圍(中區)"], zones) == [[6, 7, 8, 9]]


def test_derive_rejects_header_without_external_zone():
    with pytest.raises(parse_overflow.StructuralError, match="找不到"):
        parse_overflow.derive_column_seqs(["不存在的欄"], [_zone(1, "公路局臺61-臺中")])


def test_derive_rejects_unclaimed_external_zone():
    """主表說某場域座標在外部表,但沒有任何一欄認領它——那就是少了一欄,不能靜默。"""
    with pytest.raises(parse_overflow.StructuralError, match="未被任何欄認領"):
        parse_overflow.derive_column_seqs(["高鐵-臺中"], [_zone(4, "高鐵-臺中"), _zone(5, "臺鐵-臺中")])


def test_derive_rejects_inline_zone_claimed_by_column():
    """欄頭對到的是 inline 場域(座標明明在主表裡)——資料或欄頭有問題,不能兩邊都收。"""
    with pytest.raises(parse_overflow.StructuralError, match="不是 external"):
        parse_overflow.derive_column_seqs(["高鐵-臺中"], [_zone(4, "高鐵-臺中", external=False)])


@pytest.mark.slow
def test_115_1_real_snapshot_derivation_equals_shipped_mapping(pipeline_root: Path):
    zones_path = pipeline_root / "data" / "intermediate" / "2026-06-24_115-1" / "zones.jsonl"
    zones = [json.loads(line) for line in zones_path.read_text("utf-8").splitlines() if line.strip()]
    result = parse_overflow.parse("2026-06-24_115-1")
    assert [column["seqs"] for column in result["columns"]] == parse_overflow.COLUMN_SEQS_115_1
    assert (
        parse_overflow.derive_column_seqs([c["header"] for c in result["columns"]], zones)
        == parse_overflow.COLUMN_SEQS_115_1
    )
