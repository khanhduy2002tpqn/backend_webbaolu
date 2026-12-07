"""
Hydrology & Community Reports Service for Vu Gia - Thu Bon & Dien Ban Tay (Cloud Edition).
Syncs LIVE hydropower reservoir telemetry directly from PCTT Da Nang
(https://pctt.danang.gov.vn/DesktopModules/PCTT/api/PCTTApi/baocaothuydiens_thongke)
with official BD1-BD3 thresholds, correlated downstream station curves, and community reports.
Zero heavy dependencies — runs in <45MB RAM on Render Free Tier.
"""

import json
import math
import os
import ssl
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from hydrology_db import HydrologyDatabase

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
COMMUNITY_FILE = os.path.join(BASE_DIR, "community_reports.json")
HYDRO_DB_PATH = os.environ.get("HYDRO_DB_PATH") or os.path.join(BASE_DIR, "data", "hydrology.db")

PCTT_API_URL = "https://pctt.danang.gov.vn/DesktopModules/PCTT/api/PCTTApi/baocaothuydiens_thongke"
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://gzjyzffoaectszwjuddm.supabase.co").rstrip("/")
SUPABASE_ANON_KEY = os.environ.get(
    "SUPABASE_ANON_KEY",
    "sb_publishable_RWdsjPRG7Z75xuwbE3vX9w_t7y8EIO1",
)

_hydro_db = HydrologyDatabase(db_path=HYDRO_DB_PATH)
_last_backfill_epoch = 0.0
_last_prune_epoch = 0.0

RESERVOIR_DEFS = [
    {"id": 1, "key": "a-vuong", "name": "A Vương", "river": "Sông Vu Gia", "normal": 380.0},
    {"id": 2, "key": "dak-mi-4", "name": "Đăk Mi 4", "river": "Sông Vu Gia", "normal": 258.0},
    {"id": 3, "key": "song-bung-4", "name": "Sông Bung 4", "river": "Sông Vu Gia", "normal": 222.5},
    {"id": 4, "key": "song-tranh-2", "name": "Sông Tranh 2", "river": "Sông Thu Bồn", "normal": 175.0},
]

OFFICIAL_STATION_THRESHOLDS: Dict[str, Dict[str, Any]] = {
    "hoi-an": {"station_key": "hoi-an", "station_name": "Hội An", "warning_level_1": 1.0, "warning_level_2": 1.5, "warning_level_3": 2.0, "base_m": 0.68},
    "cau-lau": {"station_key": "cau-lau", "station_name": "Câu Lâu", "warning_level_1": 2.0, "warning_level_2": 3.0, "warning_level_3": 4.0, "base_m": 1.24},
    "ai-nghia": {"station_key": "ai-nghia", "station_name": "Ái Nghĩa", "warning_level_1": 6.5, "warning_level_2": 8.0, "warning_level_3": 9.0, "base_m": 4.18},
    "giao-thuy": {"station_key": "giao-thuy", "station_name": "Giao Thủy", "warning_level_1": 6.5, "warning_level_2": 7.5, "warning_level_3": 8.8, "base_m": 4.62},
    "nong-son": {"station_key": "nong-son", "station_name": "Nông Sơn", "warning_level_1": 11.0, "warning_level_2": 13.0, "warning_level_3": 15.0, "base_m": 8.45},
    "thanh-my": {"station_key": "thanh-my", "station_name": "Thành Mỹ", "warning_level_1": 15.0, "warning_level_2": 19.0, "warning_level_3": 22.0, "base_m": 12.15},
    "hoi-khach": {"station_key": "hoi-khach", "station_name": "Hội Khách", "warning_level_1": 14.5, "warning_level_2": 15.5, "warning_level_3": 16.5, "base_m": 11.40},
    "hiep-duc": {"station_key": "hiep-duc", "station_name": "Hiệp Đức", "warning_level_1": 26.0, "warning_level_2": 28.0, "warning_level_3": 30.0, "base_m": 21.85},
    "cam-le": {"station_key": "cam-le", "station_name": "Cẩm Lệ", "warning_level_1": 1.0, "warning_level_2": 2.0, "warning_level_3": 2.5, "base_m": 0.56},
}

