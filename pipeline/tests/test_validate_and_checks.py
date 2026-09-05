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


# ---- check_freshness --all 的兩個鮮少變動來源 ----
# 這兩項半年到數年才動一次,所以不進預設;但「很少動」不等於「不會動」,
# 而且它們一動,影響的是行政區歸屬與法規門檻這種全站性的東西。
# 以下全部離線:polite_get 換成假回應,只測判斷邏輯與訊息。


class _FakeResponse:
    def __init__(self, payload=None, html: str = ""):
        self._payload = payload
        self.content = html.encode("utf-8")

    def json(self):
        return self._payload


def _setup_reference(tmp_path: Path, monkeypatch, reference: dict) -> Path:
    path = tmp_path / "reference-sources.json"
    path.write_text(json.dumps(reference, ensure_ascii=False), "utf-8")
    monkeypatch.setattr(check_freshness, "REFERENCE_SOURCES_PATH", path)
    moi_root = tmp_path / "moi"
    moi_root.mkdir(exist_ok=True)
    monkeypatch.setattr(check_freshness, "RAW_MOI_ROOT", moi_root)
    return moi_root


def _moi_reference(expected: str) -> dict:
    return {
        "moiDistricts": {
            "apiUrl": "https://example.invalid/api",
            "expected": expected,
            "lastVerifiedAt": "2026-09-05",
        }
    }


def _moi_payload(*versions: str) -> dict:
    return {
        "result": {
            "distribution": [
                {"resourceDownloadUrl": f"https://example.invalid/界線{v}.zip"} for v in versions
            ]
        }
    }


def test_moi_up_to_date_passes(tmp_path: Path, monkeypatch):
    moi_root = _setup_reference(tmp_path, monkeypatch, _moi_reference("1140318"))
    (moi_root / "moi-districts-1140318.zip").write_bytes(b"")
    monkeypatch.setattr(
        check_freshness.fetch, "polite_get", lambda url: _FakeResponse(_moi_payload("1140318"))
    )
    code, lines = check_freshness.check_moi_districts()
    assert code == 0
    assert any("1140318" in line for line in lines)


def test_moi_newer_official_version_is_reported(tmp_path: Path, monkeypatch):
    moi_root = _setup_reference(tmp_path, monkeypatch, _moi_reference("1130101"))
    (moi_root / "moi-districts-1130101.zip").write_bytes(b"")
    monkeypatch.setattr(
        check_freshness.fetch, "polite_get", lambda url: _FakeResponse(_moi_payload("1140318"))
    )
    code, lines = check_freshness.check_moi_districts()
    assert code == 1
    # 界線一換,場域的行政區歸屬要重新產出——訊息必須講到這件事,不能只說「有新版」
    assert any("fetch_districts.py" in line for line in lines)
    assert any("district" in line for line in lines)


def test_moi_local_filename_and_reference_drift_is_unknown_not_pass(tmp_path: Path, monkeypatch):
    """只改了 JSON 或只換了檔案,都不該被當成「最新」。"""
    moi_root = _setup_reference(tmp_path, monkeypatch, _moi_reference("1130101"))
    (moi_root / "moi-districts-1140318.zip").write_bytes(b"")
    code, lines = check_freshness.check_moi_districts()
    assert code == 2
    assert any("不一致" in line for line in lines)


def test_moi_unparseable_api_is_unknown_not_pass(tmp_path: Path, monkeypatch):
    moi_root = _setup_reference(tmp_path, monkeypatch, _moi_reference("1140318"))
    (moi_root / "moi-districts-1140318.zip").write_bytes(b"")
    monkeypatch.setattr(
        check_freshness.fetch,
        "polite_get",
        lambda url: _FakeResponse({"result": {"distribution": [{"resourceDownloadUrl": "x.csv"}]}}),
    )
    code, lines = check_freshness.check_moi_districts()
    assert code == 2
    assert any("人工確認" in line for line in lines)


def _law_reference(expected: str) -> dict:
    return {
        "droneRegulation": {
            "name": "遙控無人機管理規則",
            "pcode": "K0090083",
            "url": "https://example.invalid/law",
            "expected": expected,
            "lastVerifiedAt": "2026-09-05",
        }
    }


_LAW_HTML = "<html><body>遙控無人機管理規則<td>修正日期</td><td>民國 113 年 11 月 14 日</td></body></html>"


def test_regulation_unchanged_passes(tmp_path: Path, monkeypatch):
    _setup_reference(tmp_path, monkeypatch, _law_reference("民國 113 年 11 月 14 日"))
    monkeypatch.setattr(
        check_freshness.fetch, "polite_get", lambda url: _FakeResponse(html=_LAW_HTML)
    )
    code, lines = check_freshness.check_drone_regulation()
    assert code == 0
    assert any("[v]" in line for line in lines)


def test_regulation_change_names_what_to_re_check(tmp_path: Path, monkeypatch):
    _setup_reference(tmp_path, monkeypatch, _law_reference("民國 112 年 1 月 1 日"))
    monkeypatch.setattr(
        check_freshness.fetch, "polite_get", lambda url: _FakeResponse(html=_LAW_HTML)
    )
    code, lines = check_freshness.check_drone_regulation()
    assert code == 1
    # 光說「法規改了」沒用,要指出站上哪些門檻可能要跟著改
    joined = "\n".join(lines)
    assert "250g" in joined and "2kg" in joined and "content.ts" in joined


def test_regulation_wrong_page_is_unknown_not_pass(tmp_path: Path, monkeypatch):
    _setup_reference(tmp_path, monkeypatch, _law_reference("民國 113 年 11 月 14 日"))
    monkeypatch.setattr(
        check_freshness.fetch,
        "polite_get",
        lambda url: _FakeResponse(html="<html>航空站空側設施及作業認證辦法</html>"),
    )
    code, lines = check_freshness.check_drone_regulation()
    assert code == 2
    assert any("K0090083" in line for line in lines)


def test_regulation_missing_revision_date_is_unknown_not_pass(tmp_path: Path, monkeypatch):
    _setup_reference(tmp_path, monkeypatch, _law_reference("民國 113 年 11 月 14 日"))
    monkeypatch.setattr(
        check_freshness.fetch,
        "polite_get",
        lambda url: _FakeResponse(html="<html>遙控無人機管理規則(頁面改版,沒有那個欄位)</html>"),
    )
    code, lines = check_freshness.check_drone_regulation()
    assert code == 2
    assert any("修正日期" in line for line in lines)


def test_reference_sources_matches_the_real_local_snapshot():
    """repo 內真實檔案的對帳:JSON 記的界線版本必須等於 data/raw/moi/ 的檔名版本。"""
    reference = json.loads(check_freshness.REFERENCE_SOURCES_PATH.read_text("utf-8"))
    zips = sorted(check_freshness.RAW_MOI_ROOT.glob("moi-districts-*.zip"))
    assert len(zips) == 1, f"預期恰好 1 個界線快照,實得 {[p.name for p in zips]}"
    assert zips[0].stem.rsplit("-", 1)[-1] == reference["moiDistricts"]["expected"]
