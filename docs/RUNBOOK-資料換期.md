# RUNBOOK:官方資料換期當天要做的事

**這份文件的讀者是專案負責人本人,不是工程師。** 每一步都是「複製指令 → 看輸出 → 對照『應該看到』」。
**看到不一樣的東西就停**,把整段輸出貼給 AI session 處理,不要自己猜、不要為了讓它綠燈而改斷言。

所有指令在 **Git Bash** 執行(不是 PowerShell——PowerShell 5.1 不支援 `&&`)。
`<專案根目錄>` 請換成這份專案在你電腦上的實際完整路徑，不要照抄舊機器路徑。
先依 [維護手冊](MAINTENANCE.md) 建立 Python 3.11 虛擬環境；此手冊保留 Git Bash 語法，勿直接貼入 PowerShell。

---

## 0. 先確認需不需要動

```bash
cd "<專案根目錄>/pipeline" && PYTHONIOENCODING=utf-8 .venv/Scripts/python check_freshness.py --all
```

| 結論那一行 | 意思 | 下一步 |
|---|---|---|
| `結論:本地資料為最新。` | 不用動 | 結束 |
| `結論:有資料需要更新(見上)。` | 往上看哪一項是 `[!]` | 市府公告 → 第 1 節;民航局 → 第 2 節;界線 → 第 3 節;法規 → 第 4 節 |
| `結論:無法判定,需人工確認(見上)。` | 官網改版或網路問題 | 把輸出貼給 AI session |

---

## 1. 市府公告更新

### 1.1 下載

```bash
cd "<專案根目錄>/pipeline" && PYTHONIOENCODING=utf-8 .venv/Scripts/python fetch.py
```

**應該看到**:`[3/4] <版次>(完整公告|增修公告),發布 …、生效 …、公告場域數 …`,以及新的快照目錄名 `YYYY-MM-DD_NNN-N`。

**記下兩件事**:(a) 它印的是「完整公告」還是「增修公告」;(b) 快照目錄名。下面兩條路徑不一樣。

### 1.2A 增修公告(比較常見,只有幾處異動)

```bash
PYTHONIOENCODING=utf-8 .venv/Scripts/python parse_delta.py
PYTHONIOENCODING=utf-8 .venv/Scripts/python merge.py
```

**應該看到**:`merge.py` 印「異動:新增 N / 修正 N / 刪除 N」,而且加起來要跟 `fetch.py` 印的「公告場域數」對得上(例如 1150724 是「共 4 處」= 2 新增 + 2 修正)。對不上就停。

### 1.2B 完整公告(大約每半年一次,全部 5xx 處重列)

**先演練**,用上一期的資料假裝是新的,大約一分鐘:

```bash
PYTHONIOENCODING=utf-8 .venv/Scripts/python rehearse_reissue.py
```

**應該看到**:最後一行 `演練通過:整條完整重新公告鏈在新快照名稱下可跑。`
沒有看到就停,貼給 AI session。演練不會動到任何交付檔,失敗也不會留下垃圾。

演練過了再對新快照跑:

```bash
PYTHONIOENCODING=utf-8 .venv/Scripts/python parse_main.py --snapshot <快照目錄名>
PYTHONIOENCODING=utf-8 .venv/Scripts/python parse_overflow.py --snapshot <快照目錄名>
PYTHONIOENCODING=utf-8 .venv/Scripts/python assemble.py --snapshot <快照目錄名>
```

這三支都可能因為「新公告的格式跟上一期不一樣」而停下來,印 `[stop] 結構斷言失敗:…`。
**那是刻意的**——寧可停,也不要用錯的解析結果上線。常見兩種:

- `parse_overflow.py` 印**欄頭不符預期**:座標點過多表的欄變了。把它印出來的欄頭清單貼給 AI session,要更新 `parse_overflow.py` 的 `EXPECTED_HEADERS`。
- `parse_overflow.py` 印**未被任何欄認領**或**找不到對應的 external 場域**:表的欄數與主表的外部參照場域對不起來。這是換期最容易出事的地方,一定要貼給 AI session,不要自己調。
- `parse_main.py` 印**內嵌座標對 N,預期 M**:新快照沒有 `expected.json`,或數字要重新確認。貼給 AI session。

