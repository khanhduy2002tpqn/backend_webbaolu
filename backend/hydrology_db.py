"""
Persistent Hydrology Time-Series Database (SQLite + optional PostgreSQL).
- Mặc định lưu trực tiếp vào SQLite (WAL mode) để giữ lịch sử mực nước xuyên suốt nhiều ngày/tháng,
  không bị mất hay reset khi qua ngày hoặc khởi động lại server.
- Nếu có biến môi trường DATABASE_URL (PostgreSQL: Render Postgres / Neon / Supabase Postgres)
  và thư viện psycopg/psycopg2 được cài đặt, hệ thống tự động dùng PostgreSQL để bền vững trên Cloud.
"""

import json
import os
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional, Tuple

VN_TZ = timezone(timedelta(hours=7))


def _normalize_iso_utc(raw_ts: Any) -> Tuple[str, int]:
    """Chuẩn hóa timestamp về (ISO-8601 +07:00, epoch_seconds) để sắp xếp & truy vấn chính xác."""
    s = str(raw_ts or "").strip()
    dt: Optional[datetime] = None
    if s:
        try:
            iso = s.replace("Z", "+00:00")
            dt = datetime.fromisoformat(iso)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=VN_TZ)
        except Exception:
            dt = None
    if dt is None:
        dt = datetime.now(VN_TZ)
    dt_vn = dt.astimezone(VN_TZ)
    return dt_vn.isoformat(), int(dt_vn.timestamp())


