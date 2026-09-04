# -*- coding: utf-8 -*-
"""座標與幾何共用工具。

集中三件原本散落在各腳本裡、換期時最容易出錯的事:

1. 官方度分秒緊湊格式與十進位度的互轉(1204002.64 等於 120 度 40 分 02.64 秒)。
2. 圓形加半徑公尺轉為多邊形環。1150724 公告開始出現這種幾何,
   舊的 full-reissue 主表只有逐點座標,沒有這個概念。
3. 時間及其他管理事項原文轉為程式判讀分類。

大地測量一律用 WGS84 橢球上的 Vincenty 公式,不用球面近似:
5 公里半徑下球面近似與橢球的差可達十餘公尺,而官方公告的半徑
(250 公尺 / 5000 公尺)是有法律意義的數字,不該被近似誤差吃掉。
"""

from __future__ import annotations

import math
import re

# WGS84
WGS84_A = 6378137.0
WGS84_F = 1 / 298.257223563
WGS84_B = WGS84_A * (1 - WGS84_F)

DMS_LON_RE = re.compile(r"^(1[12]\d)(\d{2})(\d{2}(?:\.\d+)?)$")
DMS_LAT_RE = re.compile(r"^(2[34])(\d{2})(\d{2}(?:\.\d+)?)$")
FEET_RE = re.compile(r"(\d+)\s*(?:英)?呎")
RADIUS_RE = re.compile(r"(\d+(?:\.\d+)?)\s*公\s*尺")

PROHIBITED_TEXT = "本區禁止遙控無人機飛航活動。"

# 官方資料含秒數恰為 60 的進位殘留,正規化時計數以便稽核
DMS_CARRY_STATS: dict = {"count": 0, "tokens": []}


class GeoError(RuntimeError):
    pass


# ---------------------------------------------------------------- 度分秒

def dms_to_decimal(token: str, is_lon: bool) -> float:
    match = (DMS_LON_RE if is_lon else DMS_LAT_RE).match(token)
    if not match:
        raise GeoError(f"DMS token 格式不符:{token!r}(is_lon={is_lon})")
    degrees, minutes, seconds = match.groups()
    degrees_value = int(degrees)
    minutes_value = int(minutes)
    seconds_value = float(seconds)
    # 官方資料含秒數恰為 60 的進位殘留(115-1 全集實測 6 個 token,無 60.x 小數)
    if seconds_value == 60:
        seconds_value = 0
        minutes_value += 1
        DMS_CARRY_STATS["count"] += 1
        DMS_CARRY_STATS["tokens"].append(token)
    if minutes_value == 60:
        minutes_value = 0
        degrees_value += 1
    if minutes_value >= 60 or seconds_value >= 60:
        raise GeoError(f"DMS 分/秒超界:{token!r}")
    return round(degrees_value + minutes_value / 60 + seconds_value / 3600, 7)


def pair_to_lonlat(pair) -> tuple[float, float]:
    """經緯度字串對轉 (lon, lat)。自動判別十進位度或 DMS 緊湊格式。"""
    lon_raw, lat_raw = pair
    if "." in str(lon_raw) and float(lon_raw) < 180:  # 十進位度
        return round(float(lon_raw), 7), round(float(lat_raw), 7)
    return dms_to_decimal(str(lon_raw), True), dms_to_decimal(str(lat_raw), False)


# ------------------------------------------------------- Vincenty(WGS84)

