# -*- coding: utf-8 -*-
"""B1-delta:解析「遙控無人機區域提報表」增修公告。

臺中市府的公告有兩種型態:
  (a) 完整重新公告——整份禁限區清單重發,走 parse_main.py + parse_overflow.py。
  (b) 增修公告——只列出本期新增/刪除/修正的少數幾處,走本腳本 + merge.py。

1150724 公告是型態 (b),而原本的 pipeline 完全是 full-reissue 導向,沒有這條路徑。

輸入:data/raw/<快照>/ 內 kind=delta 的 PDF(由 pdf_kind 以內容判別,不看檔名)
輸出:data/intermediate/<快照>/delta.json

用法:python parse_delta.py [--snapshot 2026-07-24_115-2]
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import fitz

import pdf_kind

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_ROOT = PIPELINE_ROOT / "data" / "raw"
INTERMEDIATE_ROOT = PIPELINE_ROOT / "data" / "intermediate"

# 欄位順序即為結構不變量,不符即停,不用越來越寬鬆的規則硬解
EXPECTED_HEADERS = [
    "新增、刪除或修正",
    "項次",
    "名稱",
    "座標類型",
    "座標(,)WGS-84(度分秒)",
    "半徑",
    "所在地（應公告之地方政府）",
    "管理(及會商)機關",
    "管理(及會商)機關聯絡方式",
    "條件",
    "說明",
    "有效日期起",
    "有效日期迄",
]
COL = {name: index for index, name in enumerate(EXPECTED_HEADERS)}

COORD_RE = re.compile(r"(1[12]\d{5}(?:\.\d+)?)\s*,\s*(2[34]\d{4}(?:\.\d+)?)")
ZONE_ID_RE = re.compile(r"^(中\d+(?:-\d+)?)\s*(.*)$", re.DOTALL)
ROC_DATE_RE = re.compile(r"^(\d{2,3})/(\d{1,2})/(\d{1,2})$")

VALID_ACTIONS = {"新增", "刪除", "修正"}
VALID_GEOMETRY_TYPES = {"多邊形", "圓形"}
ROC_SENTINEL_YEAR = 999  # 官方用 999/12/31 表示「無終止日」


class StructuralError(RuntimeError):
    pass


def normalize(text) -> str:
    return re.sub(r"\s+", "", text or "")


def roc_date_to_iso(text: str) -> tuple[str | None, bool]:
    """115/7/24 轉為 (2026-07-24, False);999/12/31 轉為 (None, True) 表示無終止日。"""
    match = ROC_DATE_RE.match(normalize(text))
    if not match:
        raise StructuralError(f"民國日期格式不符:{text!r}")
    roc_year, month, day = (int(g) for g in match.groups())
    if roc_year == ROC_SENTINEL_YEAR:
        return None, True
    return f"{roc_year + 1911:04d}-{month:02d}-{day:02d}", False


def assert_header(row: list, page_number: int) -> None:
    actual = [normalize(cell) for cell in row]
    expected = [normalize(h) for h in EXPECTED_HEADERS]
    if actual != expected:
        raise StructuralError(
            f"第 {page_number} 頁提報表欄頭不符預期。\n  實際:{actual}\n  預期:{expected}"
        )


def parse_row(row: list, page_number: int, page, cell_rects) -> dict:
    action = normalize(row[COL["新增、刪除或修正"]])
    if action not in VALID_ACTIONS:
        raise StructuralError(f"第 {page_number} 頁出現未知動作 {action!r}(預期 {VALID_ACTIONS})")

    row_seq_text = normalize(row[COL["項次"]])
    if not row_seq_text.isdigit():
        raise StructuralError(f"第 {page_number} 頁項次欄非數字:{row_seq_text!r}")

    raw_name = re.sub(r"\s*\n\s*", "", (row[COL["名稱"]] or "").strip())
    id_match = ZONE_ID_RE.match(raw_name)
    if not id_match:
        raise StructuralError(f"名稱欄抓不到官方編號(中N):{raw_name!r}")
    zone_id, name = id_match.group(1), id_match.group(2).strip()

    geometry_type = normalize(row[COL["座標類型"]])
    if geometry_type not in VALID_GEOMETRY_TYPES:
        raise StructuralError(
            f"{zone_id} 座標類型 {geometry_type!r} 不在已支援範圍 {VALID_GEOMETRY_TYPES}——"
            "官方可能新增了幾何型態,請人工確認後再擴充 parse_delta.py"
        )

    coord_cell = row[COL["座標(,)WGS-84(度分秒)"]] or ""
    coords = COORD_RE.findall(coord_cell)
    # 交叉核對:以 cell bbox 重新取文字,避免表格抽取把長欄位截斷而靜默少座標
    clip_text = page.get_text("text", clip=fitz.Rect(cell_rects[COL["座標(,)WGS-84(度分秒)"]]))
    clip_coords = COORD_RE.findall(clip_text)
    if len(clip_coords) != len(coords):
        raise StructuralError(
            f"{zone_id} 座標數交叉核對不符:表格抽取 {len(coords)} 對、"
            f"bbox 取字 {len(clip_coords)} 對——疑似欄位被截斷,請人工確認"
        )
    if not coords:
        raise StructuralError(f"{zone_id} 座標欄抓不到任何座標對")

    radius_text = row[COL["半徑"]]
    from geo_utils import parse_radius_m  # 延遲載入,讓本檔可獨立被測

    radius_m = parse_radius_m(radius_text)

    if geometry_type == "圓形":
        if len(coords) != 1:
            raise StructuralError(f"{zone_id} 圓形應恰有 1 個圓心座標,實得 {len(coords)}")
        if radius_m is None:
            raise StructuralError(f"{zone_id} 圓形缺半徑(半徑欄原文:{radius_text!r})")
    else:  # 多邊形
        if len(coords) < 3:
            raise StructuralError(f"{zone_id} 多邊形至少需 3 點,實得 {len(coords)}")

    restriction_text = re.sub(r"\s*\n\s*", "", (row[COL["說明"]] or "").strip())
    if not restriction_text:
        raise StructuralError(f"{zone_id} 說明欄(管理事項)為空")

    valid_from, _ = roc_date_to_iso(row[COL["有效日期起"]])
    valid_to, open_ended = roc_date_to_iso(row[COL["有效日期迄"]])

    return {
        "action": action,
        "rowSeq": int(row_seq_text),
        "zoneId": zone_id,
        "name": name,
        "rawName": raw_name,
        "geometryType": geometry_type,
        "coords": [list(pair) for pair in coords],
        "radiusM": radius_m,
        "jurisdiction": normalize(row[COL["所在地（應公告之地方政府）"]]),
        "authority": re.sub(r"\s*\n\s*", "", (row[COL["管理(及會商)機關"]] or "").strip()),
        "contact": (row[COL["管理(及會商)機關聯絡方式"]] or "").strip(),
        "condition": normalize(row[COL["條件"]]),
        "restrictionText": restriction_text,
        "validFrom": valid_from,
        "validTo": valid_to,
        "validToOpenEnded": open_ended,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="解析增修公告提報表(B1-delta)")
    parser.add_argument("--snapshot", default=None)
    args = parser.parse_args()

    snapshot = args.snapshot or pdf_kind.latest_snapshot(RAW_ROOT)
    snapshot_dir = RAW_ROOT / snapshot
    print(f"[1/3] 解析快照 {snapshot}")

    pdf_path = pdf_kind.find_by_kind(snapshot_dir, "delta")
    print(f"  提報表:{pdf_path.name}")

    source = json.loads((snapshot_dir / "source.json").read_text("utf-8"))
    declared = source["meta"].get("deltaCount")

    document = fitz.open(pdf_path)
    items: list[dict] = []
    for page_index in range(document.page_count):
        page = document[page_index]
        tables = page.find_tables().tables
        if len(tables) != 1:
            raise StructuralError(f"第 {page_index + 1} 頁偵測到 {len(tables)} 個表格(預期 1)")
        table = tables[0]
        if table.col_count != len(EXPECTED_HEADERS):
            raise StructuralError(
                f"第 {page_index + 1} 頁欄數 {table.col_count}(預期 {len(EXPECTED_HEADERS)})"
            )
        rows = table.extract()
        assert_header(rows[0], page_index + 1)
        for row_index in range(1, len(rows)):
            items.append(
                parse_row(rows[row_index], page_index + 1, page, table.rows[row_index].cells)
            )
    document.close()

    seqs = [item["rowSeq"] for item in items]
    if seqs != list(range(1, len(items) + 1)):
        raise StructuralError(f"提報表項次不連續:{seqs}")
    if declared is not None and declared != len(items):
        raise StructuralError(
            f"提報表列數 {len(items)} 與公告頁宣告的「本次新增及修正共 {declared} 處」不符"
        )

    delta = {
        "snapshot": snapshot,
        "sourcePdf": pdf_path.name,
        "sourceSha256": next(
            (f["sha256"] for f in source["files"] if f["filename"] == pdf_path.name), None
        ),
        "versionLabel": source["meta"]["versionLabel"],
        "announcedAt": source["meta"].get("announcedAt"),
        "effectiveAt": source["meta"]["effectiveDate"],
        "declaredCount": declared,
        "items": items,
    }

    out_dir = INTERMEDIATE_ROOT / snapshot
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "delta.json"
    out_path.write_text(json.dumps(delta, ensure_ascii=False, indent=2), "utf-8")

    print(f"[2/3] 解析 {len(items)} 筆增修(公告宣告 {declared} 筆)")
    for item in items:
        shape = (
            f"圓形 r={item['radiusM']:.0f}m"
            if item["geometryType"] == "圓形"
            else f"多邊形 {len(item['coords'])} 點"
        )
        print(f"  {item['action']}  {item['zoneId']:<10} {shape:<18} 條件={item['condition']}  {item['name'][:24]}")
    print(f"[3/3] 輸出:{out_path}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (StructuralError, RuntimeError) as error:
        print(f"[stop] {error}", file=sys.stderr)
        sys.exit(2)
