# -*- coding: utf-8 -*-
"""validate / crosscheck / check_freshness 的純函式與檔案層行為。"""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import check_freshness
import crosscheck
import validate


def test_version_key_orders_numerically_not_lexically():
    assert validate.version_key("115-2") == (115, 2)
    assert validate.version_key("115-10") > validate.version_key("115-2")
    assert validate.version_key("garbage") == (0, 0)


def test_manual_section_is_preserved(tmp_path: Path):
    path = tmp_path / "VERIFICATION.md"
    path.write_text("# auto\n\n自動內容\n\n" + validate.MANUAL_MARKER + "\n\n## 人工補充\n\n證據\n", "utf-8")
    kept = validate.load_manual_section(path)
    assert kept.startswith(validate.MANUAL_MARKER)
    assert "證據" in kept
    assert "自動內容" not in kept


def test_manual_section_absent_returns_empty(tmp_path: Path):
    assert validate.load_manual_section(tmp_path / "missing.md") == ""
    (tmp_path / "plain.md").write_text("# auto only\n", "utf-8")
    assert validate.load_manual_section(tmp_path / "plain.md") == ""


def test_zone_id_regex_handles_suffix_ids():
    assert crosscheck.ZONE_ID_RE.match("中249-1 台灣中油").group(1) == "中249-1"
    assert crosscheck.ZONE_ID_RE.match("中127 國軍營區(1)").group(1) == "中127"
    assert crosscheck.ZONE_ID_RE.match("高鐵-臺中") is None


def test_known_mismatch_is_documented_with_evidence():
    note = crosscheck.ACKNOWLEDGED_MISMATCHES["中73"]
    assert "PDF" in note and "原始座標" in note, "加入清單的每一筆都必須寫明回頭核對過原始 PDF"


def _write_caa_manifest(directory: Path, fetched_at: datetime) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "caa-manifest.json").write_text(
        json.dumps({"fetchedAt": fetched_at.isoformat(), "featureCount": 4}), "utf-8"
    )


def test_check_caa_fresh_snapshot_passes(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(check_freshness, "APP_DATA_DIR", tmp_path)
    now = datetime(2026, 9, 5, tzinfo=timezone.utc)
    _write_caa_manifest(tmp_path, now - timedelta(days=3))
    code, lines = check_freshness.check_caa(now, 30)
    assert code == 0
    assert any("[v]" in line for line in lines)


def test_check_caa_stale_snapshot_requests_refetch(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(check_freshness, "APP_DATA_DIR", tmp_path)
    now = datetime(2026, 9, 5, tzinfo=timezone.utc)
    _write_caa_manifest(tmp_path, now - timedelta(days=45))
    code, lines = check_freshness.check_caa(now, 30)
    assert code == 1
    assert any("fetch_caa.py" in line for line in lines)


def test_check_caa_missing_manifest_is_reported_not_silent(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(check_freshness, "APP_DATA_DIR", tmp_path)
    code, lines = check_freshness.check_caa(datetime.now(timezone.utc), 30)
    assert code == 1
    assert any("caa-manifest.json" in line for line in lines)