def vincenty_direct(lat_deg: float, lon_deg: float, bearing_deg: float, distance_m: float) -> tuple[float, float]:
    """自 (lat, lon) 沿方位角前進 distance_m,回傳 (lon, lat)。WGS84 橢球。"""
    a, b, f = WGS84_A, WGS84_B, WGS84_F
    phi1 = math.radians(lat_deg)
    alpha1 = math.radians(bearing_deg)
    tan_u1 = (1 - f) * math.tan(phi1)
    cos_u1 = 1 / math.sqrt(1 + tan_u1 * tan_u1)
    sin_u1 = tan_u1 * cos_u1
    sigma1 = math.atan2(tan_u1, math.cos(alpha1))
    sin_alpha = cos_u1 * math.sin(alpha1)
    cos_sq_alpha = 1 - sin_alpha * sin_alpha
    u_sq = cos_sq_alpha * (a * a - b * b) / (b * b)
    cap_a = 1 + u_sq / 16384 * (4096 + u_sq * (-768 + u_sq * (320 - 175 * u_sq)))
    cap_b = u_sq / 1024 * (256 + u_sq * (-128 + u_sq * (74 - 47 * u_sq)))

    sigma = distance_m / (b * cap_a)
    for _ in range(200):
        cos2_sigma_m = math.cos(2 * sigma1 + sigma)
        sin_sigma, cos_sigma = math.sin(sigma), math.cos(sigma)
        delta_sigma = cap_b * sin_sigma * (
            cos2_sigma_m
            + cap_b / 4 * (
                cos_sigma * (-1 + 2 * cos2_sigma_m ** 2)
                - cap_b / 6 * cos2_sigma_m * (-3 + 4 * sin_sigma ** 2) * (-3 + 4 * cos2_sigma_m ** 2)
            )
        )
        sigma_new = distance_m / (b * cap_a) + delta_sigma
        if abs(sigma_new - sigma) < 1e-12:
            sigma = sigma_new
            break
        sigma = sigma_new

    cos2_sigma_m = math.cos(2 * sigma1 + sigma)
    sin_sigma, cos_sigma = math.sin(sigma), math.cos(sigma)
    tmp = sin_u1 * sin_sigma - cos_u1 * cos_sigma * math.cos(alpha1)
    phi2 = math.atan2(
        sin_u1 * cos_sigma + cos_u1 * sin_sigma * math.cos(alpha1),
        (1 - f) * math.sqrt(sin_alpha ** 2 + tmp ** 2),
    )
    lambda_ = math.atan2(
        sin_sigma * math.sin(alpha1),
        cos_u1 * cos_sigma - sin_u1 * sin_sigma * math.cos(alpha1),
    )
    cap_c = f / 16 * cos_sq_alpha * (4 + f * (4 - 3 * cos_sq_alpha))
    cap_l = lambda_ - (1 - cap_c) * f * sin_alpha * (
        sigma + cap_c * sin_sigma * (
            cos2_sigma_m + cap_c * cos_sigma * (-1 + 2 * cos2_sigma_m ** 2)
        )
    )
    return math.degrees(math.radians(lon_deg) + cap_l), math.degrees(phi2)


def vincenty_distance_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    """兩點間 WGS84 橢球面距離(公尺)。不收斂時拋錯,不回退近似值。"""
    a, b, f = WGS84_A, WGS84_B, WGS84_F
    cap_l = math.radians(lon2 - lon1)
    u1 = math.atan((1 - f) * math.tan(math.radians(lat1)))
    u2 = math.atan((1 - f) * math.tan(math.radians(lat2)))
    sin_u1, cos_u1 = math.sin(u1), math.cos(u1)
    sin_u2, cos_u2 = math.sin(u2), math.cos(u2)

    sin_sigma = cos_sigma = sigma = cos_sq_alpha = cos2_sigma_m = 0.0
    lambda_ = cap_l
    for _ in range(200):
        sin_lambda, cos_lambda = math.sin(lambda_), math.cos(lambda_)
        sin_sigma = math.sqrt(
            (cos_u2 * sin_lambda) ** 2
            + (cos_u1 * sin_u2 - sin_u1 * cos_u2 * cos_lambda) ** 2
        )
        if sin_sigma == 0:
            return 0.0  # 重合點
        cos_sigma = sin_u1 * sin_u2 + cos_u1 * cos_u2 * cos_lambda
        sigma = math.atan2(sin_sigma, cos_sigma)
        sin_alpha = cos_u1 * cos_u2 * sin_lambda / sin_sigma
        cos_sq_alpha = 1 - sin_alpha ** 2
        cos2_sigma_m = 0.0 if cos_sq_alpha == 0 else cos_sigma - 2 * sin_u1 * sin_u2 / cos_sq_alpha
        cap_c = f / 16 * cos_sq_alpha * (4 + f * (4 - 3 * cos_sq_alpha))
        lambda_prev = lambda_
        lambda_ = cap_l + (1 - cap_c) * f * sin_alpha * (
            sigma + cap_c * sin_sigma * (
                cos2_sigma_m + cap_c * cos_sigma * (-1 + 2 * cos2_sigma_m ** 2)
            )
        )
        if abs(lambda_ - lambda_prev) < 1e-12:
            break
    else:
        raise GeoError("Vincenty inverse 未收斂")

    u_sq = cos_sq_alpha * (a * a - b * b) / (b * b)
    cap_a = 1 + u_sq / 16384 * (4096 + u_sq * (-768 + u_sq * (320 - 175 * u_sq)))
    cap_b = u_sq / 1024 * (256 + u_sq * (-128 + u_sq * (74 - 47 * u_sq)))
    delta_sigma = cap_b * sin_sigma * (
        cos2_sigma_m
        + cap_b / 4 * (
            cos_sigma * (-1 + 2 * cos2_sigma_m ** 2)
            - cap_b / 6 * cos2_sigma_m * (-3 + 4 * sin_sigma ** 2) * (-3 + 4 * cos2_sigma_m ** 2)
        )
    )
    return b * cap_a * (sigma - delta_sigma)


