# -*- coding: utf-8 -*-
"""交付一致性:前端 zod 只擋「形狀」,這裡擋「數字對不對得起來」。任一失敗代表
simplify.py / assemble_caa.py 的輸出與 manifest 脫鉤,不可出貨。"""
from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

import pytest


@pytest.fixture(scope="module")
def zones(app_data_dir: Path):
    raw = (app_data_dir / "no-fly-zones.geojson").read_bytes()
    return raw, json.loads(raw.decode("utf-8"))


@pytest.fixture(scope="module")
def zones_manifest(app_data_dir: Path):
    return json.loads((app_data_dir / "zones-manifest.json").read_text("utf-8"))


def test_manifest_hash_and_size_match_file(zones, zones_manifest):
    raw, _ = zones
    entry = zones_manifest["files"]["no-fly-zones.geojson"]
    assert entry["bytes"] == len(raw)
    assert entry["sha256"] == hashlib.sha256(raw).hexdigest()


def test_counts_agree_between_geojson_manifest_and_features(zones, zones_manifest):
    _, collection = zones
    features = collection["features"]
    assert collection["metadata"]["zoneCount"] == zones_manifest["zoneCount"]
    assert collection["metadata"]["featureCount"] == zones_manifest["featureCount"] == len(features)
    covered = sorted(s for f in features for s in f["properties"]["seqs"])
    assert covered == list(range(1, zones_manifest["zoneCount"] + 1))
    counts = {}
    for feature in features:
        key = feature["properties"]["restriction"]
        counts[key] = counts.get(key, 0) + 1
    assert counts == zones_manifest["restrictionCounts"]
    assert sum(counts.values()) == zones_manifest["featureCount"]


def test_delivery_strips_null_optional_properties(zones):
    # simplify.py 交付時省略 null 選用屬性(500+ 圖徵上重複的 null 只會灌大檔案)
    _, collection = zones
    for feature in collection["features"]:
        for key in ("altitudeLimitFt", "radiusM", "changeAction"):
            assert feature["properties"].get(key) is not None or key not in feature["properties"]


def test_event_restricted_zones_carry_radius_and_never_prohibited(zones):
    _, collection = zones
    event = [f for f in collection["features"] if f["properties"]["restriction"] == "event-restricted"]
    assert event, "1150724 之後至少有中249-1 / 中509-1"
    for feature in event:
        assert feature["properties"]["geometrySource"] == "circle"
        assert feature["properties"]["radiusM"] == 5000.0
        assert "演習期間" in feature["properties"]["restrictionText"]


def test_changes_csv_matches_manifest_change_summary(processed_root: Path, zones_manifest):
    if "changeSummary" not in zones_manifest:
        pytest.skip("本期為完整重新公告,沒有 changes.csv")
    latest = sorted(d.name for d in processed_root.iterdir() if d.is_dir())[-1]
    with (processed_root / latest / "changes.csv").open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    summary = zones_manifest["changeSummary"]
    assert sum(1 for r in rows if r["action"] == "新增") == summary["added"]
    assert sum(1 for r in rows if r["action"] == "修正") == summary["modified"]
    assert sum(1 for r in rows if r["action"] == "刪除") == summary["removed"]


def test_caa_delivery_is_consistent_and_excludes_green(app_data_dir: Path):
    raw = (app_data_dir / "caa-airspace.geojson").read_bytes()
    collection = json.loads(raw.decode("utf-8"))
    manifest = json.loads((app_data_dir / "caa-manifest.json").read_text("utf-8"))
    assert manifest["files"]["caa-airspace.geojson"]["sha256"] == hashlib.sha256(raw).hexdigest()
    assert len(collection["features"]) == manifest["featureCount"] == collection["metadata"]["featureCount"]
    colors = {f["properties"]["color"] for f in collection["features"]}
    assert "綠區" not in colors, "本工具只標示限制,不表示任何地點可以飛行"
    assert sum(manifest["colorCounts"].values()) == manifest["featureCount"]
    for feature in collection["features"]:
        assert feature["properties"]["category"] != "縣市政府限制使用範圍"
        assert feature["properties"]["name"]
        assert "罰款" in feature["properties"]["penalty"]