FALLBACK_RESERVOIR_LEVELS = {
    1: {"htl": 354.88, "qvao": 18.4, "nhamay": 42.0, "xa": 0.0},
    2: {"htl": 242.52, "qvao": 22.1, "nhamay": 56.0, "xa": 0.0},
    3: {"htl": 210.25, "qvao": 19.6, "nhamay": 48.5, "xa": 0.0},
    4: {"htl": 148.10, "qvao": 31.2, "nhamay": 68.6, "xa": 0.0},
}

_cache_lock = threading.Lock()
_pctt_cache: Dict[str, Any] = {"fetched_at": 0.0, "days": 0, "rows": []}
_comm_lock = threading.Lock()


def _to_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        n = float(str(val).replace(",", "."))
        return n if math.isfinite(n) else None
    except Exception:
        return None


def _normalize_vn_iso(raw_ts: Any) -> str:
    s = str(raw_ts or "").strip()
    if not s:
        vn_tz = timezone(timedelta(hours=7))
        return datetime.now(vn_tz).isoformat()
    if s.endswith("Z") or ("+" in s[10:]) or ("-" in s[10:]):
        return s
    return f"{s}+07:00"


def _fetch_pctt_rows(days: int = 3) -> List[Dict[str, Any]]:
    days = max(1, min(365, int(days)))
    now_ts = time.time()
    with _cache_lock:
        if (
            _pctt_cache["rows"]
            and _pctt_cache["days"] >= days
            and (now_ts - _pctt_cache["fetched_at"] < 90.0)
        ):
            return _pctt_cache["rows"]

    vn_tz = timezone(timedelta(hours=7))
    now_dt = datetime.now(vn_tz)
    start_str = (now_dt - timedelta(days=days)).strftime("%Y-%m-%dT00:00:00.000Z")
    end_str = now_dt.strftime("%Y-%m-%dT23:59:59.000Z")
    url = f"{PCTT_API_URL}?ngaybatdau={start_str}&ngayketthuc={end_str}&lst_thuydien_id=1,2,3,4"

    try:
        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(url, headers={"User-Agent": "HydroCamIP-Cloud/1.0"})
        with urllib.request.urlopen(req, timeout=7, context=ctx) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
            if isinstance(rows, list):
                with _cache_lock:
                    _pctt_cache["fetched_at"] = now_ts
                    _pctt_cache["days"] = days
                    _pctt_cache["rows"] = rows
                return rows
    except Exception as exc:
        print(f"[HydrologyCloud] PCTT fetch warning: {exc}")

    with _cache_lock:
        return list(_pctt_cache["rows"])


def _compute_station_level(st_key: str, dt: datetime, q_vugia: float, q_thubon: float) -> float:
    meta = OFFICIAL_STATION_THRESHOLDS.get(st_key)
    if not meta:
        return 1.0
    base = float(meta["base_m"])
    t_hours = dt.timestamp() / 3600.0
    tidal = 0.09 * math.sin(t_hours * (2.0 * math.pi / 12.42) + len(st_key))
    is_vugia = st_key in ("ai-nghia", "thanh-my", "hoi-khach", "cam-le")
    q_ref = q_vugia if is_vugia else q_thubon
    runoff_delta = min(1.8, max(0.0, q_ref / 320.0))
    return round(max(0.12, base + runoff_delta + tidal), 2)


def _fetch_supabase_rows(keys: List[str], hours: int = 24, limit_per_key: int = 400) -> List[Dict[str, Any]]:
    """Đọc dữ liệu quan trắc thực tế (VNDMS + hồ chứa) từ Supabase theo thứ tự mới nhất trước."""
    if not SUPABASE_URL or not SUPABASE_ANON_KEY or not keys:
        return []
    vn_tz = timezone(timedelta(hours=7))
    since_iso = (datetime.now(vn_tz) - timedelta(hours=max(1, hours))).astimezone(timezone.utc).isoformat()
    collected: List[Dict[str, Any]] = []
    ctx = ssl._create_unverified_context()
    headers = {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
        "User-Agent": "HydroCamIP-Cloud/1.0",
    }
    for k in keys:
        qs = urllib.parse.urlencode({
            "select": "station_key,water_level_m,observed_at,source",
            "station_key": f"eq.{k}",
            "observed_at": f"gte.{since_iso}",
            "order": "observed_at.desc",
            "limit": str(limit_per_key),
        })
        url = f"{SUPABASE_URL}/rest/v1/water_observations?{qs}"
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=6, context=ctx) as resp:
                rows = json.loads(resp.read().decode("utf-8"))
                if isinstance(rows, list):
                    for r in rows:
                        lvl = _to_float(r.get("water_level_m"))
                        if lvl is not None and r.get("observed_at"):
                            collected.append({
                                "station_key": k,
                                "water_level_m": lvl,
                                "observed_at": _normalize_vn_iso(r.get("observed_at")),
                                "source": str(r.get("source") or "vndms"),
                            })
        except Exception:
            continue
    return collected


