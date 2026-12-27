"""
Hydro & CamIP Cloud Sync & Discovery Backend — Optimized for Render Free Tier (<45MB RAM)
- Tự động nhận đăng ký URL Cloudflare Tunnel mới nhất từ mạch Raspberry Pi Edge AI (/api/edge/register)
- Cho phép Web (Vercel) và Android App (trên 4G / Wi-Fi bất kỳ) tự động khám phá đường dẫn Live Stream của RasPi (/api/edge/info)
- Đồng bộ cảnh báo rơi nước thực tế & video 20s từ RasPi, kết hợp dữ liệu thủy văn PCTT Đà Nẵng 24/7
"""

import asyncio
import json
import os
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import hydrology_service

VN_TZ = timezone(timedelta(hours=7))
EDGE_CACHE_FILE = "/tmp/camip_raspi_edge_state.json"
ALERTS_CACHE_FILE = "/tmp/camip_alerts_cache.json"
WATER_ZONE_CACHE_FILE = "/tmp/camip_water_zone_state.json"
COLLECT_INTERVAL_SECONDS = 90.0

collected_data_cache: Dict[str, Any] = {
    "hydrology_snapshot": None,
    "hydrology_history_24h": None,
    "community_reports": [],
    "collected_at": "",
    "collected_epoch": 0.0,
}


def _vn_now_str() -> str:
    return datetime.now(VN_TZ).strftime("%Y-%m-%d %H:%M:%S")


