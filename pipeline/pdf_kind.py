# -*- coding: utf-8 -*-
"""以內容(而非檔名)判別官方 PDF 附件的角色。

換期時檔名完全不可靠:115-1 的附件叫「115年度第1次修正_禁止或限制…pdf」,
1150724 的同性質附件叫「台中市政府公告設定內容.pdf」,沒有版次前綴、
也不含「禁止或限制」四個字。舊 parser 用檔名子字串辨識輸入,因此在換期
第一步就找不到檔案。這支模組改看第一頁的實際文字。

kind:
  main     完整禁限區主表(項次 / 區域範圍 / 時間及其他管理事項 三欄)
  overflow 座標點過多區域的座標表(多欄、整頁都是座標)
  delta    遙控無人機區域提報表(新增/刪除/修正的增修公告)
  notice   公告本文(可能是掃描影像)
  unknown  無法判定,呼叫端應停下請人工確認
"""

from __future__ import annotations

import re
from pathlib import Path

import fitz

COORD_TOKEN_RE = re.compile(r"\b1[12]\d{5}(?:\.\d+)?\s*,\s*2[34]\d{4}(?:\.\d+)?")
DECIMAL_PAIR_RE = re.compile(r"\b12[01]\.\d{4,}\s+2[34]\.\d{4,}")

MAIN_MARKERS = ("項次", "區域範圍", "時間及其他管理事項")
DELTA_MARKERS = ("座標類型", "有效日期")
DELTA_TITLE = "遙控無人機區域提報表"


def probe(path: Path) -> dict:
    """回傳 {kind, scanned, pageCount, firstPageChars, evidence}。"""
    document = fitz.open(path)
    page_count = document.page_count
    first = document[0].get_text() if page_count else ""
    # 掃描件可能第一頁是封面圖、後續頁有文字,故多看幾頁再判定 scanned
    sample = "".join(document[i].get_text() for i in range(min(page_count, 3)))
    document.close()

    scanned = len(sample.strip()) == 0
    if scanned:
        return {
            "kind": "notice",
            "scanned": True,
            "pageCount": page_count,
            "firstPageChars": 0,
            "evidence": "前 3 頁無可抽取文字,判定為掃描影像 PDF",
        }

    compact = re.sub(r"\s+", "", first)

    if DELTA_TITLE in compact or (
        all(marker.replace(" ", "") in compact for marker in DELTA_MARKERS)
        and ("新增" in compact or "刪除" in compact or "修正" in compact)
    ):
        return _result("delta", page_count, first, f"含「{DELTA_TITLE}」或提報表欄位特徵")

    if all(marker in compact for marker in MAIN_MARKERS):
        return _result("main", page_count, first, "第一頁含主表三欄標題")

    coord_hits = len(COORD_TOKEN_RE.findall(first)) + len(DECIMAL_PAIR_RE.findall(first))
    if coord_hits >= 5 and "項次" not in compact:
        return _result("overflow", page_count, first, f"第一頁為座標欄位({coord_hits} 個座標對)")

    if "公告" in compact:
        return _result("notice", page_count, first, "含公告字樣但無表格特徵")

    return _result("unknown", page_count, first, "無任何已知特徵")


def _result(kind: str, page_count: int, first: str, evidence: str) -> dict:
    return {
        "kind": kind,
        "scanned": False,
        "pageCount": page_count,
        "firstPageChars": len(first),
        "evidence": evidence,
    }


def find_by_kind(snapshot_dir: Path, kind: str) -> Path:
    """在快照目錄找唯一一個指定角色的 PDF;找不到或多於一個都拋錯。"""
    matches = [p for p in sorted(snapshot_dir.glob("*.pdf")) if probe(p)["kind"] == kind]
    if len(matches) != 1:
        inventory = {p.name: probe(p)["kind"] for p in sorted(snapshot_dir.glob("*.pdf"))}
        raise RuntimeError(
            f"快照 {snapshot_dir.name} 內 kind={kind} 的 PDF 有 {len(matches)} 個(需恰好 1 個)。"
            f"實際盤點:{inventory}"
        )
    return matches[0]


def latest_snapshot(raw_root: Path) -> str:
    """取最新一期公告快照目錄名。排除非公告用的 moi/ 與 caa/ 子目錄。

    舊版三支 parser 各自寫 sorted(...)[-1],但 data/raw/ 下的 moi/ 排序在
    日期字串之後,導致不帶 --snapshot 執行必定選到 moi/ 並失敗。
    """
    reserved = {"moi", "caa"}
    names = sorted(d.name for d in raw_root.iterdir() if d.is_dir() and d.name not in reserved)
    if not names:
        raise RuntimeError(f"{raw_root} 下沒有任何公告快照目錄")
    return names[-1]
