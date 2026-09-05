# -*- coding: utf-8 -*-
"""pdf_kind:附件檔名每期都變,角色只能靠內容判別。用 repo 內兩期真實快照當測資。"""
from __future__ import annotations

from pathlib import Path

import pytest

import pdf_kind


def _kinds(snapshot: Path):
    return {p.name: pdf_kind.probe(p)["kind"] for p in sorted(snapshot.glob("*.pdf"))}


@pytest.mark.slow
def test_115_1_has_main_overflow_and_scanned_notice(snapshot_115_1: Path):
    kinds = _kinds(snapshot_115_1)
    assert sorted(kinds.values()) == ["main", "notice", "overflow"]
    notice = next(p for p in snapshot_115_1.glob("*.pdf") if pdf_kind.probe(p)["kind"] == "notice")
    assert pdf_kind.probe(notice)["scanned"] is True


@pytest.mark.slow
def test_115_2_is_a_delta_announcement(snapshot_115_2: Path):
    kinds = _kinds(snapshot_115_2)
    assert sorted(kinds.values()) == ["delta", "notice"]


@pytest.mark.slow
def test_find_by_kind_main_in_115_1(snapshot_115_1: Path):
    main_pdf = pdf_kind.find_by_kind(snapshot_115_1, "main")
    assert pdf_kind.probe(main_pdf)["pageCount"] == 222


@pytest.mark.slow
def test_find_by_kind_reports_inventory_when_missing(snapshot_115_2: Path):
    with pytest.raises(RuntimeError) as excinfo:
        pdf_kind.find_by_kind(snapshot_115_2, "main")
    message = str(excinfo.value)
    assert "kind=main" in message
    assert "delta" in message, "錯誤訊息要列出實際盤點,讓人一眼看出這期是增修公告"


def test_latest_snapshot_ignores_moi_and_caa(tmp_path: Path):
    for name in ("2026-06-24_115-1", "2026-07-24_115-2", "moi", "caa"):
        (tmp_path / name).mkdir()
    assert pdf_kind.latest_snapshot(tmp_path) == "2026-07-24_115-2"


def test_latest_snapshot_empty_raises(tmp_path: Path):
    (tmp_path / "moi").mkdir()
    with pytest.raises(RuntimeError):
        pdf_kind.latest_snapshot(tmp_path)