# ------------------------------------------------------------------ 圓形

CIRCLE_SEGMENTS = 64


def circle_ring(lon: float, lat: float, radius_m: float, segments: int = CIRCLE_SEGMENTS):
    """圓心加半徑(公尺)轉為閉合環,共 segments+1 點。

    起點在正南方、逆時針,與 115-1 官方主表既有圓環的排列一致,
    方便與歷史資料目視對照。
    """
    if radius_m <= 0:
        raise GeoError(f"半徑必須為正數,得到 {radius_m}")
    ring = []
    for index in range(segments):
        bearing = (180.0 - (360.0 * index / segments)) % 360.0  # 正南起,逆時針
        ring.append([round(v, 7) for v in vincenty_direct(lat, lon, bearing, radius_m)])
    ring.append(list(ring[0]))
    return ring


def parse_radius_m(text) -> float | None:
    """5000公尺 / 250 公尺 轉為 5000.0 / 250.0;抓不到回 None。"""
    if not text:
        return None
    match = RADIUS_RE.search(str(text).replace("\n", ""))
    return float(match.group(1)) if match else None


# ---------------------------------------------------------- 管理事項分類

def classify_restriction(text: str) -> str:
    """時間及其他管理事項原文轉為分類。UI 呈現一律以原文為準,此欄僅供上色與篩選。

    event-restricted 是 1150724 公告新增的型態:平時不禁,只在主管機關公告之
    演習期間或重大事件後才禁止。把它併入 prohibited 會重蹈 115-1 把 5 公里
    緩衝圈標成絕對禁飛的錯誤(見 VERIFICATION.md)。
    """
    if not text:
        return "other"
    if "演習期間" in text or "重大事件" in text:
        return "event-restricted"
    if text == PROHIBITED_TEXT:
        return "prohibited"
    if text.startswith("<有條件開放>"):
        return "conditional"
    if "呎以上禁止" in text:
        return "altitude"
    if "本區禁止遙控無人機飛航活動" in text:
        return "prohibited"
    return "other"


def altitude_limit_ft(text: str) -> int | None:
    match = FEET_RE.search(text or "")
    return int(match.group(1)) if match else None


# ------------------------------------------------------------ 交付說明文字

COVERAGE_NOTE_TEMPLATE = (
    "僅含臺中市政府公告之禁止或限制區域({count} 處);"
    "不含民航局管轄之禁航區、限航區及機場/飛行場四周範圍"
    "(該部分另由 caa-airspace.geojson 提供,來源為民航局 dronegis ArcGIS 服務)。"
    "本資料自官方 PDF 解析產出,非官方核准圖資,實際飛行前請查詢官方系統。"
)


def build_coverage_note(count: int) -> str:
    return COVERAGE_NOTE_TEMPLATE.format(count=count)