### 1.3 兩條路徑共同的收尾

```bash
PYTHONIOENCODING=utf-8 .venv/Scripts/python validate.py --snapshot <快照目錄名>
PYTHONIOENCODING=utf-8 .venv/Scripts/python simplify.py
PYTHONIOENCODING=utf-8 .venv/Scripts/python crosscheck.py
```

**應該看到**:`validate` 最後印 `全部硬斷言通過`;`simplify` 印交付檔大小且在預算內;`crosscheck` 印命中數並正常結束。

`crosscheck` 若列出**新的歧異**:**不要**把它加進 `ACKNOWLEDGED_MISMATCHES` 讓它綠燈。
那份清單裡每一筆都是查證過的官方不一致(目前只有中73)。新的歧異要先回頭核對 PDF,貼給 AI session。

---

## 2. 民航局圖資更新(建議每月)

```bash
cd "<專案根目錄>/pipeline"
PYTHONIOENCODING=utf-8 .venv/Scripts/python fetch_caa.py
PYTHONIOENCODING=utf-8 .venv/Scripts/python assemble_caa.py
PYTHONIOENCODING=utf-8 .venv/Scripts/python crosscheck.py
```

**應該看到**:`assemble_caa` 印「保留 N 筆」。2026-09 是 **4 筆**(清泉崗紅區、清泉崗 200 呎黃區、中國醫藥大學五權院區直昇機場、童綜合醫院直昇機場)。多了或少了都要看一眼是什麼,不要當作理所當然。

`fetch_caa.py` 會自動清掉第 4 份以前的原始快照檔(每份 3 MB),只留 `source.json` 當紀錄。

---

## 3. 行政區界線更新(很少發生)

`check_freshness --all` 報「內政部已釋出新版界線」時:

```bash
cd "<專案根目錄>/pipeline"
PYTHONIOENCODING=utf-8 .venv/Scripts/python fetch_districts.py
PYTHONIOENCODING=utf-8 .venv/Scripts/python simplify_districts.py
```

然後**重跑第 1.2 節對應路徑的 assemble 或 merge**(場域的行政區歸屬要重算),
再更新 `pipeline/data/reference-sources.json` 的 `moiDistricts.expected` 與 `lastVerifiedAt`。

---

## 4. 法規修正(很少發生)

`check_freshness --all` 報「法規已修正」時:**這不是 pipeline 的事,是內容的事**。
站上的法規懶人包與風險引擎門檻(250g 註冊、2kg 操作證、400 呎高度)可能要跟著改。
貼給 AI session,並更新 `pipeline/data/reference-sources.json` 的 `droneRegulation.expected` 與 `lastVerifiedAt`。

---

## 5. 上線(每次資料變動後都要)

```bash
cd "<專案根目錄>/app" && npm run deploy && npm run deploy:verify
```

**應該看到**:七道關卡全 PASS → `Deployment complete` → `deploy:verify` 全部 PASS、最後一行 `部署驗證全部通過`。

`npm run deploy` 在關卡失敗時**不會上傳**,那是設計。看是哪一關失敗,貼給 AI session。

---

## 6. 記錄

```bash
cd "<專案根目錄>" && git add -A && git commit -m "data: 更新至 <版次>(<日期>生效,<N> 處)"
```

commit 前會自動跑約 20 秒的型別與 lint。

然後把 `docs/ROADMAP.md` 第 2 節「資料現況」表的版本欄改成新的——**那張表是下一個接手的人唯一會信的東西**。

---

## 附:三件永遠不要做的事

1. **不要為了讓斷言通過而改預期值。** 斷言停下來是它在做事。唯一能改預期值的情況是「預期值本身被證明是錯的」,而且證據要寫進 commit。
2. **不要把新的 crosscheck 歧異加進 `ACKNOWLEDGED_MISMATCHES`。** 那等於把「兩個官方來源不一致」這件事藏起來。
3. **不要在關卡沒過的情況下部署。** `npm run deploy` 已經擋住了,不要用 `deploy:only` 繞過。
