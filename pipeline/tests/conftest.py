# -*- coding: utf-8 -*-
"""共用 fixture:定位 repo 內既有的官方快照與交付檔。全部唯讀。"""
from __future__ import annotations

from pathlib import Path

import pytest

_PIPELINE_ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="session")
def pipeline_root() -> Path:
    return _PIPELINE_ROOT


@pytest.fixture(scope="session")
def raw_root(pipeline_root: Path) -> Path:
    return pipeline_root / "data" / "raw"


@pytest.fixture(scope="session")
def processed_root(pipeline_root: Path) -> Path:
    return pipeline_root / "data" / "processed"


@pytest.fixture(scope="session")
def app_data_dir(pipeline_root: Path) -> Path:
    return pipeline_root.parent / "app" / "public" / "data"


@pytest.fixture(scope="session")
def snapshot_115_1(raw_root: Path) -> Path:
    path = raw_root / "2026-06-24_115-1"
    assert path.is_dir(), f"缺少快照 {path}(repo 應含 115-1 原始 PDF)"
    return path


@pytest.fixture(scope="session")
def snapshot_115_2(raw_root: Path) -> Path:
    path = raw_root / "2026-07-24_115-2"
    assert path.is_dir(), f"缺少快照 {path}(repo 應含 115-2 增修公告)"
    return path