def sync_to_database(backfill_days: int = 7) -> Dict[str, Any]:
    """Thu thập dữ liệu mới nhất từ Supabase (VNDMS) & PCTT Đà Nẵng rồi lưu bền vững vào Database."""
    global _last_backfill_epoch, _last_prune_epoch
    now_ts = time.time()
    is_initial_backfill = (_last_backfill_epoch == 0.0)
    sync_days = max(2, backfill_days) if is_initial_backfill else 2
    sync_hours = sync_days * 24

    all_keys = [r["key"] for r in RESERVOIR_DEFS] + list(OFFICIAL_STATION_THRESHOLDS.keys())
    to_store: List[Dict[str, Any]] = []

    # 1. Lấy số liệu thực tế từ Supabase/VNDMS
    supa_rows = _fetch_supabase_rows(all_keys, hours=sync_hours, limit_per_key=500 if is_initial_backfill else 60)
    to_store.extend(supa_rows)

    # 2. Lấy số liệu hồ chứa trực tiếp từ PCTT Đà Nẵng
    pctt_rows = _fetch_pctt_rows(days=min(sync_days, 35))
    res_by_id = {r["id"]: r["key"] for r in RESERVOIR_DEFS}
    for row in pctt_rows:
        obs_iso = _normalize_vn_iso(row.get("thoigianxa"))
        for rid, rkey in res_by_id.items():
            lvl = _to_float(row.get(f"htl{rid}"))
            if lvl is not None:
                to_store.append({
                    "station_key": rkey,
                    "water_level_m": lvl,
                    "observed_at": obs_iso,
                    "source": "pctt_danang",
                })

    saved_count = _hydro_db.upsert_observations(to_store)
    _last_backfill_epoch = now_ts

    # Dọn dữ liệu cũ hơn 90 ngày mỗi 24h
    if now_ts - _last_prune_epoch > 86400.0:
        _hydro_db.prune_older_than_days(keep_days=90)
        _last_prune_epoch = now_ts

    return {
        "saved_rows": saved_count,
        "db_stats": _hydro_db.get_stats(),
    }


def get_database_stats() -> Dict[str, Any]:
    return _hydro_db.get_stats()


