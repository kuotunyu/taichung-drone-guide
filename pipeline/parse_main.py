# -*- coding: utf-8 -*-
"""B1:主 PDF(222 頁「禁止或限制遙控無人機飛航活動區域」)解析器。

輸出 data/intermediate/<快照>/zones.jsonl,每行一個場域:
    {seq, zoneId, name, rawName, coordSource, coordsRaw, ringClosed, mgmtText, pages}

實作方式:PyMuPDF find_tables() 表格偵測(此 PDF 是有格線的三欄表:
項次 / 區域範圍 / 時間及其他管理事項),逐頁取出資料列後以列層級狀態機重組。

已實測的版面陷阱(2026-06-24_115-1 快照):
1. 跨頁列:同一場域的列可跨多頁,後續頁以「空項次 + 座標延續」的 fragment 出現。
2. 項次與管理事項在儲存格內「垂直置中」——跨頁列的項次可能落在後頁 fragment
   (即先看到場域名、之後才看到項次)。因此「空項次」不能直接視為延續列,
   需以中欄文法消歧:座標行/「順序連接…」/「相關座標…下載」為無歧義 token;
   前一場域已有座標或外部參照後,再出現的非座標行即為下一場域的場域名。
3. 前言段落(附件:…/本府依…)與表頭列以 furniture 列過濾。

原則:解析失敗的項次不得靜默略過;結構不符預期一律 exit 非零並說明。

用法:
    python parse_main.py [--snapshot 2026-06-24_115-1]
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import fitz  # PyMuPDF

import pdf_kind

PIPELINE_ROOT = Path(__file__).resolve().parent
RAW_ROOT = PIPELINE_ROOT / "data" / "raw"
INTERMEDIATE_ROOT = PIPELINE_ROOT / "data" / "intermediate"

# 度分秒緊湊座標:經度 1[12]DMMSS(.ss)、緯度 2[34]MMSS(.ss);行尾分號可有可無
COORD_RE = re.compile(r"^\s*(1[12]\d{5}(?:\.\d+)?)\s*,\s*(2[34]\d{4}(?:\.\d+)?)\s*[;;]?\s*$")
CONNECT_PREFIX = "順序連接"
EXTERNAL_LINE = "相關座標資料請至本府網站下載。"
FURNITURE_PREFIXES = ("附件", "本府依", "項次")  # 「附件」後接全形冒號,避免冒號寬度問題採前綴匹配


class StructuralError(RuntimeError):
    pass


def squeeze_doubles(s: str) -> str:
    """貪婪成對去重:'11220033' → '1203'。僅在 token 修復時使用(見 repair_middle_line)。"""
    out: list[str] = []
    i = 0
    while i < len(s):
        out.append(s[i])
        if i + 1 < len(s) and s[i + 1] == s[i]:
            i += 2
        else:
            i += 1
    return "".join(out)


def is_middle_token(line: str) -> bool:
    return bool(COORD_RE.match(line)) or line.startswith(CONNECT_PREFIX) or line == EXTERNAL_LINE


def repair_middle_line(line: str, stats: dict) -> str:
    """find_tables cell 抽取偶發逐字重複毀損(假粗體殘影;實測 get_text 無此問題)。
    token 導向修復:原行不是合法 token、但 squeeze 後是 → 採用修復行並計數。"""
    if is_middle_token(line):
        return line
    squeezed = squeeze_doubles(line)
    if squeezed != line and is_middle_token(squeezed):
        stats["repairedLines"] = stats.get("repairedLines", 0) + 1
        stats.setdefault("repairedSamples", []).append(line[:50])
        return squeezed
    # 全行完美逐字重複的文字行(名稱/管理事項)亦修復:真實中文行幾乎不可能滿足此性質
    if len(line) >= 8 and len(line) % 2 == 0 and line[0::2] == line[1::2]:
        stats["repairedLines"] = stats.get("repairedLines", 0) + 1
        stats.setdefault("repairedSamples", []).append(line[:50])
        return line[0::2]
    return line


# 名稱欄不該出現座標特徵:分號,或緊湊 DMS 的經緯度前綴。
# 「中334 精密園區 40000T 配水池」這種合法名稱有 5 位連續數字,所以不能用「數字串長度」當規則。
# 實測 115-1 全部 515 筆,本規則恰好只命中 1 筆(seq 175 的交錯毀損),零誤判。
NAME_CONTAMINATED_RE = re.compile(r"[;;]|1[12]\d{5}|2[34]\d{4}")


def is_interleaving(merged: str, first: str, second: str) -> bool:
    """merged 是否恰好是 first 與 second 的一種交錯(各自字元順序不變、不增不減)。
    標準的 interleaving string DP。"""
    n, m = len(first), len(second)
    if n + m != len(merged):
        return False
    reachable = [[False] * (m + 1) for _ in range(n + 1)]
    reachable[0][0] = True
    for i in range(n + 1):
        for j in range(m + 1):
            if not reachable[i][j]:
                continue
            if i < n and first[i] == merged[i + j]:
                reachable[i + 1][j] = True
            if j < m and second[j] == merged[i + j]:
                reachable[i][j + 1] = True
    return reachable[n][m]


def unmerge_interleaved(line: str, page_lines: list[str], stats: dict):
    """find_tables 偶爾會把上一列的最後一個座標行與本列的場域名行,依 x 座標逐字交錯
    合併成一行(實測 115-1 的 seq 174/175 交界:'1204002.49, 241237.35;' 與
    '中210 烏日隔離站' 併成 '1中20241000 烏2.4日9,隔 24離12站37.35;')。
    後果有兩個:場域名變亂碼,而且上一個場域「掉一個頂點、環不閉合」。

    修復不猜、不寫死:同一頁的 get_text() 行序是完好的(表格偵測才會毀損),
    在那裡找一組「一行是座標、一行是乾淨名稱、兩行恰好能交錯成這一行」的候選。
    唯一解才還原,零解或多解一律回 None,讓 finish() 的驗證擋下來並說明。

    回傳 (座標行, 名稱行);座標屬於「上一個」場域,名稱是「本列」的。
    """
    candidates = []
    for coord_line in page_lines:
        if not COORD_RE.match(coord_line):
            continue
        remaining = len(line) - len(coord_line)
        if remaining <= 0:
            continue
        for name_line in page_lines:
            if len(name_line) != remaining or NAME_CONTAMINATED_RE.search(name_line):
                continue
            if is_interleaving(line, coord_line, name_line):
                candidates.append((coord_line, name_line))
    unique = set(candidates)
    if len(unique) != 1:
        return None
    stats["unmergedLines"] = stats.get("unmergedLines", 0) + 1
    stats.setdefault("unmergedSamples", []).append({"merged": line, "split": list(candidates[0])})
    return candidates[0]


def find_main_pdf(snapshot_dir: Path) -> Path:
    """以 PDF 內容(而非檔名)辨識主表。檔名每期都會變,內容特徵不會。"""
    try:
        return pdf_kind.find_by_kind(snapshot_dir, "main")
    except RuntimeError as error:
        raise StructuralError(str(error)) from error


def cell_lines(cell: str | None) -> list[str]:
    if not cell:
        return []
    return [line.strip() for line in cell.splitlines() if line.strip()]


def page_content_lines(page: fitz.Page) -> list[str]:
    """同一頁的閱讀順序行,已去除假粗體殘影。

    這份 PDF 用「同一行畫兩次、y 相差 0.4pt」的手法模擬粗體(實測第 95/107/136 頁),
    get_text() 會照實回兩行。那不是重複的頂點,補進幾何會多出零長度線段,
    所以在這裡就收斂掉——判準是「文字相同且 y 相差不到 1pt」。
    (字元層級的同類殘影由 repair_middle_line 的 squeeze_doubles 處理。)
    """
    lines: list[tuple[str, float]] = []
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            text = "".join(span["text"] for span in line["spans"]).strip()
            if text:
                lines.append((text, line["bbox"][1]))
    kept: list[str] = []
    previous: tuple[str, float] | None = None
    for text, top in lines:
        if previous is not None and previous[0] == text and abs(previous[1] - top) < 1.0:
            continue  # 假粗體殘影
        kept.append(text)
        previous = (text, top)
    return kept


def reconcile_page_rows(rows: list[list], raw_lines: list[str], page_no: int, stats: dict) -> None:
    """把 find_tables 在列邊界弄丟的中欄座標行補回正確的列(就地修改 rows)。

    實測 115-1:三個座標行因為落在列的分隔線上而被表格擷取漏掉——第 51 頁那個更是被
    逐字交錯併進了下一列的場域名(見 unmerge_interleaved)。後果是三個場域各少一個頂點,
    其中中209 因此環不閉合、被標成 degenerate;接手時這被當成「已知現象」寫進 expected.json,
    而不是當成 bug。

    修法不猜:同一頁 get_text() 的行序完整且正確,以它為準比對中欄的座標行。
    漏掉的行依原始行序歸給「起始行序仍在它之前的最後一列」——被弄丟的一律是某列的
    最後一個座標,所以接在該列末尾。補完仍對不上就 raise,不靜默略過。
    """
    raw_index: dict[str, list[int]] = {}
    for index, text in enumerate(raw_lines):
        raw_index.setdefault(text, []).append(index)

    cursor: dict[str, int] = {}

    def consume(text: str) -> int | None:
        positions = raw_index.get(text)
        if not positions:
            return None
        taken = cursor.get(text, 0)
        if taken >= len(positions):
            return None
        cursor[text] = taken + 1
        return positions[taken]

    used: set[int] = set()
    row_start: list[int | None] = []
    for _, c1, _ in ((r[0], r[1], r[2]) for r in rows):
        positions = [consume(line) for line in c1]
        found = [p for p in positions if p is not None]
        used.update(found)
        row_start.append(min(found) if found else None)

    missing = [
        index
        for index, text in enumerate(raw_lines)
        if index not in used and COORD_RE.match(text)
    ]
    if not missing:
        return

    for index in missing:
        target = None
        for row_number, start in enumerate(row_start):
            if start is not None and start < index:
                target = row_number
        if target is None:
            raise StructuralError(
                f"第 {page_no} 頁的座標行 {raw_lines[index]!r} 補不回任何資料列"
            )
        rows[target][1].append(raw_lines[index])
        stats["recoveredCoordLines"] = stats.get("recoveredCoordLines", 0) + 1
        stats.setdefault("recoveredCoordSamples", []).append(
            {"page": page_no, "coord": raw_lines[index], "row": target}
        )


def iter_data_rows(doc: fitz.Document, stats: dict):
    """逐頁 find_tables,過濾 furniture 列,產出 (page_no, c0, c1lines, c2lines)。

    中欄在產出前經過三道修復,順序有意義:
    1. repair_middle_line —— 字元層級的假粗體殘影。
    2. unmerge_interleaved —— 上一列的最後座標被逐字交錯併進本列場域名;拆開後
       座標先從本列移除,交給第 3 步依原始行序歸位(它屬於上一列,不是本列)。
    3. reconcile_page_rows —— 把表格擷取在列邊界漏掉的座標行補回正確的列。
    """
    for page_index in range(doc.page_count):
        page = doc[page_index]
        page_no = page_index + 1
        tables = page.find_tables().tables
        if len(tables) != 1:
            raise StructuralError(f"第 {page_no} 頁偵測到 {len(tables)} 個表格(預期 1)")
        table = tables[0]
        if table.col_count != 3:
            raise StructuralError(f"第 {page_no} 頁表格欄數 {table.col_count}(預期 3)")

        raw_lines = page_content_lines(page)
        rows: list[list] = []
        for row in table.extract():
            c0 = (row[0] or "").strip()
            c1 = [repair_middle_line(line, stats) for line in cell_lines(row[1])]
            c2 = cell_lines(row[2])
            if not c0 and not c1 and not c2:
                continue
            if c0.startswith(FURNITURE_PREFIXES):
                continue
            repaired: list[str] = []
            for line in c1:
                if not is_middle_token(line) and NAME_CONTAMINATED_RE.search(line):
                    pair = unmerge_interleaved(line, raw_lines, stats)
                    if pair is not None:
                        repaired.append(pair[1])  # 只留名稱;座標由 reconcile 歸位
                        continue
                repaired.append(line)
            rows.append([c0, repaired, c2])

        reconcile_page_rows(rows, raw_lines, page_no, stats)
        for c0, c1, c2 in rows:
            yield page_no, c0, c1, c2


class ZoneBuilder:
    def __init__(self, seq: int | None, page: int):
        self.seq = seq
        self.name_lines: list[str] = []
        self.coords: list[list[str]] = []
        self.coord_source: str | None = None
        self.mgmt_lines: list[str] = []
        self.first_page = page
        self.last_page = page
        self.state = "NAME"  # NAME → COORDS/EXTERNAL 完成即 body_done

    @property
    def body_done(self) -> bool:
        return (self.coord_source == "inline" and bool(self.coords)) or self.coord_source == "external"

    def feed_middle(self, line: str) -> None:
        coord = COORD_RE.match(line)
        if self.state == "NAME":
            if coord:
                self.coord_source = "inline"
                self.coords.append([coord.group(1), coord.group(2)])
                self.state = "COORDS"
            elif line.startswith(CONNECT_PREFIX):
                self.coord_source = "inline"
                self.state = "COORDS"
            elif line == EXTERNAL_LINE:
                self.coord_source = "external"
                self.state = "DONE"
            else:
                self.name_lines.append(line)
        elif self.state == "COORDS":
            if coord:
                self.coords.append([coord.group(1), coord.group(2)])
            elif line.startswith(CONNECT_PREFIX):
                pass  # 多環的第二段前導(若存在)
            else:
                raise StructuralError(
                    f"項次 {self.seq} 座標區出現非座標行 {line!r}(中欄不應含管理事項)"
                )
        else:  # DONE(external)
            raise StructuralError(f"項次 {self.seq} 外部參照後中欄仍有內容 {line!r}")

    def finish(self) -> dict:
        if self.seq is None:
            raise StructuralError(f"場域 {''.join(self.name_lines)!r} 從未取得項次")
        if not self.name_lines:
            raise StructuralError(f"項次 {self.seq} 沒有場域名")
        if not self.body_done:
            raise StructuralError(f"項次 {self.seq} 既無座標也無外部參照標記")
        if not self.mgmt_lines:
            raise StructuralError(f"項次 {self.seq} 沒有管理事項文字")
        raw_name = "".join(self.name_lines)
        if NAME_CONTAMINATED_RE.search(raw_name):
            raise StructuralError(
                f"項次 {self.seq} 的場域名含座標特徵 {raw_name!r}——"
                "極可能是表格擷取把上一列的座標行與本列的場域名逐字交錯合併,"
                "而 unmerge_interleaved 未能在同頁原始文字中證明如何還原。"
                "不得以此名稱產出資料(接手時它就這樣進了交付檔)。"
            )
        id_match = re.match(r"^(中\d+)\s*(.*)$", raw_name)
        zone_id, name = (
            (id_match.group(1), id_match.group(2) or raw_name) if id_match else (raw_name, raw_name)
        )
        ring_closed = bool(self.coords) and self.coords[0] == self.coords[-1]
        return {
            "seq": self.seq,
            "zoneId": zone_id,
            "name": name,
            "rawName": raw_name,
            "coordSource": self.coord_source,
            "coordsRaw": self.coords,
            "ringClosed": ring_closed if self.coords else None,
            "mgmtText": "".join(self.mgmt_lines),
            "pages": [self.first_page, self.last_page],
        }


def parse(snapshot: str) -> dict:
    snapshot_dir = RAW_ROOT / snapshot
    main_pdf = find_main_pdf(snapshot_dir)
    doc = fitz.open(main_pdf)
    page_count = doc.page_count

    zones: list[dict] = []
    current: ZoneBuilder | None = None
    expected_seq = 1
    stats: dict = {}

    def close(builder: ZoneBuilder) -> None:
        nonlocal expected_seq
        zone = builder.finish()
        if zone["seq"] != expected_seq:
            raise StructuralError(f"項次跳號:得到 {zone['seq']},預期 {expected_seq}")
        zones.append(zone)
        expected_seq += 1

    for page, c0, c1, c2 in iter_data_rows(doc, stats):
        starts_new_zone = False
        if c0:
            if not c0.isdigit():
                raise StructuralError(f"第 {page} 頁項次欄出現非數字 {c0!r}")
            if current is not None and current.seq is None:
                current.seq = int(c0)  # 垂直置中的項次落在延續 fragment
            else:
                starts_new_zone = True
        elif current is not None and current.body_done and c1 and not COORD_RE.match(c1[0]):
            # 空項次但中欄以非座標行開頭,且前一場域主體已完成 → 新場域(項次待補)
            starts_new_zone = True

        if starts_new_zone:
            if current is not None:
                close(current)
            current = ZoneBuilder(int(c0) if c0 else None, page)
        elif current is None:
            raise StructuralError(f"第 {page} 頁出現不屬於任何場域的資料列:c1={c1[:2]}")

        current.last_page = page
        for line in c1:
            current.feed_middle(line)
        current.mgmt_lines.extend(c2)

    if current is not None:
        close(current)
    doc.close()
    return {"zones": zones, "pdf": main_pdf.name, "pageCount": page_count, "stats": stats}


def load_expected(snapshot_dir: Path) -> dict:
    expected_path = snapshot_dir / "expected.json"
    if expected_path.exists():
        return json.loads(expected_path.read_text("utf-8"))
    source = json.loads((snapshot_dir / "source.json").read_text("utf-8"))
    print("[warn] 無 expected.json,僅以 source.json 的場域總數做斷言", file=sys.stderr)
    return {"totalZones": source["meta"]["zoneCount"]}


def validate(zones: list[dict], expected: dict) -> list[str]:
    """硬斷言;回傳統計報告行。任何 AssertionError 皆為結構性失敗。"""
    report: list[str] = []
    seqs = [z["seq"] for z in zones]
    total = expected["totalZones"]
    assert seqs == list(range(1, total + 1)), f"項次不連續或數量不符:{len(seqs)} 筆 vs 預期 {total}"

    inline = [z for z in zones if z["coordSource"] == "inline"]
    external = [z for z in zones if z["coordSource"] == "external"]
    report.append(f"場域總數 {len(zones)}(inline {len(inline)} / external {len(external)})")
    report.append(f"external 場域:{[(z['seq'], z['rawName']) for z in external]}")
    if "externalZones" in expected:
        assert len(external) == expected["externalZones"], (
            f"外部參照場域 {len(external)} 筆,預期 {expected['externalZones']}"
        )

    for zone in inline:
        assert len(zone["coordsRaw"]) >= 3, f"項次 {zone['seq']} 內嵌座標僅 {len(zone['coordsRaw'])} 點"
    pair_total = sum(len(z["coordsRaw"]) for z in inline)
    unclosed = [z["seq"] for z in inline if not z["ringClosed"]]
    report.append(f"內嵌座標對總數 {pair_total};未閉合環 {len(unclosed)} 筆:{unclosed[:10]}")
    if "inlineCoordPairs" in expected:
        assert pair_total == expected["inlineCoordPairs"], (
            f"內嵌座標對 {pair_total},預期 {expected['inlineCoordPairs']}"
        )

    mgmt_counts: dict[str, int] = {}
    for zone in zones:
        mgmt_counts[zone["mgmtText"]] = mgmt_counts.get(zone["mgmtText"], 0) + 1
    top = sorted(mgmt_counts.items(), key=lambda kv: -kv[1])
    report.append("管理事項分布(前 3):")
    for text, count in top[:3]:
        report.append(f"  {count:>3} × {text[:40]}")
    variants = [z for z in zones if z["mgmtText"] != top[0][0]]
    report.append(f"非標準管理事項 {len(variants)} 筆:{[(z['seq'], z['zoneId']) for z in variants]}")
    if "prohibitedCount" in expected:
        assert top[0][1] == expected["prohibitedCount"], (
            f"標準禁止文字 {top[0][1]} 筆,預期 {expected['prohibitedCount']}"
        )

    ids = [z["zoneId"] for z in zones]
    dup = {i for i in ids if ids.count(i) > 1}
    assert not dup, f"zoneId 重複:{sorted(dup)}"
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="主 PDF 解析(B1)")
    parser.add_argument("--snapshot", default=None, help="快照目錄名(預設取最新)")
    args = parser.parse_args()

    try:
        snapshot = args.snapshot or pdf_kind.latest_snapshot(RAW_ROOT)
    except RuntimeError as error:
        print(f"[stop] {error}(請先執行 fetch.py)", file=sys.stderr)
        return 2
    snapshot_dir = RAW_ROOT / snapshot
    print(f"[1/3] 解析快照 {snapshot}(表格偵測模式)")

    try:
        result = parse(snapshot)
        expected = load_expected(snapshot_dir)
        report = validate(result["zones"], expected)
    except (StructuralError, AssertionError) as error:
        print(f"[stop] 結構斷言失敗:{error}", file=sys.stderr)
        return 2

    out_dir = INTERMEDIATE_ROOT / snapshot
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "zones.jsonl"
    with out_path.open("w", encoding="utf-8") as handle:
        for zone in result["zones"]:
            handle.write(json.dumps(zone, ensure_ascii=False) + "\n")

    print(f"[2/3] 驗證報告({result['pdf']},{result['pageCount']} 頁):")
    for line in report:
        print("  " + line)
    repaired = result["stats"].get("repairedLines", 0)
    if repaired:
        print(f"  修復逐字重複毀損行 {repaired} 行(find_tables cell 抽取殘影):")
        for sample in result["stats"].get("repairedSamples", [])[:5]:
            print(f"    {sample}")
    print(f"[3/3] 輸出:{out_path}{len(result['zones'])} 筆")
    return 0


if __name__ == "__main__":
    sys.exit(main())
