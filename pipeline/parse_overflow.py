# -*- coding: utf-8 -*-
"""B2:大場域 PDF(303 頁,8 欄並排「座標點過多區域」)解析器。

輸出 data/intermediate/<快照>/overflow.json:
    [{"column", "header", "seqs", "rings": [[[lonRaw, latRaw], ...], ...], "format"}]

實測版面(2026-06-24_115-1):
- 每頁頂部 8 個欄頭(x0 ≈ 48.6/113.2/181.1/259.7/325.5/377.8/453.6/512.4):
  公路總局臺61-臺中 / 臺63 / 臺74 / 高鐵-臺中 / 臺鐵-臺中 /
  高速公路兩側範圍(中區) / 中157 高美重要濕地 / 中302 臺中捷運綠線
- 資料為「經度詞 + 緯度詞」成對,以 word x 座標歸欄(欄界 = 相鄰欄頭中點)。
- 格式逐 token 值域自動判別:>200 ⇒ 度分秒緊湊(1204002.64),<180 ⇒ 十進位度(120.710576)。
  實測:第 6 欄(高速公路)為十進位度,其餘 7 欄為 DMS——與規劃期推測的欄位相反,
  故不得寫死欄位格式,一律值域判別。
- 環切分:遇到與當前環首點相同的點即閉環;欄尾未閉合 → 強制閉合並記 warning。
- 欄 → 主 PDF 項次對應:1..5 → seq 1..5;第 6 欄的多環依序對應 seq 6..9(斷言恰 4 環);
  第 7 欄 → seq 131(中157);第 8 欄 → seq 267(中302)。名稱差異(公路總局 vs 公路局)為
  兩份官方檔案本身的不一致,對應以欄序為準並在輸出中保留兩個名稱。

用法:python parse_overflow.py [--snapshot 2026-06-24_115-1]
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

DMS_LON_RE = re.compile(r"^1[12]\d{5}(?:\.\d+)?[,,]?$")
DMS_LAT_RE = re.compile(r"^2[34]\d{4}(?:\.\d+)?[;;]?$")
DEC_LON_RE = re.compile(r"^12[01]\.\d+$")
DEC_LAT_RE = re.compile(r"^2[34]\.\d+$")

EXPECTED_HEADERS = [
    "公路總局臺61-臺中",
    "公路總局臺63-臺中",
    "公路總局臺74-臺中",
    "高鐵-臺中",
    "臺鐵-臺中",
    "高速公路兩側範圍(中區)",
    "中157 高美重要濕地",
    "中302 臺中捷運綠線",
]
# 115-1 的欄→項次對應。自 2026-09 起**只作回歸斷言**,不再是輸入——
# 新一期公告項次重編時,對應要跟著主表走(見 derive_column_seqs 與 tests/test_parse_overflow.py)。
COLUMN_SEQS_115_1 = [[1], [2], [3], [4], [5], [6, 7, 8, 9], [131], [267]]
HEADER_Y_MAX = 30.0


class StructuralError(RuntimeError):
    pass


def find_overflow_pdf(snapshot_dir: Path) -> Path:
    """以 PDF 內容(而非檔名)辨識座標點過多表。"""
    try:
        return pdf_kind.find_by_kind(snapshot_dir, "overflow")
    except RuntimeError as error:
        raise StructuralError(str(error)) from error


def classify(token: str) -> str | None:
    if DMS_LON_RE.match(token):
        return "dms_lon"
    if DMS_LAT_RE.match(token):
        return "dms_lat"
    if DEC_LON_RE.match(token):
        return "dec_lon"
    if DEC_LAT_RE.match(token):
        return "dec_lat"
    return None


def _normalize_name(text: str) -> str:
    """欄頭與主表 rawName 的差異:空白、以及「公路總局」vs「公路局」。
    後者是兩份官方檔案本身的不一致(座標點過多表寫「公路總局」,主表寫「公路局」)。"""
    return text.replace(" ", "").replace("公路總局", "公路局")


def derive_column_seqs(headers: list, zones: list) -> list:
    """座標點過多表的每一欄對應到主表哪些項次。

    規則:正規化後欄頭 == rawName → 該項次;否則 rawName 以欄頭為前綴 → 全部**座標在外部表**
    的項次(升冪)。

    前綴比對只認 external 是資料逼出來的,不是方便:115-1 的「高速公路兩側範圍(中區)」共 6 項,
    項次 6-9 的座標在這張外部表、項次 10-11 的座標在主表內。前綴比對若不過濾,會把 10、11
    也算進這一欄的聯合幾何,等於把兩份不同來源的座標混在一起。
    (官方未區分 6-9 各環的歸屬,故這一欄輸出為聯合幾何 seqs=[6,7,8,9]。)

    三個硬性檢查,任一不成立就 StructuralError——換期時寧可停,不要猜:
    1. 每一欄都要對到至少一個 external 場域;
    2. 欄頭**完全等於**某場域名稱時,那個場域必須是 external(座標明明在主表卻出現在外部表,
       是資料或欄頭有問題,不能兩邊都收);
    3. 每個 external 場域必須被恰好一欄認領(少一欄 = 這期多了外部參照場域但表少一欄)。
    """
    external = [z for z in zones if z.get("coordSource") == "external"]
    by_norm = {_normalize_name(z["rawName"]): z for z in zones}
    claimed = {}
    result = []
    for header in headers:
        key = _normalize_name(header)
        exact = by_norm.get(key)
        if exact is not None:
            if exact.get("coordSource") != "external":
                raise StructuralError(
                    "欄頭 {!r} 對到項次 {} {!r},但它不是 external(座標在主表內)".format(
                        header, exact["seq"], exact["rawName"]
                    )
                )
            matched = [exact]
        else:
            matched = sorted(
                (
                    z
                    for z in zones
                    if z.get("coordSource") == "external"
                    and _normalize_name(z["rawName"]).startswith(key)
                ),
                key=lambda z: int(z["seq"]),
            )
        if not matched:
            raise StructuralError(
                "座標點過多表的欄頭 {!r} 在主表找不到對應的 external 場域".format(header)
            )
        for zone in matched:
            seq = int(zone["seq"])
            if seq in claimed:
                raise StructuralError(
                    "項次 {} 同時被欄 {!r} 與 {!r} 認領".format(seq, claimed[seq], header)
                )
            claimed[seq] = header
        result.append([int(z["seq"]) for z in matched])
    unclaimed = sorted(int(z["seq"]) for z in external if int(z["seq"]) not in claimed)
    if unclaimed:
        raise StructuralError(
            "主表的 external 場域 {} 未被任何欄認領——本期座標點過多表可能少了欄".format(unclaimed)
        )
    return result


def build_bands(doc: fitz.Document) -> list[float]:
    """以第 1 頁「資料列經度詞」的 x0 聚類出 8 個欄帶(欄頭彼此太近不可靠),
    再以欄帶驗證欄頭文字。回傳 7 個欄界值(相鄰欄帶中心中點)。"""
    words = doc[0].get_text("words")
    lon_xs = sorted(
        w[0] for w in words if w[1] >= HEADER_Y_MAX and classify(w[4]) in ("dms_lon", "dec_lon")
    )
    clusters: list[list[float]] = []
    for x in lon_xs:
        if clusters and x - clusters[-1][-1] < 25:
            clusters[-1].append(x)
        else:
            clusters.append([x])
    if len(clusters) != 8:
        raise StructuralError(f"經度詞 x 聚類出 {len(clusters)} 個欄帶(預期 8)")
    centers = [sum(c) / len(c) for c in clusters]
    boundaries = [(centers[i] + centers[i + 1]) / 2 for i in range(7)]

    # 欄頭驗證:把欄頭 words 依欄帶歸位串接,與預期欄頭比對
    header_words = sorted((w for w in words if w[1] < HEADER_Y_MAX), key=lambda w: w[0])
    per_band: list[list[str]] = [[] for _ in range(8)]
    for word in header_words:
        per_band[band_of(word[0], boundaries)].append(word[4])
    headers = ["".join(parts).replace(" ", "") for parts in per_band]
    expected_joined = [h.replace(" ", "") for h in EXPECTED_HEADERS]
    if headers != expected_joined:
        raise StructuralError(f"欄頭不符預期:{headers}")
    header_texts = {w[4] for w in header_words}
    return boundaries, header_texts


def band_of(x: float, boundaries: list[float]) -> int:
    for index, boundary in enumerate(boundaries):
        if x < boundary:
            return index
    return len(boundaries)


def parse(snapshot: str) -> dict:
    snapshot_dir = RAW_ROOT / snapshot
    pdf_path = find_overflow_pdf(snapshot_dir)
    doc = fitz.open(pdf_path)
    boundaries, header_texts = build_bands(doc)

    # 欄→項次對應由主表推導,不再寫死:換期時項次會重編。
    zones_path = INTERMEDIATE_ROOT / snapshot / "zones.jsonl"
    if not zones_path.exists():
        raise StructuralError(
            "找不到 {}——parse_overflow 依賴 parse_main 的輸出,請先跑 parse_main.py".format(zones_path)
        )
    zones = [json.loads(line) for line in zones_path.read_text("utf-8").splitlines() if line.strip()]
    column_seqs = derive_column_seqs(EXPECTED_HEADERS, zones)

    columns: list[list[list[str]]] = [[] for _ in range(8)]  # 每欄的 (lonRaw, latRaw) 對序列
    stats = {"pages": doc.page_count, "pairsPerColumn": [0] * 8, "skippedHeaderWords": 0}

    for page_index in range(doc.page_count):
        words = doc[page_index].get_text("words")
        data_words = []
        for word in words:
            kind = classify(word[4])
            if kind is None:
                # 已知欄頭字不論 y 位置一律視為 furniture(末頁欄頭 y 會偏移)
                if word[4] in header_texts:
                    stats["skippedHeaderWords"] += 1
                    continue
                raise StructuralError(
                    f"第 {page_index + 1} 頁資料區出現非座標詞 {word[4]!r}(y={word[1]:.1f})"
                )
            data_words.append((word[1], word[0], word[4], kind))  # (y, x, text, kind)

        # 依 (y, x) 排序後成對:每對 = 經度詞 + 同列同欄的緯度詞
        data_words.sort(key=lambda t: (round(t[0], 1), t[1]))
        i = 0
        while i < len(data_words):
            y, x, text, kind = data_words[i]
            if kind not in ("dms_lon", "dec_lon"):
                raise StructuralError(
                    f"第 {page_index + 1} 頁配對錯亂:預期經度詞,得到 {text!r}(y={y:.1f})"
                )
            if i + 1 >= len(data_words):
                raise StructuralError(f"第 {page_index + 1} 頁行尾經度詞 {text!r} 無配對緯度")
            y2, x2, text2, kind2 = data_words[i + 1]
            expected_lat = "dms_lat" if kind == "dms_lon" else "dec_lat"
            if kind2 != expected_lat or abs(y2 - y) > 2:
                raise StructuralError(
                    f"第 {page_index + 1} 頁配對錯亂:{text!r} 後接 {text2!r}(kind={kind2})"
                )
            band = band_of(x, boundaries)
            band2 = band_of(x2, boundaries)
            if band2 != band:
                raise StructuralError(
                    f"第 {page_index + 1} 頁同對座標跨欄:{text!r}@band{band} / {text2!r}@band{band2}"
                )
            lon_raw = text.rstrip(",,")
            lat_raw = text2.rstrip(";;")
            columns[band].append([lon_raw, lat_raw])
            stats["pairsPerColumn"][band] += 1
            i += 2

    doc.close()

    # 環切分
    output = []
    for index, pairs in enumerate(columns):
        if not pairs:
            raise StructuralError(f"第 {index + 1} 欄({EXPECTED_HEADERS[index]})沒有任何座標")
        fmt = "decimal" if DEC_LON_RE.match(pairs[0][0]) else "dms"
        rings: list[list[list[str]]] = []
        ring: list[list[str]] = []
        for pair in pairs:
            ring.append(pair)
            if len(ring) > 1 and pair == ring[0]:
                rings.append(ring)
                ring = []
        forced_close = False
        if ring:
            if len(ring) < 3:
                raise StructuralError(
                    f"第 {index + 1} 欄殘餘 {len(ring)} 點無法成環:{ring}"
                )
            ring.append(list(ring[0]))
            rings.append(ring)
            forced_close = True
        output.append(
            {
                "column": index + 1,
                "header": EXPECTED_HEADERS[index],
                "seqs": column_seqs[index],
                "format": fmt,
                "pairCount": len(pairs),
                "ringSizes": [len(r) for r in rings],
                "forcedClose": forced_close,
                "rings": rings,
            }
        )

    return {"columns": output, "stats": stats, "pdf": pdf_path.name}


def validate(result: dict, expected: dict) -> list[str]:
    report: list[str] = []
    columns = result["columns"]
    total_pairs = sum(c["pairCount"] for c in columns)
    dms_pairs = sum(c["pairCount"] for c in columns if c["format"] == "dms")
    dec_pairs = total_pairs - dms_pairs
    report.append(f"座標對總數 {total_pairs}(DMS {dms_pairs} / 十進位 {dec_pairs})")
    for column in columns:
        report.append(
            f"  欄{column['column']} {column['header']}:{column['pairCount']} 對 "
            f"{column['format']},環 {column['ringSizes']}"
            +("(欄尾強制閉合)" if column["forcedClose"] else "")
        )

    # 實測:第 6 欄(高速公路兩側範圍(中區),涵蓋項次 6–9)有數十個不相連環,
    # 官方檔案未提供環→個別項次的歸屬,故此欄輸出為「聯合幾何」(seqs=[6,7,8,9]),
    # 環數僅記錄與斷言,不強拆。
    for column in columns:
        assert column["ringSizes"], f"欄{column['column']} 沒有任何環"
        if column["column"] != 6:
            assert len(column["seqs"]) == 1

    if "overflowPairTotal" in expected:
        assert total_pairs == expected["overflowPairTotal"], (
            f"座標對總數 {total_pairs},預期 {expected['overflowPairTotal']}"
        )
    if "overflowCol6Rings" in expected:
        assert len(columns[5]["ringSizes"]) == expected["overflowCol6Rings"], (
            f"第 6 欄環數 {len(columns[5]['ringSizes'])},預期 {expected['overflowCol6Rings']}"
        )
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="大場域 PDF 解析(B2)")
    parser.add_argument("--snapshot", default=None)
    args = parser.parse_args()

    snapshot = args.snapshot or pdf_kind.latest_snapshot(RAW_ROOT)
    snapshot_dir = RAW_ROOT / snapshot
    print(f"[1/3] 解析快照 {snapshot} 大場域 PDF")

    expected_path = snapshot_dir / "expected.json"
    expected = json.loads(expected_path.read_text("utf-8")) if expected_path.exists() else {}

    try:
        result = parse(snapshot)
        report = validate(result, expected)
        if snapshot == "2026-06-24_115-1":
            # 回歸斷言:欄對應改由主表推導之後,115-1 的結果必須與已交付版本逐項相同。
            # 這是把寫死的常數從「輸入」翻轉成「輸出的守門員」(docs/MAINTENANCE.md 維護規則 4)。
            assert [c["seqs"] for c in result["columns"]] == COLUMN_SEQS_115_1, (
                "115-1 的欄對應推導結果與已交付版本不同"
            )
    except (StructuralError, AssertionError) as error:
        print(f"[stop] 結構斷言失敗:{error}", file=sys.stderr)
        return 2

    out_dir = INTERMEDIATE_ROOT / snapshot
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "overflow.json"
    out_path.write_text(json.dumps(result["columns"], ensure_ascii=False), "utf-8")

    print(f"[2/3] 驗證報告({result['pdf']},{result['stats']['pages']} 頁):")
    for line in report:
        print("  " + line)
    print(f"[3/3] 輸出:{out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
