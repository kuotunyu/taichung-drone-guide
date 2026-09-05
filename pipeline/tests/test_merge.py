# -*- coding: utf-8 -*-
"""merge:增修公告套用到前一期清單的三個關鍵行為——圓形展開、提報表開環閉合不算退化、重編號。"""
from __future__ import annotations

import pytest

import merge
from assemble import load_districts
from geo_utils import vincenty_distance_m


@pytest.fixture(scope="module")
def districts():
    return load_districts()


def _item(**overrides):
    base = {
        "action": "新增",
        "rowSeq": 1,
        "zoneId": "中999",
        "name": "測試場域",
        "rawName": "中999 測試場域",
        "geometryType": "圓形",
        "coords": [["1203625.5", "241205.9"]],
        "radiusM": 250.0,
        "jurisdiction": "臺中市政府",
        "authority": "測試機關",
        "contact": "",
        "condition": "禁止",
        "restrictionText": "本區禁止遙控無人機飛航活動。",
        "validFrom": "2026-07-24",
        "validTo": None,
        "validToOpenEnded": True,
    }
    base.update(overrides)
    return base


def test_circle_item_becomes_65_vertex_ring_with_radius_metadata(districts):
    feature, ledger = merge.make_feature(_item(), districts, "115年度第2次修正")
    props = feature["properties"]
    assert props["geometrySource"] == "circle"
    assert props["radiusM"] == 250.0
    assert props["vertexCount"] == 65
    assert props["restriction"] == "prohibited"
    assert props["sourceVersion"] == "115年度第2次修正"
    assert props["changeAction"] == "新增"
    assert props["district"] == "西屯區"
    assert props["degenerate"] is False
    ring = feature["geometry"]["coordinates"][0]
    centre = (120.607083, 24.201639)
    worst = max(abs(vincenty_distance_m(centre[0], centre[1], x, y) - 250.0) for x, y in ring[:-1])
    assert worst < 0.05
    assert ledger["coordSource"] == "delta"


def test_open_polygon_from_report_table_is_closed_and_not_degenerate(districts):
    # 提報表的多邊形依格式不重複首點;merge 要自己補閉合,且不得因此標成 degenerate
    coords = [
        ["1202953.09", "241545.44"], ["1202941.31", "241523.53"], ["1202928.56", "241518.46"],
        ["1202923.13", "241508.00"], ["1202955.11", "241456.86"], ["1203013.13", "241538.51"],
    ]
    feature, ledger = merge.make_feature(
        _item(zoneId="中249", geometryType="多邊形", coords=coords, radiusM=None, action="修正"),
        districts, "115年度第2次修正",
    )
    ring = feature["geometry"]["coordinates"][0]
    assert ring[0] == ring[-1]
    assert feature["properties"]["vertexCount"] == 7
    assert feature["properties"]["degenerate"] is False
    assert ledger["forcedClosedRings"] == 0
    assert feature["properties"]["district"] == "梧棲區"


def test_event_restricted_text_is_classified_not_prohibited(districts):
    feature, _ = merge.make_feature(
        _item(restrictionText="經主管機關公告之演習期間或重大事件後，禁止從事遙控無人機活動。", condition="限制"),
        districts, "115年度第2次修正",
    )
    assert feature["properties"]["restriction"] == "event-restricted"


def test_renumber_keeps_grouped_feature_contiguous_and_appends_new():
    features = [
        {"properties": {"seqs": [1]}},
        {"properties": {"seqs": [6, 7, 8, 9]}},   # 聯合幾何(高速公路兩側 1-4)
        {"properties": {"seqs": [10]}},
        {"properties": {"seqs": []}},              # 本期新增,尚未編號
    ]
    grouped = merge.renumber(features)
    assert [f["properties"]["seqs"] for f in features] == [[1], [2, 3, 4, 5], [6], [7]]
    assert grouped == [[2, 3, 4, 5]]
