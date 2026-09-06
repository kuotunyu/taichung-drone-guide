# -*- coding: utf-8 -*-
"""rehearse_reissue:用假的新快照名稱跑完整條「完整重新公告」鏈,
證明沒有只認 115-1 的隱藏假設(docs/ROADMAP.md R2-P1-5)。"""
from __future__ import annotations

from pathlib import Path

import pytest

import rehearse_reissue


def test_fake_snapshot_name_sorts_after_real_ones():
    """pdf_kind.latest_snapshot() 取字典序最大者;演練期間假快照必須被視為「最新」,
    否則演練根本沒有走到「新一期」那條路徑。"""
    assert rehearse_reissue.fake_snapshot_for("2026-06-24_115-1") > "2026-07-24_115-2"


def test_fake_snapshot_keeps_source_version_tag():
    """版次標籤必須沿用來源。validate.py 以 snapshot.split("_", 1)[-1] 當版次做閘門,
    亂編一個未來版次等於宣稱「這是 115-2 之後的公告」卻餵它 115-1 的資料,
    中509/中249 那兩個已被官方修正的巨圈就會被反向斷言抓到——那是標籤與資料矛盾。"""
    assert rehearse_reissue.fake_snapshot_for("2026-06-24_115-1").endswith("_115-1")
    assert rehearse_reissue.fake_snapshot_for("2026-07-24_115-2").endswith("_115-2")


def test_cleanup_removes_all_three_dirs(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(rehearse_reissue, "RAW_ROOT", tmp_path / "raw")
    monkeypatch.setattr(rehearse_reissue, "INTERMEDIATE_ROOT", tmp_path / "intermediate")
    monkeypatch.setattr(rehearse_reissue, "PROCESSED_ROOT", tmp_path / "processed")
    fake = rehearse_reissue.fake_snapshot_for("2026-06-24_115-1")
    for root in ("raw", "intermediate", "processed"):
        (tmp_path / root / fake).mkdir(parents=True)
    rehearse_reissue.cleanup(fake)
    for root in ("raw", "intermediate", "processed"):
        assert not (tmp_path / root / fake).exists()


@pytest.mark.slow
def test_rehearsal_passes_on_115_1(pipeline_root: Path):
    """整條鏈真的跑一遍(數十秒到一兩分鐘)。跑完不能留下任何假快照目錄。"""
    assert rehearse_reissue.run(source_snapshot="2026-06-24_115-1") == 0
    fake = rehearse_reissue.fake_snapshot_for("2026-06-24_115-1")
    for root in ("raw", "intermediate", "processed"):
        assert not (pipeline_root / "data" / root / fake).exists()
