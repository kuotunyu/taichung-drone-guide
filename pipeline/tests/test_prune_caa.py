# -*- coding: utf-8 -*-
"""prune_caa_snapshots:CAA 原始快照只留最近 N 份的 gzip,舊的留 source.json 當紀錄。
每份 3 MB 進 repo、每月一份,一年 36 MB(docs/ROADMAP.md R2-P3-3)。"""
from __future__ import annotations

from pathlib import Path

import prune_caa_snapshots


def _make(root: Path, names) -> None:
    for name in names:
        (root / name).mkdir(parents=True)
        (root / name / "source.json").write_text("{}", "utf-8")
        (root / name / "uav-fs-ryg.geojson.gz").write_bytes(b"x")


def test_keeps_newest_n_and_removes_only_the_gz(tmp_path: Path):
    _make(tmp_path, ["2026-06-01", "2026-07-01", "2026-08-01", "2026-09-04"])
    removed = prune_caa_snapshots.prune(tmp_path, keep=3)
    assert removed == ["2026-06-01"]
    # 舊快照只刪原始檔,source.json(含 sha256 與抓取時間)留著當紀錄
    assert (tmp_path / "2026-06-01" / "source.json").exists()
    assert not (tmp_path / "2026-06-01" / "uav-fs-ryg.geojson.gz").exists()
    for name in ["2026-07-01", "2026-08-01", "2026-09-04"]:
        assert (tmp_path / name / "uav-fs-ryg.geojson.gz").exists()


def test_nothing_to_prune(tmp_path: Path):
    _make(tmp_path, ["2026-09-04"])
    assert prune_caa_snapshots.prune(tmp_path, keep=3) == []


def test_dry_run_reports_without_deleting(tmp_path: Path):
    _make(tmp_path, ["2026-06-01", "2026-07-01", "2026-08-01", "2026-09-04"])
    assert prune_caa_snapshots.prune(tmp_path, keep=3, dry_run=True) == ["2026-06-01"]
    assert (tmp_path / "2026-06-01" / "uav-fs-ryg.geojson.gz").exists()


def test_already_pruned_snapshot_not_reported_again(tmp_path: Path):
    """舊快照的 gzip 已經刪過了,再跑一次不該又把它算成「已移除」。"""
    _make(tmp_path, ["2026-06-01", "2026-07-01", "2026-08-01", "2026-09-04"])
    (tmp_path / "2026-06-01" / "uav-fs-ryg.geojson.gz").unlink()
    assert prune_caa_snapshots.prune(tmp_path, keep=3) == []


def test_missing_root_is_not_an_error(tmp_path: Path):
    """還沒抓過 CAA 資料的新機器:目錄不存在,不該炸。"""
    assert prune_caa_snapshots.prune(tmp_path / "nope", keep=3) == []
