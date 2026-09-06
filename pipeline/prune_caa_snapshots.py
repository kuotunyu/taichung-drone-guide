# -*- coding: utf-8 -*-
"""CAA 原始快照保留策略:只留最近 N 份的原始 gzip,舊的只留 source.json(含 sha256 與抓取時間)。

每份 3 MB 進 repo、每月抓一次,一年 36 MB;而對帳只需要最近幾份。舊快照的 source.json 留著,
所以「當時抓到什麼」仍有紀錄(sha256、筆數、抓取時間),只是不再保留那份原始 gzip。

fetch_caa.py 抓完會自動呼叫。用法:python prune_caa_snapshots.py [--keep 3] [--dry-run]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_CAA_ROOT = PIPELINE_ROOT / "data" / "raw" / "caa"
RAW_FILE = "uav-fs-ryg.geojson.gz"


def prune(root: Path, keep: int, dry_run: bool = False) -> list:
    """回傳這次真的(或將要)被刪掉原始檔的快照名稱。已經刪過的不重複回報。"""
    if not root.is_dir():
        return []
    snapshots = sorted(p.name for p in root.iterdir() if p.is_dir() and (p / "source.json").exists())
    stale = snapshots[:-keep] if keep > 0 else snapshots
    removed = []
    for name in stale:
        raw = root / name / RAW_FILE
        if raw.exists():
            if not dry_run:
                raw.unlink()
            removed.append(name)
    return removed


def main() -> int:
    parser = argparse.ArgumentParser(description="CAA 快照原始檔清理")
    parser.add_argument("--keep", type=int, default=3)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    removed = prune(RAW_CAA_ROOT, args.keep, args.dry_run)
    verb = "將移除" if args.dry_run else "已移除"
    print("{} {} 份舊快照的原始檔(保留最近 {} 份):{}".format(verb, len(removed), args.keep, removed))
    return 0


if __name__ == "__main__":
    sys.exit(main())