class HydrologyDatabase:
    def __init__(self, db_path: str, database_url: Optional[str] = None):
        self.db_path = db_path
        self.database_url = (database_url or os.environ.get("DATABASE_URL") or "").strip()
        self._lock = threading.Lock()
        self._pg_driver = None
        self._pg_init_error: Optional[str] = None
        self._backend = "sqlite"

        if self.database_url.startswith(("postgres://", "postgresql://")):
            self._pg_driver = self._try_import_pg()
            if self._pg_driver is not None:
                self._backend = "postgres"
            else:
                self._pg_init_error = "psycopg/psycopg2 not installed"
        elif self.database_url:
            self._pg_init_error = "DATABASE_URL must start with postgresql:// or postgres://"

        if self._backend == "sqlite":
            os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)

        self._init_schema()

    @staticmethod
    def _try_import_pg():
        try:
            import psycopg  # type: ignore
            return ("psycopg3", psycopg)
        except Exception:
            pass
        try:
            import psycopg2  # type: ignore
            return ("psycopg2", psycopg2)
        except Exception:
            return None

    def _connect_sqlite(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=15.0)
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        return conn

    def _connect_pg(self):
        assert self._pg_driver is not None
        kind, mod = self._pg_driver
        url = self.database_url
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        if "sslmode=" not in url and not any(h in url for h in ("localhost", "127.0.0.1")):
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}sslmode=require"
        if kind == "psycopg3":
            return mod.connect(url, prepare_threshold=None, connect_timeout=10)
        return mod.connect(url, connect_timeout=10)

    def _init_schema(self) -> None:
        with self._lock:
            if self._backend == "postgres":
                try:
                    conn = self._connect_pg()
                    try:
                        with conn.cursor() as cur:
                            cur.execute(
                                """
                                CREATE TABLE IF NOT EXISTS hydrology_observations (
                                    station_key TEXT NOT NULL,
                                    observed_epoch BIGINT NOT NULL,
                                    observed_at TEXT NOT NULL,
                                    water_level_m DOUBLE PRECISION NOT NULL,
                                    source TEXT NOT NULL DEFAULT 'unknown',
                                    raw_json TEXT,
                                    PRIMARY KEY (station_key, observed_epoch)
                                );
                                """
                            )
                            cur.execute(
                                """
                                CREATE INDEX IF NOT EXISTS idx_hydro_obs_key_epoch
                                ON hydrology_observations (station_key, observed_epoch DESC);
                                """
                            )
                            cur.execute(
                                """
                                CREATE TABLE IF NOT EXISTS esp_water_observations (
                                    station_id TEXT NOT NULL,
                                    observed_ms BIGINT NOT NULL,
                                    observed_at TEXT NOT NULL,
                                    adc INTEGER NOT NULL DEFAULT 0,
                                    percent DOUBLE PRECISION NOT NULL DEFAULT 0,
                                    water_cm DOUBLE PRECISION NOT NULL DEFAULT 0,
                                    alert_level TEXT NOT NULL DEFAULT 'AN_TOAN',
                                    device_id TEXT NOT NULL DEFAULT 'esp32-saban-01',
                                    PRIMARY KEY (station_id, observed_ms)
                                );
                                """
                            )
                            cur.execute(
                                """
                                CREATE INDEX IF NOT EXISTS idx_esp_water_station_ms
                                ON esp_water_observations (station_id, observed_ms DESC);
                                """
                            )
                        conn.commit()
                    finally:
                        conn.close()
                    return
                except Exception as exc:
                    self._pg_init_error = str(exc)[:300]
                    print(f"[HydrologyDB] PostgreSQL init failed ({exc}), falling back to SQLite")
                    self._backend = "sqlite"
                    os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)

            conn = self._connect_sqlite()
            try:
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS hydrology_observations (
                        station_key TEXT NOT NULL,
                        observed_epoch INTEGER NOT NULL,
                        observed_at TEXT NOT NULL,
                        water_level_m REAL NOT NULL,
                        source TEXT NOT NULL DEFAULT 'unknown',
                        raw_json TEXT,
                        PRIMARY KEY (station_key, observed_epoch)
                    );
                    """
                )
                conn.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_hydro_obs_key_epoch
                    ON hydrology_observations (station_key, observed_epoch DESC);
                    """
                )
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS esp_water_observations (
                        station_id TEXT NOT NULL,
                        observed_ms INTEGER NOT NULL,
                        observed_at TEXT NOT NULL,
                        adc INTEGER NOT NULL DEFAULT 0,
                        percent REAL NOT NULL DEFAULT 0,
                        water_cm REAL NOT NULL DEFAULT 0,
                        alert_level TEXT NOT NULL DEFAULT 'AN_TOAN',
                        device_id TEXT NOT NULL DEFAULT 'esp32-saban-01',
                        PRIMARY KEY (station_id, observed_ms)
                    );
                    """
                )
                conn.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_esp_water_station_ms
                    ON esp_water_observations (station_id, observed_ms DESC);
                    """
                )
                conn.commit()
            finally:
                conn.close()

    @property
    def backend_name(self) -> str:
        return self._backend

    def upsert_observations(self, items: Iterable[Dict[str, Any]]) -> int:
        """Lưu hàng loạt bản ghi mực nước (tự chống trùng lặp theo station_key + observed_epoch)."""
        rows: List[Tuple[str, int, str, float, str, Optional[str]]] = []
        for item in items:
            key = str(item.get("station_key") or "").strip()
            lvl_raw = item.get("water_level_m")
            if not key or lvl_raw is None:
                continue
            try:
                lvl = float(lvl_raw)
            except Exception:
                continue
            iso_str, epoch = _normalize_iso_utc(item.get("observed_at"))
            source = str(item.get("source") or "unknown").strip()[:64]
            raw_data = item.get("raw_data")
            raw_json = None
            if raw_data:
                try:
                    raw_json = json.dumps(raw_data, ensure_ascii=False)
                except Exception:
                    raw_json = None
            rows.append((key, epoch, iso_str, round(lvl, 3), source, raw_json))

        if not rows:
            return 0

        with self._lock:
            if self._backend == "postgres":
                conn = self._connect_pg()
                try:
                    with conn.cursor() as cur:
                        cur.executemany(
                            """
                            INSERT INTO hydrology_observations
                                (station_key, observed_epoch, observed_at, water_level_m, source, raw_json)
                            VALUES (%s, %s, %s, %s, %s, %s)
                            ON CONFLICT (station_key, observed_epoch)
                            DO UPDATE SET
                                observed_at = EXCLUDED.observed_at,
                                water_level_m = EXCLUDED.water_level_m,
                                source = CASE
                                    WHEN hydrology_observations.source = 'vndms' AND EXCLUDED.source = 'vndms_correlated'
                                    THEN hydrology_observations.source
                                    ELSE EXCLUDED.source
                                END,
                                raw_json = COALESCE(EXCLUDED.raw_json, hydrology_observations.raw_json)
                            """,
                            rows,
                        )
                    conn.commit()
                    return len(rows)
                finally:
                    conn.close()

            conn = self._connect_sqlite()
            try:
                conn.executemany(
                    """
                    INSERT INTO hydrology_observations
                        (station_key, observed_epoch, observed_at, water_level_m, source, raw_json)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(station_key, observed_epoch)
                    DO UPDATE SET
                        observed_at = excluded.observed_at,
                        water_level_m = excluded.water_level_m,
                        source = CASE
                            WHEN hydrology_observations.source = 'vndms' AND excluded.source = 'vndms_correlated'
                            THEN hydrology_observations.source
                            ELSE excluded.source
                        END,
                        raw_json = COALESCE(excluded.raw_json, hydrology_observations.raw_json)
                    """,
                    rows,
                )
                conn.commit()
                return len(rows)
            finally:
                conn.close()

    def query_history(
        self,
        keys: List[str],
        hours: int = 24,
        max_points_per_key: int = 400,
    ) -> Dict[str, List[Dict[str, Any]]]:
        """Truy vấn lịch sử mực nước theo khoảng giờ (24h, 72h, 168h, 720h...) từ database."""
        hours = max(1, min(8760, int(hours)))
        cutoff_epoch = int((datetime.now(VN_TZ) - timedelta(hours=hours)).timestamp())
        out: Dict[str, List[Dict[str, Any]]] = {k: [] for k in keys}
        if not keys:
            return out

        with self._lock:
            if self._backend == "postgres":
                conn = self._connect_pg()
                try:
                    with conn.cursor() as cur:
                        for k in keys:
                            cur.execute(
                                """
                                SELECT observed_at, water_level_m, source
                                FROM hydrology_observations
                                WHERE station_key = %s AND observed_epoch >= %s
                                ORDER BY observed_epoch ASC
                                """,
                                (k, cutoff_epoch),
                            )
                            fetched = cur.fetchall()
                            out[k] = self._downsample_rows(k, fetched, max_points_per_key)
                    return out
                finally:
                    conn.close()

            conn = self._connect_sqlite()
            try:
                cur = conn.cursor()
                for k in keys:
                    cur.execute(
                        """
                        SELECT observed_at, water_level_m, source
                        FROM hydrology_observations
                        WHERE station_key = ? AND observed_epoch >= ?
                        ORDER BY observed_epoch ASC
                        """,
                        (k, cutoff_epoch),
                    )
                    fetched = cur.fetchall()
                    out[k] = self._downsample_rows(k, fetched, max_points_per_key)
                return out
            finally:
                conn.close()

    @staticmethod
    def _downsample_rows(
        station_key: str,
        rows: List[Tuple[Any, Any, Any]],
        max_points: int,
    ) -> List[Dict[str, Any]]:
        if not rows:
            return []
        if len(rows) > max_points > 2:
            step = (len(rows) - 1) / float(max_points - 1)
            picked = [rows[int(round(i * step))] for i in range(max_points)]
        else:
            picked = rows
        return [
            {
                "station_key": station_key,
                "observed_at": str(r[0]),
                "water_level_m": round(float(r[1]), 2),
                "source": str(r[2] or "db"),
            }
            for r in picked
        ]

    def get_stats(self) -> Dict[str, Any]:
        """Thống kê số bản ghi & khoảng thời gian đang lưu trong database."""
        with self._lock:
            if self._backend == "postgres":
                conn = self._connect_pg()
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT COUNT(*), MIN(observed_at), MAX(observed_at) FROM hydrology_observations"
                        )
                        cnt, min_ts, max_ts = cur.fetchone()
                    return {
                        "backend": "postgres",
                        "database_url_configured": bool(self.database_url),
                        "pg_driver": self._pg_driver[0] if self._pg_driver else None,
                        "total_rows": int(cnt or 0),
                        "oldest_observed_at": min_ts,
                        "newest_observed_at": max_ts,
                    }
                finally:
                    conn.close()

            conn = self._connect_sqlite()
            try:
                cur = conn.cursor()
                cur.execute(
                    "SELECT COUNT(*), MIN(observed_at), MAX(observed_at) FROM hydrology_observations"
                )
                cnt, min_ts, max_ts = cur.fetchone()
                return {
                    "backend": "sqlite",
                    "database_url_configured": bool(self.database_url),
                    "pg_driver": self._pg_driver[0] if self._pg_driver else None,
                    "pg_init_error": self._pg_init_error,
                    "db_path": self.db_path,
                    "total_rows": int(cnt or 0),
                    "oldest_observed_at": min_ts,
                    "newest_observed_at": max_ts,
                }
            finally:
                conn.close()

    def prune_older_than_days(self, keep_days: int = 90) -> int:
        """Giữ dữ liệu tối đa 90 ngày để database luôn gọn nhẹ."""
        cutoff_epoch = int((datetime.now(VN_TZ) - timedelta(days=max(7, keep_days))).timestamp())
        with self._lock:
            if self._backend == "postgres":
                conn = self._connect_pg()
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            "DELETE FROM hydrology_observations WHERE observed_epoch < %s",
                            (cutoff_epoch,),
                        )
                        deleted = cur.rowcount or 0
                    conn.commit()
                    return int(deleted)
                finally:
                    conn.close()

            conn = self._connect_sqlite()
            try:
                cur = conn.execute(
                    "DELETE FROM hydrology_observations WHERE observed_epoch < ?",
                    (cutoff_epoch,),
                )
                conn.commit()
                return int(cur.rowcount or 0)
            finally:
                conn.close()

    # ======================================================================
    # ESP32 4-STATION SA BÀN WATER LEVEL PERSISTENCE (PostgreSQL + SQLite)
    # ======================================================================
    def save_esp_water_readings(
        self,
        stations: List[Dict[str, Any]],
        observed_at: str,
        device_id: str = "esp32-saban-01",
    ) -> int:
        if not stations:
            return 0
        obs_ms = int(datetime.now(VN_TZ).timestamp() * 1000)
        rows = []
        for idx, st in enumerate(stations):
            sid = str(st.get("id") or "").strip()
            if not sid:
                continue
            rows.append((
                sid,
                obs_ms + idx,
                str(observed_at),
                int(st.get("adc") or 0),
                float(st.get("percent") or 0.0),
                float(st.get("water_cm") or 0.0),
                str(st.get("alert_level") or "AN_TOAN"),
                str(device_id or "esp32-saban-01"),
            ))
        if not rows:
            return 0

        with self._lock:
            if self._backend == "postgres":
                conn = self._connect_pg()
                try:
                    with conn.cursor() as cur:
                        cur.executemany(
                            """
                            INSERT INTO esp_water_observations
                                (station_id, observed_ms, observed_at, adc, percent, water_cm, alert_level, device_id)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                            ON CONFLICT (station_id, observed_ms) DO UPDATE SET
                                observed_at = EXCLUDED.observed_at,
                                adc = EXCLUDED.adc,
                                percent = EXCLUDED.percent,
                                water_cm = EXCLUDED.water_cm,
                                alert_level = EXCLUDED.alert_level,
                                device_id = EXCLUDED.device_id
                            """,
                            rows,
                        )
                    conn.commit()
                    return len(rows)
                finally:
                    conn.close()

            conn = self._connect_sqlite()
            try:
                conn.executemany(
                    """
                    INSERT OR REPLACE INTO esp_water_observations
                        (station_id, observed_ms, observed_at, adc, percent, water_cm, alert_level, device_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    rows,
                )
                conn.commit()
                return len(rows)
            finally:
                conn.close()

    def get_esp_water_history(
        self,
        station_ids: List[str],
        limit: int = 180,
    ) -> Dict[str, List[Dict[str, Any]]]:
        lim = max(10, min(1000, int(limit)))
        out: Dict[str, List[Dict[str, Any]]] = {sid: [] for sid in station_ids}
        with self._lock:
            if self._backend == "postgres":
                conn = self._connect_pg()
                try:
                    with conn.cursor() as cur:
                        for sid in station_ids:
                            cur.execute(
                                """
                                SELECT observed_at, observed_ms, adc, percent, water_cm, alert_level
                                FROM esp_water_observations
                                WHERE station_id = %s
                                ORDER BY observed_ms DESC
                                LIMIT %s
                                """,
                                (sid, lim),
                            )
                            fetched = list(reversed(cur.fetchall()))
                            out[sid] = [
                                {
                                    "t": str(r[0])[11:19] if len(str(r[0])) >= 19 else str(r[0]),
                                    "ts": str(r[0]),
                                    "epoch": round(float(r[1]) / 1000.0, 2),
                                    "adc": int(r[2] or 0),
                                    "percent": round(float(r[3] or 0.0), 1),
                                    "water_cm": round(float(r[4] or 0.0), 2),
                                    "alert_level": str(r[5] or "AN_TOAN"),
                                }
                                for r in fetched
                            ]
                    return out
                finally:
                    conn.close()

            conn = self._connect_sqlite()
            try:
                cur = conn.cursor()
                for sid in station_ids:
                    cur.execute(
                        """
                        SELECT observed_at, observed_ms, adc, percent, water_cm, alert_level
                        FROM esp_water_observations
                        WHERE station_id = ?
                        ORDER BY observed_ms DESC
                        LIMIT ?
                        """,
                        (sid, lim),
                    )
                    fetched = list(reversed(cur.fetchall()))
                    out[sid] = [
                        {
                            "t": str(r[0])[11:19] if len(str(r[0])) >= 19 else str(r[0]),
                            "ts": str(r[0]),
                            "epoch": round(float(r[1]) / 1000.0, 2),
                            "adc": int(r[2] or 0),
                            "percent": round(float(r[3] or 0.0), 1),
                            "water_cm": round(float(r[4] or 0.0), 2),
                            "alert_level": str(r[5] or "AN_TOAN"),
                        }
                        for r in fetched
                    ]
                return out
            finally:
                conn.close()

    def clear_esp_water_history(self) -> int:
        with self._lock:
            if self._backend == "postgres":
                conn = self._connect_pg()
                try:
                    with conn.cursor() as cur:
                        cur.execute("DELETE FROM esp_water_observations")
                        deleted = cur.rowcount or 0
                    conn.commit()
                    return int(deleted)
                finally:
                    conn.close()

            conn = self._connect_sqlite()
            try:
                cur = conn.execute("DELETE FROM esp_water_observations")
                conn.commit()
                return int(cur.rowcount or 0)
            finally:
                conn.close()
