# -*- coding: utf-8 -*-
"""geo_utils:官方半徑有法律意義,幾何誤差要被釘死在公尺以下。"""
from __future__ import annotations

import pytest

import geo_utils as g


class TestDms:
    def test_compact_dms_to_decimal(self):
        # 115-2 公告的中509 圓心:120°36'25.5", 24°12'05.9"
        assert g.dms_to_decimal("1203625.5", True) == pytest.approx(120.6070833, abs=1e-7)
        assert g.dms_to_decimal("241205.9", False) == pytest.approx(24.2016389, abs=1e-7)

    def test_seconds_equal_60_carry(self):
        # 115-1 全集實測有 6 個 token 的秒數恰為 60(官方進位殘留)
        before = g.DMS_CARRY_STATS["count"]
        assert g.dms_to_decimal("240860", False) == pytest.approx(24 + 9 / 60, abs=1e-7)
        assert g.DMS_CARRY_STATS["count"] == before + 1

    def test_seconds_over_60_rejected(self):
        with pytest.raises(g.GeoError):
            g.dms_to_decimal("240861", False)

    def test_wrong_hemisphere_rejected(self):
        with pytest.raises(g.GeoError):
            g.dms_to_decimal("1203625.5", False)  # 經度 token 當緯度用

    def test_pair_auto_detects_decimal_vs_dms(self):
        assert g.pair_to_lonlat(["120.710576", "24.006347"]) == (120.710576, 24.006347)
        lon, lat = g.pair_to_lonlat(["1203625.5", "241205.9"])
        assert lon == pytest.approx(120.6070833, abs=1e-7)
        assert lat == pytest.approx(24.2016389, abs=1e-7)


class TestVincenty:
    CENTRE = (120.607083, 24.201639)  # 中509 圓心

    def test_direct_then_inverse_round_trip(self):
        for bearing in (0, 45, 90, 180, 270, 359):
            lon, lat = g.vincenty_direct(self.CENTRE[1], self.CENTRE[0], bearing, 5000.0)
            back = g.vincenty_distance_m(self.CENTRE[0], self.CENTRE[1], lon, lat)
            assert back == pytest.approx(5000.0, abs=0.01)

    def test_zero_distance(self):
        assert g.vincenty_distance_m(120.6, 24.2, 120.6, 24.2) == 0.0

    def test_known_distance_qingquangang_to_opera_house(self):
        # 清泉崗機場 → 臺中國家歌劇院,約 11.4 公里(容差 1%,只驗量級與方向沒錯)
        d = g.vincenty_distance_m(120.6217, 24.2647, 120.6407, 24.1629)
        assert 11_000 < d < 11_800


class TestCircleRing:
    CENTRE = (120.607083, 24.201639)

    @pytest.mark.parametrize("radius", [250.0, 5000.0])
    def test_radius_error_under_one_centimetre(self, radius):
        ring = g.circle_ring(self.CENTRE[0], self.CENTRE[1], radius)
        assert len(ring) == g.CIRCLE_SEGMENTS + 1
        assert ring[0] == ring[-1], "環必須閉合"
        worst = max(
            abs(g.vincenty_distance_m(self.CENTRE[0], self.CENTRE[1], x, y) - radius)
            for x, y in ring[:-1]
        )
        assert worst < 0.01

    def test_starts_due_south_and_goes_counterclockwise(self):
        # 與 115-1 官方主表既有圓環的排列一致,方便目視對照
        ring = g.circle_ring(self.CENTRE[0], self.CENTRE[1], 5000.0)
        first_lon, first_lat = ring[0]
        assert first_lon == pytest.approx(self.CENTRE[0], abs=1e-6)
        assert first_lat < self.CENTRE[1]
        second_lon = ring[1][0]
        assert second_lon > first_lon, "逆時針:南 → 東南 → 東"

    def test_non_positive_radius_rejected(self):
        with pytest.raises(g.GeoError):
            g.circle_ring(120.6, 24.2, 0)


class TestParsers:
    def test_parse_radius_handles_line_break_inside_unit(self):
        # PDF 表格把「公尺」拆成兩行:「5000公\n尺」
        assert g.parse_radius_m("5000公\n尺") == 5000.0
        assert g.parse_radius_m("250公尺") == 250.0
        assert g.parse_radius_m("") is None
        assert g.parse_radius_m(None) is None

    def test_altitude_limit_ft(self):
        assert g.altitude_limit_ft("距地表 300 呎以上禁止") == 300
        assert g.altitude_limit_ft("<有條件開放> 200 英呎以下") == 200
        assert g.altitude_limit_ft("本區禁止遙控無人機飛航活動。") is None


class TestClassifyRestriction:
    def test_standard_prohibited(self):
        assert g.classify_restriction("本區禁止遙控無人機飛航活動。") == "prohibited"

    def test_prohibited_with_consultation_clause(self):
        text = "本區禁止遙控無人機飛航活動，因執行業務得經臺中市政府會商台電公司同意後為之。"
        assert g.classify_restriction(text) == "prohibited"

    def test_event_restricted_is_not_prohibited(self):
        # 1150724 公告新增的型態;併入 prohibited 會重蹈 115-1 把 5 公里圈標成絕對禁飛的錯
        text = "經主管機關公告之演習期間或重大事件後，禁止從事遙控無人機活動。"
        assert g.classify_restriction(text) == "event-restricted"

    def test_conditional_and_altitude(self):
        assert g.classify_restriction("<有條件開放> 200 英呎以下得飛") == "conditional"
        assert g.classify_restriction("距地表 300 呎以上禁止飛航") == "altitude"

    def test_empty_and_unknown(self):
        assert g.classify_restriction("") == "other"
        assert g.classify_restriction("其他文字") == "other"


def test_coverage_note_embeds_count():
    assert "517 處" in g.build_coverage_note(517)
    assert "caa-airspace.geojson" in g.build_coverage_note(517)
