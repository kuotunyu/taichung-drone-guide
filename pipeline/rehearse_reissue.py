# -*- coding: utf-8 -*-
"""完整重新公告的演練:把一期真實快照複製成假名稱,跑 parse_main → parse_overflow → assemble → validate。

為什麼要有這支:市府大約每半年一次完整重新公告(全部 5xx 處重列、項次重編),
而這條路徑自 115-1 之後只在**原快照名稱**下跑過。任何「只認 115-1」的隱藏假設
(路徑拼接、latest_snapshot 的排序、expected.json 缺席時的行為)都應該在真的換期之前
被抓出來,而不是在換期當天邊上線邊修。

不跑 simplify.py:演練不產出交付檔。無論成敗最後都清乾淨。

用法:
    python rehearse_reissue.py
    python rehearse_reissue.py --source 2026-06-24_115-1
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_ROOT = PIPELINE_ROOT / "data" / "raw"
INTERMEDIATE_ROOT = PIPELINE_ROOT / "data" / "intermediate"
PROCESSED_ROOT = PIPELINE_ROOT / "data" / "processed"

# 假快照的**日期**排在所有真實快照之後:pdf_kind.latest_snapshot() 取字典序最大者,
# 演練期間它會被視為「最新」——那正是換期當天的情境。
FAKE_DATE = "2099-01-01"

STEP_SCRIPTS = ["parse_main.py", "parse_overflow.py", "assemble.py", "validate.py"]


def fake_snapshot_for(source_snapshot: str) -> str:
    """假快照名稱:未來的日期 + **沿用來源的版次標籤**。

    版次不能亂編。validate.py 的反向斷言以快照名稱裡的版次做閘門
    (`version_tag = snapshot.split("_", 1)[-1]`,見該檔 NEGATIVE_CHECKS 的 sinceVersionTag)。
    第一版演練用了 `2099-01-01_999-1`,等於宣稱「這是 115-2 之後的公告」,卻餵它 115-1 的
    原始資料——於是中509/中249 那兩個 115-1 的官方巨圈錯誤(1150724 才修正)被反向斷言
    如實抓到,演練每次都失敗。那是「標籤與資料矛盾」,不是 pipeline 的 bug。

    沿用來源版次之後,版本閘門的行為與跑真實來源快照時完全一致,演練才專注在它真正要測的
    東西:路徑拼接、latest_snapshot 的排序、expected.json 的處理,這些只跟**目錄名**有關。

    代價要講明:**版次閘門本身無法用舊資料演練**。真正的新公告帶著新版次與新資料一起來,
    那時反向斷言會用新資料驗,那才是它該生效的時候。
    """
    return FAKE_DATE + "_" + source_snapshot.split("_", 1)[-1]


def cleanup(snapshot: str) -> None:
    for root in (RAW_ROOT, INTERMEDIATE_ROOT, PROCESSED_ROOT):
        target = root / snapshot
        if target.exists():
            shutil.rmtree(target)


def run(source_snapshot: str) -> int:
    source = RAW_ROOT / source_snapshot
    if not source.is_dir():
        print("[stop] 來源快照不存在:{}".format(source), file=sys.stderr)
        return 2
    fake_snapshot = fake_snapshot_for(source_snapshot)
    cleanup(fake_snapshot)
    total = len(STEP_SCRIPTS) + 1
    try:
        shutil.copytree(source, RAW_ROOT / fake_snapshot)
        print("[1/{}] 複製 {} → {}".format(total, source_snapshot, fake_snapshot))
        for index, script in enumerate(STEP_SCRIPTS, start=2):
            args = ["--snapshot", fake_snapshot]
            print("[{}/{}] {} {}".format(index, total, script, " ".join(args)))
            completed = subprocess.run(
                [sys.executable, str(PIPELINE_ROOT / script)] + args,
                cwd=str(PIPELINE_ROOT),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
            if completed.returncode != 0:
                print(completed.stdout[-2000:])
                print(completed.stderr[-2000:], file=sys.stderr)
                print(
                    "[stop] {} 在假快照名稱下失敗(exit {})——"
                    "這就是換期當天會踩到的坑,現在修。".format(script, completed.returncode),
                    file=sys.stderr,
                )
                return 1
        print("演練通過:整條完整重新公告鏈在新快照名稱下可跑。")
        return 0
    finally:
        cleanup(fake_snapshot)


def main() -> int:
    parser = argparse.ArgumentParser(description="完整重新公告演練")
    parser.add_argument("--source", default="2026-06-24_115-1")
    args = parser.parse_args()
    return run(args.source)


if __name__ == "__main__":
    sys.exit(main())