app = FastAPI(
    title="Hydro & CamIP RasPi Cloud Registry & API",
    version="3.2.0-cloud-edge",
    description="Backend Cloud điều phối kết nối xuyên mạng cho Trạm RasPi Edge AI, Web Vercel và Android App",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

water_zone_points: List[Tuple[float, float]] = [
    (0.08, 0.46),
    (0.92, 0.44),
    (0.96, 0.94),
    (0.04, 0.94),
]
water_zone_version: int = 0
water_zone_pending_edge_sync: bool = False
current_threat_level: str = "SAFE"
active_websockets: List[WebSocket] = []


def _normalize_water_points(points: List[Tuple[float, float]]) -> List[Tuple[float, float]]:
    return [
        (round(max(0.0, min(1.0, float(x))), 4), round(max(0.0, min(1.0, float(y))), 4))
        for x, y in points
    ]


def _save_water_zone_cache() -> None:
    try:
        with open(WATER_ZONE_CACHE_FILE, "w", encoding="utf-8") as f:
            json.dump({
                "points": water_zone_points,
                "version": water_zone_version,
                "pending_edge_sync": water_zone_pending_edge_sync,
                "updated_at": _vn_now_str(),
            }, f)
    except Exception:
        pass


if os.path.exists(WATER_ZONE_CACHE_FILE):
    try:
        with open(WATER_ZONE_CACHE_FILE, "r", encoding="utf-8") as f:
            _wz_cache = json.load(f)
        _pts = _wz_cache.get("points")
        if isinstance(_pts, list) and len(_pts) >= 3:
            water_zone_points = _normalize_water_points(_pts)
            water_zone_version = int(_wz_cache.get("version", 0))
            water_zone_pending_edge_sync = bool(_wz_cache.get("pending_edge_sync", False))
    except Exception:
        pass

# Trạng thái đăng ký động của mạch Raspberry Pi ngoài hiện trường
edge_station_state: Dict[str, Any] = {
    "station_id": "raspi-edge-01",
    "tunnel_url": "",
    "lan_url": "",
    "is_camera_connected": False,
    "camera_info": "Chưa nhận tín hiệu từ RasPi",
    "compute_device": "NCNN ARM64",
    "ai_fps": 0.0,
    "capture_fps": 0.0,
    "inference_ms": 0.0,
    "cpu_temp_c": None,
    "last_heartbeat_epoch": 0.0,
    "updated_at": "",
}

if os.path.exists(EDGE_CACHE_FILE):
    try:
        with open(EDGE_CACHE_FILE, "r", encoding="utf-8") as f:
            edge_station_state.update(json.load(f))
    except Exception:
        pass

_seed_ts_1 = (datetime.now(VN_TZ) - timedelta(minutes=25)).strftime("%Y-%m-%d %H:%M:%S")
_seed_ts_2 = (datetime.now(VN_TZ) - timedelta(hours=1, minutes=40)).strftime("%Y-%m-%d %H:%M:%S")

recorded_videos: List[Dict[str, Any]] = [
    {
        "id": "sim_fall_demo_02",
        "filename": "sim_fall_demo_02.webm",
        "station_id": "cam-dbt-dt609",
        "station_name": "Trạm CamIP — Điểm khảo sát 2 (ĐT609 Phong Thử)",
        "created_at": _seed_ts_1,
        "duration": 20.0,
        "fall_time_offset": 10.0,
        "fall_ratio": 0.5,
        "size_mb": 2.4,
        "is_test": True,
        "simulation": True,
        "video_url": "sim://sim_fall_demo_02",
        "web_video_url": "sim://sim_fall_demo_02",
    },
]

alert_history: List[Dict[str, Any]] = [
    {
        "id": "sim_fall_demo_02",
        "type": "WATER_FALL_DETECTED",
        "title": "[MẪU] PHÁT HIỆN NGƯỜI RƠI XUỐNG NƯỚC!",
        "message": "Kịch bản mẫu lưu trữ trên Cloud (10s trước & 10s sau sự cố).",
        "track_id": 99,
        "confidence": 0.98,
        "timestamp": _seed_ts_1,
        "video_url": "sim://sim_fall_demo_02",
        "web_video_url": "sim://sim_fall_demo_02",
        "video_status": "READY",
        "video_duration": 20.0,
        "fall_ratio": 0.5,
        "is_test": True,
        "simulation": True,
    },
]


class EdgeRegisterRequest(BaseModel):
    station_id: str = "raspi-edge-01"
    tunnel_url: str = ""
    lan_url: str = ""
    is_camera_connected: bool = True
    camera_info: str = "RasPi Cam CSI"
    compute_device: str = "NCNN FP16 ARM64"
    ai_fps: float = 0.0
    capture_fps: float = 0.0
    inference_ms: float = 0.0
    cpu_temp_c: Optional[float] = None
    threat_level: str = "SAFE"
    water_zone: Optional[List[Tuple[float, float]]] = None
    water_zone_version: Optional[int] = None
    timestamp: Optional[str] = None


class WaterZoneRequest(BaseModel):
    points: List[Tuple[float, float]]
    source: Optional[str] = "web"


class CommunityReportRequest(BaseModel):
    name: str
    content: str
    lat: Optional[float] = None
    lng: Optional[float] = None
    location_label: Optional[str] = None


class TriggerSimRequest(BaseModel):
    station_id: str = "cam-dbt-dt609"
    station_name: str = "Trạm CamIP — Điểm khảo sát 2 (ĐT609 Phong Thử)"


# ==========================================================================
# ESP32 4-STATION WATER LEVEL SENSOR PANEL (SA BÀN + TRẠM CAMIP)
# ==========================================================================
ESP_DEFAULT_STATIONS: List[Dict[str, Any]] = [
    {
        "index": 1,
        "id": "saban-tram-1",
        "name": "Trạm 1 (Thượng lưu trái)",
        "zone": "Thượng lưu nhánh trái",
        "pin_hint": "GPIO 32",
        "lat": 15.8935,
        "lng": 108.1655,
    },
    {
        "index": 2,
        "id": "saban-tram-2",
        "name": "Trạm 2 (Thượng lưu phải)",
        "zone": "Thượng lưu nhánh phải",
        "pin_hint": "GPIO 35",
        "lat": 15.8932,
        "lng": 108.1795,
    },
    {
        "index": 3,
        "id": "saban-tram-3",
        "name": "Trạm 3 (Hạ lưu phải)",
        "zone": "Hạ lưu nhánh phải",
        "pin_hint": "GPIO 36",
        "lat": 15.8878,
        "lng": 108.1782,
    },
    {
        "index": 4,
        "id": "saban-tram-4",
        "name": "Trạm 4 (Hạ lưu trái)",
        "zone": "Hạ lưu nhánh trái",
        "pin_hint": "GPIO 39",
        "lat": 15.889210,
        "lng": 108.173016,
    },
]

ESP_WATER_THRESHOLDS: Dict[str, float] = {
    "adc_dry": 200.0,
    "adc_wet": 2600.0,
    "panel_height_cm": 4.0,
    "bd1_pct": 25.0,
    "bd2_pct": 50.0,
    "bd3_pct": 75.0,
}


def _evaluate_esp_sensor(raw_item: Dict[str, Any], default_meta: Dict[str, Any]) -> Dict[str, Any]:
    adc_raw = raw_item.get("adc")
    pct_raw = raw_item.get("percent")
    cm_raw = raw_item.get("water_cm")

    adc_val: Optional[int] = None
    if adc_raw is not None:
        try:
            adc_val = max(0, min(4095, int(round(float(adc_raw)))))
        except Exception:
            adc_val = None

    if pct_raw is not None:
        try:
            pct = max(0.0, min(100.0, float(pct_raw)))
        except Exception:
            pct = 0.0
    elif cm_raw is not None:
        try:
            pct = max(0.0, min(100.0, (float(cm_raw) / ESP_WATER_THRESHOLDS["panel_height_cm"]) * 100.0))
        except Exception:
            pct = 0.0
    elif adc_val is not None:
        span = max(1.0, ESP_WATER_THRESHOLDS["adc_wet"] - ESP_WATER_THRESHOLDS["adc_dry"])
        pct = max(0.0, min(100.0, ((adc_val - ESP_WATER_THRESHOLDS["adc_dry"]) / span) * 100.0))
    else:
        pct = 0.0

    if cm_raw is not None:
        try:
            water_cm = max(0.0, round(float(cm_raw), 2))
        except Exception:
            water_cm = round((pct / 100.0) * ESP_WATER_THRESHOLDS["panel_height_cm"], 2)
    else:
        water_cm = round((pct / 100.0) * ESP_WATER_THRESHOLDS["panel_height_cm"], 2)

    pct = round(pct, 1)

    # Đánh giá trực tiếp theo giá trị hiện tại — KHÔNG giữ chốt BĐ3 khi dòng nước bị chặn
    if pct >= ESP_WATER_THRESHOLDS["bd3_pct"]:
        alert_level = "BD3"
        alert_label = "BÁO ĐỘNG 3"
        severity = 3
    elif pct >= ESP_WATER_THRESHOLDS["bd2_pct"]:
        alert_level = "BD2"
        alert_label = "BÁO ĐỘNG 2"
        severity = 2
    elif pct >= ESP_WATER_THRESHOLDS["bd1_pct"]:
        alert_level = "BD1"
        alert_label = "BÁO ĐỘNG 1"
        severity = 1
    else:
        alert_level = "AN_TOAN"
        alert_label = "An toàn"
        severity = 0

    return {
        "index": int(raw_item.get("index") or default_meta["index"]),
        "id": str(raw_item.get("id") or default_meta["id"]),
        "name": str(default_meta["name"]),
        "zone": str(default_meta["zone"]),
        "pin_hint": str(default_meta["pin_hint"]),
        "lat": float(raw_item.get("lat") if raw_item.get("lat") is not None else default_meta["lat"]),
        "lng": float(raw_item.get("lng") if raw_item.get("lng") is not None else default_meta["lng"]),
        "adc": adc_val if adc_val is not None else 0,
        "percent": pct,
        "water_cm": water_cm,
        "alert_level": alert_level,
        "alert_label": alert_label,
        "severity": severity,
        "is_bd2": severity >= 2,
        "is_bd3": severity >= 3,
        "is_alert": severity >= 1,
        "has_water": pct >= 10.0,
    }


esp_water_state: Dict[str, Any] = {
    "device_id": "esp32-saban-01",
    "cam_station_id": "cam-dbt-dt609",
    "cam_sensor_index": 3,
    "camera_gate_mode": "auto_bd3",  # "auto_bd3" | "manual_on"
    "stations": [_evaluate_esp_sensor({"adc": 0, "percent": 0.0, "water_cm": 0.0}, m) for m in ESP_DEFAULT_STATIONS],
    "cam_sensor": None,
    "last_update_epoch": 0.0,
    "updated_at": "",
}

ESP_HISTORY_MAX_POINTS = 180
esp_water_history: Dict[str, List[Dict[str, Any]]] = {
    m["id"]: [] for m in ESP_DEFAULT_STATIONS
}


def _append_esp_history(stations: List[Dict[str, Any]], ts_str: str) -> None:
    short_t = ts_str[11:19] if len(ts_str) >= 19 else ts_str
    ep = round(time.time(), 2)
    for st in stations:
        sid = str(st.get("id") or "")
        if not sid:
            continue
        buf = esp_water_history.setdefault(sid, [])
        buf.append({
            "t": short_t,
            "ts": ts_str,
            "epoch": ep,
            "water_cm": st.get("water_cm", 0.0),
            "percent": st.get("percent", 0.0),
            "adc": st.get("adc", 0),
            "alert_level": st.get("alert_level", "AN_TOAN"),
        })
        if len(buf) > ESP_HISTORY_MAX_POINTS:
            del buf[:-ESP_HISTORY_MAX_POINTS]


def get_esp_water_levels_payload() -> Dict[str, Any]:
    last_ep = float(esp_water_state.get("last_update_epoch", 0.0))
    age_s = round(time.time() - last_ep, 1) if last_ep > 0 else None
    online = bool(last_ep > 0 and age_s is not None and age_s <= 15.0)
    stations = list(esp_water_state.get("stations") or [])
    cam_idx = 3
    cam_sensor = esp_water_state.get("cam_sensor")
    if cam_sensor is None and stations:
        matched = next((s for s in stations if s.get("index") == cam_idx), stations[-1])
        cam_sensor = dict(matched)
    bd3_count = sum(1 for s in stations if s.get("is_bd3"))
    alert_count = sum(1 for s in stations if s.get("is_alert"))
    gate_mode = str(esp_water_state.get("camera_gate_mode") or "auto_bd3")
    cam_is_bd2 = bool(cam_sensor and (cam_sensor.get("is_bd2") or int(cam_sensor.get("severity") or 0) >= 2))
    cam_is_bd3 = bool(cam_sensor and cam_sensor.get("is_bd3"))
    camera_active = True if gate_mode == "manual_on" else cam_is_bd2
    trigger_pin = str((cam_sensor or {}).get("pin_hint") or "GPIO 36")
    return {
        "device_id": esp_water_state.get("device_id", "esp32-saban-01"),
        "esp_online": online,
        "last_update_age_s": age_s,
        "updated_at": esp_water_state.get("updated_at", ""),
        "cam_station_id": esp_water_state.get("cam_station_id", "cam-dbt-dt609"),
        "cam_sensor_index": cam_idx,
        "cam_sensor": cam_sensor,
        "camera_gate_mode": gate_mode,
        "camera_trigger_pin": trigger_pin,
        "ai_trigger_level": "BD2",
        "cam_sensor_is_bd2": cam_is_bd2,
        "cam_sensor_is_bd3": cam_is_bd3,
        "camera_active": camera_active,
        "ai_detection_active": camera_active,
        "stations": stations,
        "bd3_count": bd3_count,
        "alert_count": alert_count,
        "thresholds": dict(ESP_WATER_THRESHOLDS),
    }


def _is_edge_online() -> bool:
    age = time.time() - float(edge_station_state.get("last_heartbeat_epoch", 0.0))
    return bool(edge_station_state.get("tunnel_url")) and age <= 90.0


async def broadcast_ws(payload: Dict[str, Any]) -> None:
    dead: List[WebSocket] = []
    raw = json.dumps(payload, ensure_ascii=False)
    for ws in list(active_websockets):
        try:
            await ws.send_text(raw)
        except Exception:
            dead.append(ws)
    for ws in dead:
        if ws in active_websockets:
            active_websockets.remove(ws)


@app.get("/")
async def root():
    return {
        "service": "Hydro & CamIP RasPi Cloud Registry API",
        "mode": "RASPI_CLOUD_HYBRID" if _is_edge_online() else "CLOUD_SIMULATION",
        "raspi_online": _is_edge_online(),
        "raspi_tunnel_url": edge_station_state.get("tunnel_url", ""),
        "status": "RUNNING",
        "docs": "/docs",
    }


@app.get("/health")
async def health_check():
    return {
        "ok": True,
        "raspi_online": _is_edge_online(),
        "raspi_tunnel_url": edge_station_state.get("tunnel_url", ""),
        "timestamp": _vn_now_str(),
    }


@app.post("/api/edge/register")
async def register_edge_station(req: EdgeRegisterRequest):
    global current_threat_level, water_zone_points, water_zone_pending_edge_sync
    prev_url = edge_station_state.get("tunnel_url", "")
    clean_tunnel = req.tunnel_url.strip().rstrip("/")

    edge_station_state.update({
        "station_id": req.station_id,
        "tunnel_url": clean_tunnel or prev_url,
        "lan_url": req.lan_url.strip().rstrip("/"),
        "is_camera_connected": req.is_camera_connected,
        "camera_info": req.camera_info,
        "compute_device": req.compute_device,
        "ai_fps": req.ai_fps,
        "capture_fps": req.capture_fps,
        "inference_ms": req.inference_ms,
        "cpu_temp_c": req.cpu_temp_c,
        "last_heartbeat_epoch": time.time(),
        "updated_at": _vn_now_str(),
    })
    current_threat_level = req.threat_level or "SAFE"
    incoming_zone = _normalize_water_points(req.water_zone) if req.water_zone and len(req.water_zone) >= 3 else None
    if water_zone_pending_edge_sync:
        if (
            (req.water_zone_version is not None and req.water_zone_version >= water_zone_version)
            or (incoming_zone is not None and incoming_zone == water_zone_points)
        ):
            water_zone_pending_edge_sync = False
            _save_water_zone_cache()
    elif incoming_zone is not None and incoming_zone != water_zone_points:
        water_zone_points = incoming_zone
        _save_water_zone_cache()

    try:
        with open(EDGE_CACHE_FILE, "w", encoding="utf-8") as f:
            json.dump(edge_station_state, f)
    except Exception:
        pass

    if clean_tunnel and clean_tunnel != prev_url:
        await broadcast_ws({
            "type": "EDGE_TUNNEL_UPDATED",
            "tunnel_url": clean_tunnel,
            "camera_info": req.camera_info,
            "timestamp": _vn_now_str(),
        })

    esp_snap = get_esp_water_levels_payload()
    return {
        "status": "SUCCESS",
        "raspi_online": True,
        "tunnel_url": edge_station_state["tunnel_url"],
        "desired_water_zone": water_zone_points if water_zone_pending_edge_sync else None,
        "water_zone_version": water_zone_version,
        "camera_active": esp_snap["camera_active"],
        "ai_detection_active": esp_snap["ai_detection_active"],
        "cam_sensor_is_bd3": esp_snap["cam_sensor_is_bd3"],
        "camera_gate_mode": esp_snap["camera_gate_mode"],
    }


@app.get("/api/edge/info")
def get_edge_info():
    age = round(time.time() - float(edge_station_state.get("last_heartbeat_epoch", 0.0)), 1)
    online = _is_edge_online()
    t_url = edge_station_state.get("tunnel_url", "")
    return {
        "is_raspi_online": online,
        "heartbeat_age_seconds": age if edge_station_state.get("last_heartbeat_epoch") else None,
        "tunnel_url": t_url,
        "stream_url": f"{t_url}/api/stream" if t_url else "",
        "ws_alerts_url": f"{t_url.replace('https://', 'wss://').replace('http://', 'ws://')}/ws/alerts" if t_url else "",
        "station": edge_station_state,
    }


@app.post("/api/edge/alert")
async def receive_edge_alert(payload: Dict[str, Any]):
    global current_threat_level
    current_threat_level = "CRITICAL"
    incident_id = str(payload.get("id") or f"raspi_fall_{int(time.time())}")
    full_vid = payload.get("full_video_url") or payload.get("video_url")
    full_snap = payload.get("full_snapshot_url") or payload.get("snapshot_url")

    alert_obj = {
        "id": incident_id,
        "type": "WATER_FALL_DETECTED",
        "title": payload.get("title", "CẢNH BÁO TRẠM RASPI: NGƯỜI RƠI XUỐNG NƯỚC!"),
        "message": payload.get("message", "Phát hiện sự cố rơi nước từ RasPi Camera AI."),
        "track_id": int(payload.get("track_id", 1)),
        "confidence": float(payload.get("confidence", 0.95)),
        "timestamp": payload.get("timestamp") or _vn_now_str(),
        "snapshot_url": full_snap,
        "video_url": full_vid,
        "web_video_url": full_vid,
        "video_status": payload.get("video_status", "RECORDING"),
        "is_test": bool(payload.get("is_test", False)),
        "simulation": False,
    }
    alert_history.insert(0, alert_obj)
    del alert_history[50:]
    _save_alerts_cache()
    await broadcast_ws(alert_obj)
    return {"status": "SUCCESS"}


@app.post("/api/edge/video-ready")
async def receive_edge_video_ready(payload: Dict[str, Any]):
    global current_threat_level
    current_threat_level = "SAFE"
    incident_id = str(payload.get("id") or payload.get("alert_id") or "")
    full_vid = str(payload.get("full_video_url") or payload.get("video_url") or "")

    for item in alert_history:
        if item.get("id") == incident_id:
            item["video_status"] = "READY"
            item["video_url"] = full_vid
            item["web_video_url"] = full_vid
            item["video_duration"] = float(payload.get("duration", 20.0))
            item["fall_ratio"] = float(payload.get("fall_ratio", 0.5))
            break

    rec_item = {
        "id": incident_id,
        "filename": f"{incident_id}.mp4",
        "station_id": "raspi-edge-01",
        "station_name": edge_station_state.get("camera_info", "Trạm RasPi Camera AI"),
        "created_at": payload.get("timestamp") or _vn_now_str(),
        "duration": float(payload.get("duration", 20.0)),
        "fall_time_offset": float(payload.get("fall_time_offset", 10.0)),
        "fall_ratio": float(payload.get("fall_ratio", 0.5)),
        "size_mb": 1.8,
        "is_test": incident_id.startswith("test_"),
        "simulation": False,
        "video_url": full_vid,
        "web_video_url": full_vid,
    }
    recorded_videos.insert(0, rec_item)
    del recorded_videos[40:]

    await broadcast_ws({
        "type": "VIDEO_RECORDED",
        "id": incident_id,
        "alert_id": incident_id,
        "video_url": full_vid,
        "web_video_url": full_vid,
        "duration": rec_item["duration"],
        "fall_ratio": rec_item["fall_ratio"],
        "timestamp": rec_item["created_at"],
        "simulation": False,
    })
    return {"status": "SUCCESS"}


@app.get("/api/status")
def get_status():
    online = _is_edge_online()
    t_url = edge_station_state.get("tunnel_url", "")
    return {
        "status": "ONLINE",
        "mode": "RASPI_LIVE" if online else "CLOUD_SIMULATION",
        "raspi_online": online,
        "raspi_tunnel_url": t_url,
        "threat_level": current_threat_level,
        "is_camera_connected": edge_station_state.get("is_camera_connected", False) if online else True,
        "camera_info": edge_station_state.get("camera_info") if online else "Cloud Interactive River Simulator",
        "compute_device": edge_station_state.get("compute_device", "NCNN ARM64"),
        "ai_fps": edge_station_state.get("ai_fps", 0.0),
        "capture_fps": edge_station_state.get("capture_fps", 0.0),
        "cpu_temp_c": edge_station_state.get("cpu_temp_c"),
        "active_clients": len(active_websockets),
        "total_alerts": len(alert_history),
        "total_recordings": len(recorded_videos),
        "water_zone": water_zone_points,
        "esp_water_levels": get_esp_water_levels_payload(),
    }


@app.get("/api/esp/water-levels")
def api_get_esp_water_levels():
    return get_esp_water_levels_payload()


def _persist_esp_readings_sync(stations: List[Dict[str, Any]], ts_str: str, device_id: str, clear_first: bool = False) -> None:
    try:
        db = hydrology_service._hydro_db
        if clear_first:
            db.clear_esp_water_history()
        db.save_esp_water_readings(stations, ts_str, device_id=device_id)
    except Exception as exc:
        print(f"[ESP-DB] Lỗi lưu lịch sử ESP32 vào DB: {exc}")


@app.get("/api/esp/water-levels/history")
def api_get_esp_water_levels_history(station_id: Optional[str] = None, limit: int = 180):
    all_ids = [m["id"] for m in ESP_DEFAULT_STATIONS]
    target_ids = [station_id] if station_id else all_ids
    db_backend = "memory"
    series: Dict[str, List[Dict[str, Any]]] = {}
    try:
        db = hydrology_service._hydro_db
        db_backend = db.backend_name
        db_series = db.get_esp_water_history(target_ids, limit=limit)
        for sid in target_ids:
            rows = db_series.get(sid) or []
            if rows:
                series[sid] = rows
            else:
                series[sid] = list(esp_water_history.get(sid, []))
    except Exception as exc:
        print(f"[ESP-DB] Lỗi đọc lịch sử ESP32 từ DB: {exc}")
        series = {sid: list(esp_water_history.get(sid, [])) for sid in target_ids}

    return {
        "station_id": station_id,
        "db_backend": db_backend,
        "series": series,
        "thresholds": dict(ESP_WATER_THRESHOLDS),
    }


def _push_esp_state_to_edge_sync(path: str, body: Dict[str, Any]) -> None:
    """Đẩy tức thì trạng thái Báo động 3 / chế độ AI từ Cloud xuống Raspberry Pi qua Tunnel."""
    t_url = str(edge_station_state.get("tunnel_url") or "").strip().rstrip("/")
    if not t_url:
        return
    try:
        raw = json.dumps({**body, "from_cloud_sync": True}).encode("utf-8")
        req = urllib.request.Request(
            f"{t_url}{path}",
            data=raw,
            headers={
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0 CamIp-Cloud-Sync/3.0",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=3.0):
            pass
    except Exception as exc:
        print(f"[Cloud->Pi] Không đẩy được trạng thái AI xuống Pi: {exc}")


@app.post("/api/esp/water-levels")
async def api_post_esp_water_levels(payload: Dict[str, Any]):
    """Nhận dữ liệu 4 panel cảm biến mực nước từ 1 mạch ESP32 và cập nhật tức thì lên Web."""
    prev_snapshot = get_esp_water_levels_payload()
    prev_ai_active = bool(prev_snapshot.get("ai_detection_active"))

    device_id = str(payload.get("device_id") or "esp32-saban-01")
    cam_station_id = str(payload.get("cam_station_id") or "cam-dbt-dt609")
    # Cố định Trạm 3 làm trạm kích hoạt nhận diện AI (tương thích ngay cả khi ESP32 chưa nạp lại firmware)
    cam_sensor_index = 3

    raw_stations = payload.get("stations")
    raw_sensors = payload.get("sensors")

    evaluated: List[Dict[str, Any]] = []
    if isinstance(raw_stations, list) and len(raw_stations) > 0:
        for i, default_meta in enumerate(ESP_DEFAULT_STATIONS):
            item = raw_stations[i] if i < len(raw_stations) and isinstance(raw_stations[i], dict) else {}
            evaluated.append(_evaluate_esp_sensor(item, default_meta))
    elif isinstance(raw_sensors, list) and len(raw_sensors) > 0:
        for i, default_meta in enumerate(ESP_DEFAULT_STATIONS):
            val = raw_sensors[i] if i < len(raw_sensors) else 0
            item = val if isinstance(val, dict) else {"adc": val}
            evaluated.append(_evaluate_esp_sensor(item, default_meta))
    else:
        # Hỗ trợ dạng phẳng s1..s4 hoặc adc1..adc4
        for i, default_meta in enumerate(ESP_DEFAULT_STATIONS, start=1):
            val = payload.get(f"s{i}", payload.get(f"adc{i}", payload.get(f"station_{i}", 0)))
            item = val if isinstance(val, dict) else {"adc": val}
            evaluated.append(_evaluate_esp_sensor(item, default_meta))

    raw_cam = payload.get("cam_sensor")
    if isinstance(raw_cam, dict):
        cam_meta = dict(ESP_DEFAULT_STATIONS[cam_sensor_index - 1])
        cam_meta["id"] = f"{cam_station_id}-sensor"
        cam_meta["name"] = str(raw_cam.get("name") or "Cảm biến mực nước — Trạm CamIP")
        cam_sensor_eval = _evaluate_esp_sensor(raw_cam, cam_meta)
    else:
        cam_sensor_eval = None

    esp_water_state["device_id"] = device_id
    esp_water_state["cam_station_id"] = cam_station_id
    esp_water_state["cam_sensor_index"] = cam_sensor_index
    esp_water_state["stations"] = evaluated
    esp_water_state["cam_sensor"] = cam_sensor_eval
    esp_water_state["last_update_epoch"] = time.time()
    esp_water_state["updated_at"] = _vn_now_str()
    clear_flag = bool(payload.get("clear_history"))
    if clear_flag:
        for k in list(esp_water_history.keys()):
            esp_water_history[k].clear()
    _append_esp_history(evaluated, esp_water_state["updated_at"])
    asyncio.create_task(
        asyncio.to_thread(
            _persist_esp_readings_sync,
            list(evaluated),
            esp_water_state["updated_at"],
            device_id,
            clear_flag,
        )
    )

    snapshot = get_esp_water_levels_payload()
    if bool(snapshot.get("ai_detection_active")) != prev_ai_active:
        asyncio.create_task(
            asyncio.to_thread(_push_esp_state_to_edge_sync, "/api/esp/water-levels", payload)
        )
    await broadcast_ws({
        "type": "ESP_WATER_LEVELS_UPDATED",
        "data": snapshot,
    })
    return {"status": "SUCCESS", **snapshot}


@app.post("/api/esp/camera-gate")
async def api_set_esp_camera_gate(payload: Dict[str, Any]):
    """Chuyển chế độ nhận diện AI: auto_bd3 (tự bật khi Trạm 4 đạt BĐ3) hoặc manual_on."""
    mode = str(payload.get("mode") or "auto_bd3").strip().lower()
    if mode not in ("auto_bd3", "manual_on"):
        mode = "auto_bd3"
    esp_water_state["camera_gate_mode"] = mode
    snapshot = get_esp_water_levels_payload()
    asyncio.create_task(
        asyncio.to_thread(_push_esp_state_to_edge_sync, "/api/esp/camera-gate", {"mode": mode})
    )
    await broadcast_ws({
        "type": "ESP_WATER_LEVELS_UPDATED",
        "data": snapshot,
    })
    return {"status": "SUCCESS", **snapshot}


@app.post("/api/config/water-zone")
async def save_water_zone(req: WaterZoneRequest):
    global water_zone_points, water_zone_version, water_zone_pending_edge_sync
    if len(req.points) < 3:
        raise HTTPException(status_code=400, detail="Đa giác vùng nước cần ít nhất 3 đỉnh")
    water_zone_points = _normalize_water_points(req.points)
    water_zone_version += 1
    water_zone_pending_edge_sync = (req.source or "web") != "edge"
    _save_water_zone_cache()
    await broadcast_ws({
        "type": "WATER_ZONE_UPDATED",
        "water_zone": water_zone_points,
        "version": water_zone_version,
        "timestamp": _vn_now_str(),
    })
    return {
        "status": "SUCCESS",
        "message": "Đã lưu vùng nước thành công!",
        "points": water_zone_points,
        "version": water_zone_version,
        "pending_edge_sync": water_zone_pending_edge_sync,
    }


@app.post("/api/config/water-zone/auto-detect")
async def auto_detect_water_zone():
    global water_zone_points, water_zone_version, water_zone_pending_edge_sync
    water_zone_points = _normalize_water_points([(0.06, 0.45), (0.38, 0.43), (0.68, 0.44), (0.95, 0.46), (0.97, 0.95), (0.03, 0.95)])
    water_zone_version += 1
    water_zone_pending_edge_sync = True
    _save_water_zone_cache()
    await broadcast_ws({
        "type": "WATER_ZONE_UPDATED",
        "water_zone": water_zone_points,
        "version": water_zone_version,
        "timestamp": _vn_now_str(),
    })
    return {
        "status": "SUCCESS",
        "points": water_zone_points,
        "version": water_zone_version,
        "pending_edge_sync": water_zone_pending_edge_sync,
    }


@app.get("/api/alerts")
def get_alerts():
    return {"alerts": alert_history}


@app.get("/api/videos")
def list_videos():
    return {"videos": recorded_videos}


async def _complete_simulated_recording(incident_id: str, station_id: str, station_name: str, created_at: str):
    global current_threat_level
    await asyncio.sleep(10.0)
    current_threat_level = "SAFE"

    rec_item = {
        "id": incident_id,
        "filename": f"{incident_id}.webm",
        "station_id": station_id,
        "station_name": station_name,
        "created_at": created_at,
        "duration": 20.0,
        "fall_time_offset": 10.0,
        "fall_ratio": 0.5,
        "size_mb": 2.5,
        "is_test": True,
        "simulation": True,
        "video_url": f"sim://{incident_id}",
        "web_video_url": f"sim://{incident_id}",
    }
    recorded_videos.insert(0, rec_item)
    del recorded_videos[30:]

    for item in alert_history:
        if item.get("id") == incident_id:
            item["video_status"] = "READY"
            break

    await broadcast_ws({
        "type": "VIDEO_RECORDED",
        "id": incident_id,
        "alert_id": incident_id,
        "video_url": f"sim://{incident_id}",
        "web_video_url": f"sim://{incident_id}",
        "duration": 20.0,
        "fall_ratio": 0.5,
        "timestamp": created_at,
        "simulation": True,
    })


@app.post("/api/test/trigger-fall")
async def trigger_simulated_fall(req: TriggerSimRequest | None = None):
    global current_threat_level
    station_id = req.station_id if req else "cam-dbt-dt609"
    station_name = req.station_name if req else "Trạm CamIP — Điểm khảo sát 2 (ĐT609 Phong Thử)"

    incident_id = f"sim_fall_{int(time.time())}"
    created_at = _vn_now_str()
    current_threat_level = "CRITICAL"

    alert_event = {
        "id": incident_id,
        "type": "WATER_FALL_DETECTED",
        "title": "[MÔ PHỎNG] PHÁT HIỆN NGƯỜI RƠI XUỐNG NƯỚC!",
        "message": f"Kích hoạt kịch bản tại {station_name}. Đang thu 10s trước & 10s sau...",
        "track_id": 99,
        "confidence": 0.98,
        "timestamp": created_at,
        "station_id": station_id,
        "station_name": station_name,
        "video_url": f"sim://{incident_id}",
        "web_video_url": f"sim://{incident_id}",
        "video_status": "RECORDING",
        "is_test": True,
        "simulation": True,
    }
    alert_history.insert(0, alert_event)
    await broadcast_ws(alert_event)
    asyncio.create_task(_complete_simulated_recording(incident_id, station_id, station_name, created_at))
    return {"status": "SUCCESS", "alert": alert_event}


def _save_alerts_cache() -> None:
    try:
        with open(ALERTS_CACHE_FILE, "w", encoding="utf-8") as f:
            json.dump(alert_history[:50], f, ensure_ascii=False)
    except Exception:
        pass


if os.path.exists(ALERTS_CACHE_FILE):
    try:
        with open(ALERTS_CACHE_FILE, "r", encoding="utf-8") as f:
            saved_alerts = json.load(f)
        if isinstance(saved_alerts, list) and saved_alerts:
            alert_history = saved_alerts[:50]
    except Exception:
        pass


def _collect_all_data_sync() -> None:
    """Thu thập ngầm toàn bộ dữ liệu thủy văn + cộng đồng, lưu bền vững vào Database và cập nhật RAM cache."""
    try:
        sync_res = hydrology_service.sync_to_database(backfill_days=7)
        snap = hydrology_service.get_hydrology_snapshot()
        default_keys = ["hoi-an", "ai-nghia", "cau-lau", "thanh-my", "nong-son", "giao-thuy", "cam-le"]
        hist = hydrology_service.get_hydrology_history(default_keys, hours=24)
        comm = hydrology_service.list_community_reports()
        collected_data_cache.update({
            "hydrology_snapshot": snap,
            "hydrology_history_24h": hist,
            "community_reports": comm,
            "db_stats": sync_res.get("db_stats"),
            "collected_at": _vn_now_str(),
            "collected_epoch": time.time(),
        })
        print(
            f"[Collector] Đã lưu {sync_res.get('saved_rows', 0)} bản ghi vào DB "
            f"({sync_res.get('db_stats', {}).get('backend', 'sqlite')}: "
            f"{sync_res.get('db_stats', {}).get('total_rows', 0)} tổng) lúc {collected_data_cache['collected_at']}"
        )
    except Exception as exc:
        print(f"[Collector] Lỗi thu thập định kỳ: {exc}")


async def _background_collector_loop() -> None:
    # Nhường 8 giây đầu cho Uvicorn mở cổng và qua bước port-scan/healthcheck của Render
    await asyncio.sleep(8)
    while True:
        await asyncio.to_thread(_collect_all_data_sync)
        await asyncio.sleep(COLLECT_INTERVAL_SECONDS)


@app.on_event("startup")
async def _start_background_collector() -> None:
    asyncio.create_task(_background_collector_loop())


@app.get("/api/bootstrap")
def api_bootstrap():
    """Trả toàn bộ dữ liệu đã thu thập sẵn trong RAM chỉ với 1 request duy nhất (<10ms)."""
    snap = collected_data_cache.get("hydrology_snapshot")
    hist = collected_data_cache.get("hydrology_history_24h")
    comm = collected_data_cache.get("community_reports")
    if snap is None:
        _collect_all_data_sync()
        snap = collected_data_cache.get("hydrology_snapshot")
        hist = collected_data_cache.get("hydrology_history_24h")
        comm = collected_data_cache.get("community_reports")

    return {
        "status": get_status(),
        "alerts": alert_history,
        "videos": recorded_videos,
        "hydrology_snapshot": snap,
        "hydrology_history_24h": hist,
        "community_reports": comm,
        "esp_water_levels": get_esp_water_levels_payload(),
        "collected_at": collected_data_cache.get("collected_at") or _vn_now_str(),
    }


@app.get("/api/hydrology/snapshot")
def api_hydrology_snapshot():
    cached = collected_data_cache.get("hydrology_snapshot")
    if cached is not None and (time.time() - float(collected_data_cache.get("collected_epoch", 0.0)) < 180.0):
        return cached
    return hydrology_service.get_hydrology_snapshot()


@app.get("/api/hydrology/history")
def api_hydrology_history(keys: str = "hoi-an,ai-nghia,cau-lau", hours: int = 24):
    key_list = [k.strip() for k in keys.split(",") if k.strip()]
    cached_hist = collected_data_cache.get("hydrology_history_24h")
    if (
        hours == 24
        and isinstance(cached_hist, dict)
        and (time.time() - float(collected_data_cache.get("collected_epoch", 0.0)) < 180.0)
        and all(k in cached_hist for k in key_list)
    ):
        return {"series": {k: cached_hist[k] for k in key_list}, "source": "database"}
    return {"series": hydrology_service.get_hydrology_history(key_list, hours=hours), "source": "database"}


@app.get("/api/hydrology/db-stats")
def api_hydrology_db_stats():
    return hydrology_service.get_database_stats()


@app.get("/api/hydrology/community")
def api_list_community():
    if collected_data_cache.get("collected_epoch", 0.0) > 0:
        return {"reports": collected_data_cache.get("community_reports", [])}
    return {"reports": hydrology_service.list_community_reports()}


@app.post("/api/hydrology/community")
def api_create_community(req: CommunityReportRequest):
    if not req.name.strip() or not req.content.strip():
        raise HTTPException(status_code=400, detail="Vui lòng nhập tên và nội dung báo cáo")
    item = hydrology_service.add_community_report(req.name, req.content)
    collected_data_cache["community_reports"] = hydrology_service.list_community_reports()
    return {"status": "SUCCESS", "report": item}


@app.delete("/api/hydrology/community/{report_id}")
def api_delete_community(report_id: int):
    removed = hydrology_service.remove_community_report(report_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Không tìm thấy báo cáo")
    collected_data_cache["community_reports"] = hydrology_service.list_community_reports()
    return {"status": "SUCCESS"}


@app.websocket("/ws/alerts")
async def websocket_alerts(websocket: WebSocket):
    await websocket.accept()
    active_websockets.append(websocket)
    await websocket.send_text(json.dumps({
        "type": "CONNECTION_ESTABLISHED",
        "mode": "RASPI_LIVE" if _is_edge_online() else "CLOUD_SIMULATION",
        "raspi_tunnel_url": edge_station_state.get("tunnel_url", ""),
        "threat_level": current_threat_level,
        "water_zone": water_zone_points,
        "esp_water_levels": get_esp_water_levels_payload(),
        "timestamp": _vn_now_str(),
    }))
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        if websocket in active_websockets:
            active_websockets.remove(websocket)
    except Exception:
        if websocket in active_websockets:
            active_websockets.remove(websocket)


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)