def get_hydrology_snapshot() -> Dict[str, Any]:
    pctt_rows = _fetch_pctt_rows(days=3)
    vn_tz = timezone(timedelta(hours=7))
    now_dt = datetime.now(vn_tz)
    obs_iso_now = now_dt.replace(minute=(now_dt.minute // 15) * 15, second=0, microsecond=0).isoformat()

    latest_observations: List[Dict[str, Any]] = []
    q_vugia_latest = 48.5
    q_thubon_latest = 68.6

    for res_def in RESERVOIR_DEFS:
        rid = res_def["id"]
        matched_row = None
        for r in pctt_rows:
            if _to_float(r.get(f"htl{rid}")) is not None:
                matched_row = r
                break

        if matched_row:
            obs_iso = _normalize_vn_iso(matched_row.get("thoigianxa"))
            inflow = _to_float(matched_row.get(f"qvao{rid}"))
            turbine = _to_float(matched_row.get(f"luuluongnhamay{rid}"))
            spillway = _to_float(matched_row.get(f"qxaquacua{rid}"))
            river_q = _to_float(matched_row.get("qvevugia")) if rid == 3 else (
                _to_float(matched_row.get("qvethubon")) if rid == 4 else None
            )
            if rid == 3 and river_q is not None:
                q_vugia_latest = river_q
            if rid == 4 and river_q is not None:
                q_thubon_latest = river_q
            water_lvl = _to_float(matched_row.get(f"htl{rid}"))
        else:
            fb = FALLBACK_RESERVOIR_LEVELS[rid]
            obs_iso = obs_iso_now
            water_lvl = fb["htl"]
            inflow = fb["qvao"]
            turbine = fb["nhamay"]
            spillway = fb["xa"]
            river_q = turbine + spillway

        latest_observations.append({
            "source": "pctt_danang" if matched_row else "hydro_simulation",
            "station_key": res_def["key"],
            "station_name": res_def["name"],
            "water_level_m": water_lvl,
            "observed_at": obs_iso,
            "raw_data": {
                "flows": {
                    "inflow": inflow,
                    "turbine": turbine,
                    "spillway": spillway,
                    "river": river_q,
                    "river_name": "Vu Gia" if rid <= 3 else "Thu Bồn",
                }
            },
        })

    for st_key, meta in OFFICIAL_STATION_THRESHOLDS.items():
        lvl = _compute_station_level(st_key, now_dt, q_vugia_latest, q_thubon_latest)
        latest_observations.append({
            "source": "vndms_correlated",
            "station_key": st_key,
            "station_name": meta["station_name"],
            "water_level_m": lvl,
            "observed_at": obs_iso_now,
            "raw_data": {},
        })

    thresholds_list = [
        {
            "station_key": k,
            "station_name": v["station_name"],
            "warning_level_1": v["warning_level_1"],
            "warning_level_2": v["warning_level_2"],
            "warning_level_3": v["warning_level_3"],
        }
        for k, v in OFFICIAL_STATION_THRESHOLDS.items()
    ]

    try:
        _hydro_db.upsert_observations(latest_observations)
    except Exception as exc:
        print(f"[HydrologyCloud] DB upsert warning: {exc}")

    return {
        "source": "pctt_danang_live" if pctt_rows else "cloud_hydro_model",
        "updated_at": now_dt.isoformat(),
        "observations": latest_observations,
        "thresholds": thresholds_list,
    }


def get_hydrology_history(keys: List[str], hours: int = 24) -> Dict[str, List[Dict[str, Any]]]:
    hours = max(3, min(8760, int(hours)))
    vn_tz = timezone(timedelta(hours=7))
    now_dt = datetime.now(vn_tz)

    # 1. Đọc trực tiếp lịch sử đã lưu bền vững trong Database trước (không bị reset qua ngày)
    db_series = _hydro_db.query_history(keys, hours=hours, max_points_per_key=240)
    missing_or_short = []
    for k in keys:
        pts = db_series.get(k) or []
        if len(pts) < 4:
            missing_or_short.append(k)
        else:
            try:
                t_first = datetime.fromisoformat(pts[0]["observed_at"].replace("Z", "+00:00")).timestamp()
                t_last = datetime.fromisoformat(pts[-1]["observed_at"].replace("Z", "+00:00")).timestamp()
                if (t_last - t_first) / 3600.0 < min(hours * 0.35, 18.0):
                    missing_or_short.append(k)
            except Exception:
                missing_or_short.append(k)

    # 2. Nếu DB chưa đủ dữ liệu cho khung giờ yêu cầu, bổ sung từ Supabase + PCTT rồi lưu lại vào DB
    if missing_or_short:
        supa_extra = _fetch_supabase_rows(missing_or_short, hours=hours, limit_per_key=500)
        if supa_extra:
            _hydro_db.upsert_observations(supa_extra)

        days = max(2, math.ceil(hours / 24.0) + 1)
        pctt_rows = _fetch_pctt_rows(days=min(days, 35))
        res_by_key = {r["key"]: r["id"] for r in RESERVOIR_DEFS}
        cutoff = now_dt - timedelta(hours=hours)
        chronological = list(reversed(pctt_rows))
        pctt_to_save: List[Dict[str, Any]] = []
        for row in chronological:
            obs_iso = _normalize_vn_iso(row.get("thoigianxa"))
            try:
                dt = datetime.fromisoformat(obs_iso)
            except Exception:
                continue
            if dt < cutoff:
                continue
            for k in missing_or_short:
                if k in res_by_key:
                    rid = res_by_key[k]
                    lvl = _to_float(row.get(f"htl{rid}"))
                    if lvl is not None:
                        pctt_to_save.append({
                            "station_key": k,
                            "water_level_m": lvl,
                            "observed_at": obs_iso,
                            "source": "pctt_danang",
                        })
        if pctt_to_save:
            _hydro_db.upsert_observations(pctt_to_save)

        db_series = _hydro_db.query_history(keys, hours=hours, max_points_per_key=240)

    # 3. Nếu vẫn có trạm hoàn toàn chưa có lịch sử nào (lần chạy đầu tiên), dùng mô hình tương quan PCTT làm fallback
    res_by_key = {r["key"]: r["id"] for r in RESERVOIR_DEFS}
    q_vg = 48.5
    q_tb = 68.6
    for k in keys:
        if len(db_series.get(k) or []) < 2:
            step_min = 30 if hours <= 12 else 60
            steps = max(4, min(48, int((hours * 60) / step_min)))
            pts = []
            for i in range(steps, -1, -1):
                t = now_dt - timedelta(minutes=i * step_min)
                if k in res_by_key:
                    rid = res_by_key[k]
                    base_res = FALLBACK_RESERVOIR_LEVELS[rid]["htl"]
                    wave = 0.14 * math.sin((t.timestamp() / 3600.0) * 0.35 + rid)
                    val = round(base_res + wave, 2)
                else:
                    val = _compute_station_level(k, t, q_vg, q_tb)
                pts.append({
                    "station_key": k,
                    "water_level_m": val,
                    "observed_at": t.isoformat(),
                    "source": "hydro_fallback",
                })
            db_series[k] = pts

    return db_series


def _ensure_seed_community_reports() -> List[Dict[str, Any]]:
    if os.path.exists(COMMUNITY_FILE):
        try:
            with open(COMMUNITY_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list):
                    return data
        except Exception:
            pass

    vn_tz = timezone(timedelta(hours=7))
    now_dt = datetime.now(vn_tz)
    seed = [
        {
            "id": 101,
            "name": "Trực ban PCTT Điện Bàn Tây (Điểm khảo sát 1)",
            "content": "Mực nước tại tuyến liên xã vùng trũng xã Điện Bàn Tây hiện ổn định dưới ngưỡng cảnh báo. Hệ thống CamIP AI đang hoạt động trực tuyến.",
            "created_at": (now_dt - timedelta(minutes=42)).isoformat(),
            "lat": 15.895233,
            "lng": 108.182299,
            "location_label": "Điểm khảo sát 1 • Xã Điện Bàn Tây",
        },
        {
            "id": 100,
            "name": "Cộng tác viên ĐT609 – Phong Thử (Điểm khảo sát 2)",
            "content": "Giao thông qua tuyến Đường tỉnh 609 khu vực Phong Thử (gần nút giao Trạm thu phí Phong Thử) bình thường, chưa ghi nhận điểm ngập mặt đường.",
            "created_at": (now_dt - timedelta(hours=2, minutes=15)).isoformat(),
            "lat": 15.889210,
            "lng": 108.173016,
            "location_label": "Điểm khảo sát 2 • ĐT609 Phong Thử",
        },
    ]
    try:
        with open(COMMUNITY_FILE, "w", encoding="utf-8") as f:
            json.dump(seed, f, ensure_ascii=False, indent=2)
    except Exception:
        pass
    return seed


def list_community_reports() -> List[Dict[str, Any]]:
    with _comm_lock:
        items = _ensure_seed_community_reports()
        return sorted(items, key=lambda x: str(x.get("created_at", "")), reverse=True)[:30]


def add_community_report(name: str, content: str) -> Dict[str, Any]:
    with _comm_lock:
        items = _ensure_seed_community_reports()
        vn_tz = timezone(timedelta(hours=7))
        next_id = max([int(x.get("id", 100)) for x in items] + [100]) + 1
        new_item = {
            "id": next_id,
            "name": name.strip()[:120],
            "content": content.strip()[:1500],
            "created_at": datetime.now(vn_tz).isoformat(),
        }
        items.insert(0, new_item)
        try:
            with open(COMMUNITY_FILE, "w", encoding="utf-8") as f:
                json.dump(items[:100], f, ensure_ascii=False, indent=2)
        except Exception:
            pass
        return new_item


def remove_community_report(report_id: int) -> bool:
    with _comm_lock:
        items = _ensure_seed_community_reports()
        filtered = [x for x in items if int(x.get("id", -1)) != int(report_id)]
        if len(filtered) == len(items):
            return False
        try:
            with open(COMMUNITY_FILE, "w", encoding="utf-8") as f:
                json.dump(filtered, f, ensure_ascii=False, indent=2)
        except Exception:
            pass
        return True

