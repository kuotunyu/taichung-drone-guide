# -*- coding: utf-8 -*-
"""parse_main 的表格擷取修復層。

背景:PyMuPDF 的 find_tables() 在這份 222 頁公告上有兩種列邊界瑕疵——
座標行整行消失,或被逐字交錯併進下一列的場域名。接手時交付檔裡因此有一筆
名稱是亂碼(中210 烏日隔離站 → '1中20241000 烏2.4日9,隔 24離12站37.35;'),
另有三個場域各少一個頂點。這裡鎖住修復行為,並用 repo 內的真實快照當回歸測試。
"""
from __future__ import annotations

from pathlib import Path

import pytest

import parse_main


# ---- 名稱汙染判準 ----

def test_contamination_rule_flags_coordinate_debris():
    merged = "1中20241000 烏2.4日9,隔 24離12站37.35;"
    assert parse_main.NAME_CONTAMINATED_RE.search(merged)


@pytest.mark.parametrize(
    "name",
    [
        "中210 烏日隔離站",
        "中334 精密園區 40000T 配水池",  # 合法名稱也可能有 5 位連續數字
        "公路局臺61-臺中",
        "高速公路兩側範圍(中區)1-4",
        "中412澄清綜合醫院中港分院",  # 編號後沒有空白,仍屬正常
    ],
)
def test_contamination_rule_accepts_real_names(name: str):
    assert not parse_main.NAME_CONTAMINATED_RE.search(name)


# ---- 交錯還原 ----

def test_is_interleaving_accepts_the_real_case():
    coord = "1204002.49, 241237.35;"
    name = "中210 烏日隔離站"
    merged = "1中20241000 烏2.4日9,隔 24離12站37.35;"
    assert parse_main.is_interleaving(merged, coord, name)


def test_is_interleaving_rejects_wrong_pairs():
    merged = "1中20241000 烏2.4日9,隔 24離12站37.35;"
    assert not parse_main.is_interleaving(merged, "1204002.49, 241237.35;", "中210 烏日隔離")
    assert not parse_main.is_interleaving("abc", "a", "c")


def test_unmerge_finds_the_unique_split():
    merged = "1中20241000 烏2.4日9,隔 24離12站37.35;"
    page_lines = [
        "1204002.67, 241237.15;",
        "1204002.49, 241237.35;",
        "本區禁止遙控無人機飛航活動。",
        "中210 烏日隔離站",
        "順序連接下列各點所含之區域：",
    ]
    stats: dict = {}
    assert parse_main.unmerge_interleaved(merged, page_lines, stats) == (
        "1204002.49, 241237.35;",
        "中210 烏日隔離站",
    )
    assert stats["unmergedLines"] == 1


def test_unmerge_returns_none_when_it_cannot_prove_the_split():
    """證不出來就不動——寧可讓 finish() 的驗證擋下來,也不猜。"""
    stats: dict = {}
    assert parse_main.unmerge_interleaved("中210 烏日隔離站", ["中210 烏日隔離站"], stats) is None
    assert stats == {}


# ---- 名稱驗證會擋下未修復的亂碼 ----

def test_finish_rejects_contaminated_name():
    builder = parse_main.ZoneBuilder(seq=175, page=51)
    builder.name_lines = ["1中20241000 烏2.4日9,隔 24離12站37.35;"]
    builder.coords = [["1203618.69", "240638.57"]]
    builder.coord_source = "inline"
    builder.mgmt_lines = ["本區禁止遙控無人機飛航活動。"]
    with pytest.raises(parse_main.StructuralError, match="含座標特徵"):
        builder.finish()


# ---- 真實快照回歸 ----

@pytest.mark.slow
def test_115_1_recovers_every_lost_coordinate(snapshot_115_1: Path):
    result = parse_main.parse(snapshot_115_1.name)
    stats = result["stats"]
    # 第 51 頁交錯 1 行、第 51/106/136 頁各漏 1 個座標行
    assert stats["unmergedLines"] == 1
    assert stats["recoveredCoordLines"] == 3
    assert sum(len(z["coordsRaw"]) for z in result["zones"]) == 9018


@pytest.mark.slow
def test_115_1_zone_210_has_its_real_name(snapshot_115_1: Path):
    zones = {z["seq"]: z for z in parse_main.parse(snapshot_115_1.name)["zones"]}
    assert zones[175]["zoneId"] == "中210"
    assert zones[175]["name"] == "烏日隔離站"
    # 被併走的座標歸還給前一個場域
    assert zones[174]["zoneId"] == "中209"
    assert zones[174]["coordsRaw"][-1] == ["1204002.49", "241237.35"]
    assert len(zones[174]["coordsRaw"]) == 25


@pytest.mark.slow
def test_no_delivered_name_contains_coordinate_debris(app_data_dir: Path):
    import json

    data = json.loads((app_data_dir / "no-fly-zones.geojson").read_text("utf-8"))
    offenders = [
        feature["properties"]["id"]
        for feature in data["features"]
        if parse_main.NAME_CONTAMINATED_RE.search(feature["properties"]["name"])
    ]
    assert offenders == []
