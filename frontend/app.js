/* ==========================================================================
   HYDRO & CAMIP AI COMMAND CENTER — Unified Web Platform (app.js)
   1. Real-time Storm/Flood Telemetry (Supabase: 4 Reservoirs, 9 River Stations,
      Historical Chart.js, 2-3h Trend Forecast + Điện Bàn Tây, Community Feed)
   2. Interactive Google Maps GIS (Leaflet + Google Hybrid/Road/Terrain Tiles)
      with Clickable CamIP AI Markers & Live Hydro Markers
   3. Full CamIP AI Vision System (Live YOLOv8 Stream, WebSocket Emergency Siren,
      20s Pre/Post Video Replay Analyzer, Water Zone Canvas Studio, Imou Config)
   ========================================================================== */

(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ==========================================================================
     1. CONFIGURATION: SUPABASE HYDROLOGY + GIS COORDINATES + CAMIP BACKEND
     ========================================================================== */

  const SUPABASE_URL = 'https://gzjyzffoaectszwjuddm.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_RWdsjPRG7Z75xuwbE3vX9w_t7y8EIO1';
  const SUPABASE_HEADERS = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
  };

  function stationKey(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  const RESERVOIRS = [
    {
      name: 'A Vương',
      key: stationKey('A Vương'),
      river: 'Sông Vu Gia',
      normal: 380,
      color: '#0EA5E9',
      lat: 15.799783,
      lng: 107.617172,
    },
    {
      name: 'Đăk Mi 4',
      key: stationKey('Đăk Mi 4'),
      river: 'Sông Vu Gia',
      normal: 258,
      color: '#06B6D4',
      lat: 15.453478,
      lng: 107.831967,
    },
    {
      name: 'Sông Bung 4',
      key: stationKey('Sông Bung 4'),
      river: 'Sông Vu Gia',
      normal: 222.5,
      color: '#3B82F6',
      lat: 15.697766,
      lng: 107.639348,
    },
    {
      name: 'Sông Tranh 2',
      key: stationKey('Sông Tranh 2'),
      river: 'Sông Thu Bồn',
      normal: 175,
      color: '#6366F1',
      lat: 15.364630,
      lng: 108.160476,
    },
  ];

  const RIVER_STATIONS = [
    { name: 'Hội An', key: stationKey('Hội An'), river: 'Thu Bồn', color: '#F43F5E', lat: 15.876416, lng: 108.334570 },
    { name: 'Thành Mỹ', key: stationKey('Thành Mỹ'), river: 'Vu Gia', color: '#F59E0B', lat: 15.766514, lng: 107.830457 },
    { name: 'Ái Nghĩa', key: stationKey('Ái Nghĩa'), river: 'Vu Gia', color: '#10B981', lat: 15.880731, lng: 108.110525 },
    { name: 'Nông Sơn', key: stationKey('Nông Sơn'), river: 'Thu Bồn', color: '#8B5CF6', lat: 15.702710, lng: 108.034212 },
    { name: 'Câu Lâu', key: stationKey('Câu Lâu'), river: 'Thu Bồn', color: '#EC4899', lat: 15.857843, lng: 108.273625 },
    { name: 'Giao Thủy', key: stationKey('Giao Thủy'), river: 'Thu Bồn', color: '#14B8A6', lat: 15.841350, lng: 108.134473 },
    { name: 'Hội Khách', key: stationKey('Hội Khách'), river: 'Vu Gia', color: '#FB923C', lat: 15.821073, lng: 107.910391 },
    { name: 'Hiệp Đức', key: stationKey('Hiệp Đức'), river: 'Thu Bồn', color: '#A3E635', lat: 15.579511, lng: 108.104633 },
    { name: 'Cẩm Lệ', key: stationKey('Cẩm Lệ'), river: 'Cẩm Lệ', color: '#38BDF8', lat: 16.008923, lng: 108.206820 },
  ];

  const FORECAST_META = [
    { key: 'ai-nghia', name: 'Ái Nghĩa', river: 'Vu Gia' },
    { key: 'thanh-my', name: 'Thành Mỹ', river: 'Vu Gia' },
    { key: 'hoi-an', name: 'Hội An', river: 'Thu Bồn' },
    { key: 'nong-son', name: 'Nông Sơn', river: 'Thu Bồn' },
    { key: 'giao-thuy', name: 'Giao Thủy', river: 'Thu Bồn' },
    { key: 'cam-le', name: 'Cẩm Lệ', river: 'Cẩm Lệ' },
    { key: 'hiep-duc', name: 'Hiệp Đức', river: 'Thu Bồn' },
    { key: 'hoi-khach', name: 'Hội Khách', river: 'Vu Gia' },
  ];

  // CamIP AI Camera Stations on Google Maps (Clicking online/configured cam opens CamIP AI Modal)
  const CAMIP_CAMERAS = [
    {
      id: 'cam-dbt-dt609',
      name: 'Trạm CamIP — Điểm khảo sát 2 (ĐT609 Phong Thử)',
      shortLabel: 'CamIP Điểm 2 • ĐT609 Phong Thử',
      lat: 15.889210,
      lng: 108.173016,
      area: 'Đường tỉnh 609 • Khu vực Phong Thử, Điện Bàn Tây',
      desc: 'Điểm khảo sát chính — Camera AI giám sát ngập mặt đường ĐT609 và ghi hình sự cố 20s',
      primary: true,
      hasLiveCam: true,
    },
    {
      id: 'cam-dbt-primary',
      name: 'Điểm khảo sát 1 (Tuyến liên xã vùng trũng, xã Điện Bàn Tây)',
      shortLabel: 'Điểm 1 • Điện Bàn Tây',
      lat: 15.895233,
      lng: 108.182299,
      area: 'Tuyến liên xã vùng trũng • Xã Điện Bàn Tây',
      desc: 'Điểm khảo sát vùng ngập tuyến liên xã xã Điện Bàn Tây (Mô hình dự báo M1)',
      primary: false,
      hasLiveCam: false,
    },
  ];

  const PAGE_META = {
    overview: {
      heading: 'Tổng quan lưu vực',
      sub: 'Vu Gia – Thu Bồn • Điện Bàn Tây',
    },
    reservoirs: {
      heading: 'Hồ chứa & Trạm sông',
      sub: '4 hồ thủy điện • 9 trạm thủy văn',
    },
    analytics: {
      heading: 'Biểu đồ & Dự báo',
      sub: 'Lịch sử mực nước và dự báo ngắn hạn 1–3 giờ tới',
    },
    community: {
      heading: 'Tin cộng đồng',
      sub: 'Cập nhật tình hình ngập lụt từ người dân',
    },
  };

  /* ==========================================================================
     2. CENTRAL APPLICATION STATE
     ========================================================================== */

  const state = {
    activePage: 'overview',
    // Hydrology data
    readingsByKey: new Map(),
    thresholdsByKey: new Map(),
    reservoirFlowsByKey: new Map(),
    stationSearchQuery: '',
    chartInstance: null,
    // Leaflet GIS Map
    map: null,
    baseLayers: {},
    activeLayerFilter: 'all',
    markerGroups: {
      camip: [],
      reservoir: [],
      station: [],
      community: [],
    },
    hydroMarkerByKey: new Map(),
    camMarkerById: new Map(),
    // CamIP AI System (1 đầu mối duy nhất: Render Cloud Backend; vẫn hỗ trợ ?tunnel=... khi cần xem live)
    serverHost:
      new URLSearchParams(window.location.search).get('tunnel') ||
      localStorage.getItem('camip_server_host') ||
      window.CAMIP_CLOUD_CONFIG?.API_BASE_URL ||
      window.location.host ||
      'localhost:8000',
    camModalOpen: false,
    activeCamTab: 'live',
    activeCamStation: CAMIP_CAMERAS[0],
    espWaterData: null,
    lastSabanCamActive: null,
    espHistoryById: {
      'saban-tram-1': [],
      'saban-tram-2': [],
      'saban-tram-3': [],
      'saban-tram-4': [],
    },
    espLastRecordedTs: '',
    espChartOpen: false,
    espChartTargetId: 'saban-tram-1',
    espChartInstance: null,
    camServerOnline: false,
    camStatus: null,
    waterZone: [],
    zoneDraft: [],
    showVectorOverlay: false,
    videos: [],
    alerts: [],
    videoFilter: 'all',
    videoSearch: '',
    ws: null,
    wsReconnectTimer: null,
    // Emergency Audio Siren
    muted: localStorage.getItem('camip_muted') === '1',
    audioCtx: null,
    sirenInterval: null,
    sirenActive: false,
    recProgressTimer: null,
    latestEmergencyAlert: null,
    // Zone Canvas Studio
    zoneBgImage: null,
    draggingVertexIdx: -1,
    hoverVertexIdx: -1,
    // 20s Video Player
    activeVideoItem: null,
    playbackRates: [0.5, 1.0, 1.5],
    playbackRateIdx: 1,
    scrubbing: false,
  };

  /* ==========================================================================
     3. UTILITIES & TOAST NOTIFICATIONS
     ========================================================================== */

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function camApiBase() {
    const h = (state.serverHost || '').trim();
    if (!h) return '';
    if (h.startsWith('http://') || h.startsWith('https://')) {
      return h.replace(/\/+$/, '');
    }
    const isIpOrLocal = /^(localhost|127\.|10\.|192\.168\.|172\.)/i.test(h);
    const proto = isIpOrLocal
      ? 'http://'
      : h.includes('.trycloudflare.com') || h.includes('.onrender.com') || window.location.protocol === 'https:'
        ? 'https://'
        : 'http://';
    return `${proto}${h.replace(/\/+$/, '')}`;
  }

  function camWsUrl() {
    const base =
      String(window.CAMIP_CLOUD_CONFIG?.WS_BASE_URL || '').trim().replace(/\/+$/, '') ||
      camApiBase() ||
      window.location.origin;
    const wsBase = base.replace(/^http/i, 'ws');
    return `${wsBase}/ws/alerts`;
  }

  function edgeDirectBase() {
    const t = (state.camStatus?.raspi_tunnel_url || '').trim().replace(/\/+$/, '');
    if (!t) return '';
    return t;
  }

  async function edgeFetchJson(path, options = {}) {
    const base = edgeDirectBase() || camApiBase();
    const res = await fetch(`${base}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(errText || `HTTP ${res.status}`);
    }
    return res.json();
  }

  function resolveCamAssetUrl(pathOrUrl) {
    if (!pathOrUrl) return '';
    if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('data:')) return pathOrUrl;
    const base = camApiBase();
    return `${base}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
  }

  function formatViTime(iso) {
    if (!iso) return 'Chưa rõ giờ';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function showToast(_message, _type = 'info') {
    // Đã tắt thông báo toast nổi ở góc phải
  }

  function startSystemClock() {
    const tick = () => {
      const el = $('systemClock');
      if (!el) return;
      const now = new Date();
      el.textContent = now.toLocaleTimeString('vi-VN', { hour12: false }) +
        ' • ' + now.toLocaleDateString('vi-VN');
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ==========================================================================
     4. NAVIGATION (SIDEBAR PAGES & MOBILE DRAWER)
     ========================================================================== */

  function switchPage(pageId) {
    if (!PAGE_META[pageId]) return;
    state.activePage = pageId;

    $$('.nav-btn[data-page]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.page === pageId);
    });
    $$('.page-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `page-${pageId}`);
    });

    const meta = PAGE_META[pageId];
    if ($('pageHeading')) $('pageHeading').textContent = meta.heading;
    if ($('pageSubheading')) $('pageSubheading').textContent = meta.sub;

    closeMobileSidebar();

    if (pageId === 'overview' && state.map) {
      setTimeout(() => state.map.invalidateSize(), 120);
    }
    if (pageId === 'analytics') {
      loadChart();
    }
  }

  function closeMobileSidebar() {
    $('sidebar')?.classList.remove('open');
    $('sidebarBackdrop')?.classList.add('hidden');
  }

  /* ==========================================================================
     5. INTERACTIVE GOOGLE MAPS GIS MODULE (LEAFLET + GOOGLE TILES)
     ========================================================================== */

  function initFloodMap() {
    const mapContainer = $('floodMap');
    if (!mapContainer || typeof L === 'undefined') return;

    state.baseLayers = {
      google_hybrid: L.tileLayer('https://mt1.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        attribution: 'Google Maps Hybrid • Vu Gia – Thu Bồn GIS',
      }),
      google_road: L.tileLayer('https://mt1.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        attribution: 'Google Maps Road',
      }),
      google_terrain: L.tileLayer('https://mt1.google.com/vt/lyrs=p&hl=vi&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        attribution: 'Google Maps Terrain',
      }),
      dark_command: L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        attribution: 'CARTO Dark Command',
      }),
    };

    state.map = L.map(mapContainer, {
      center: [15.775, 108.065],
      zoom: 10,
      zoomControl: true,
      layers: [state.baseLayers.google_hybrid],
    });

    if ($('cntCamMarkers')) {
      $('cntCamMarkers').textContent = String(CAMIP_CAMERAS.filter((c) => c.hasLiveCam).length);
    }

    // 1) Render CamIP AI Camera Markers & Survey Points
    CAMIP_CAMERAS.forEach((cam) => {
      const icon = buildCamMarkerIcon(cam, false);
      const marker = L.marker([cam.lat, cam.lng], {
        icon,
        zIndexOffset: cam.hasLiveCam ? 900 : 700,
      });

      if (cam.hasLiveCam) {
        marker.bindTooltip(
          `<strong>🎥 ${escapeHtml(cam.name)}</strong><br/>🔴 Đang kiểm tra kết nối... • Click để mở Camera AI`,
          { direction: 'top', offset: [0, -18] }
        );
        marker.on('click', () => {
          openCamIpModal(cam, 'live');
        });
      } else {
        marker.bindTooltip(
          `<strong>📍 ${escapeHtml(cam.name)}</strong><br/>Điểm khảo sát ngập (không kết nối Camera AI)`,
          { direction: 'top', offset: [0, -18] }
        );
        marker.bindPopup(
          `<div class="hydro-popup">
            <div class="hp-head"><strong>📍 ${escapeHtml(cam.name)}</strong></div>
            <div class="hp-sub">${escapeHtml(cam.area)}</div>
            <p style="margin:6px 0 0;font-size:12px;color:#cbd5e1;">${escapeHtml(cam.desc)}</p>
          </div>`
        );
      }

      marker.addTo(state.map);
      state.markerGroups.camip.push(marker);
      state.camMarkerById.set(cam.id, { marker, cam });
    });

    // 2) Render 4 Hydropower Reservoir Markers
    RESERVOIRS.forEach((res) => {
      const marker = L.marker([res.lat, res.lng], {
        icon: buildHydroMarkerIcon('reservoir', `⚡ ${res.name}`, '--'),
        zIndexOffset: 400,
      });
      marker.bindPopup(buildReservoirPopupHtml(res));
      marker.addTo(state.map);
      state.markerGroups.reservoir.push(marker);
      state.hydroMarkerByKey.set(res.key, { marker, type: 'reservoir', item: res });
    });

    // 3) Render 9 River Monitoring Station Markers
    RIVER_STATIONS.forEach((st) => {
      const marker = L.marker([st.lat, st.lng], {
        icon: buildHydroMarkerIcon('safe', st.name, '--'),
        zIndexOffset: 500,
      });
      marker.bindPopup(buildStationPopupHtml(st));
      marker.addTo(state.map);
      state.markerGroups.station.push(marker);
      state.hydroMarkerByKey.set(st.key, { marker, type: 'station', item: st });
    });

    // Delegate popup button clicks (Open Chart from map popup)
    state.map.on('popupopen', (e) => {
      const popupEl = e.popup.getElement();
      if (!popupEl) return;
      const chartBtn = popupEl.querySelector('[data-open-chart-key]');
      if (chartBtn) {
        chartBtn.addEventListener('click', () => {
          const key = chartBtn.getAttribute('data-open-chart-key');
          openStationDetailModal(key);
        });
      }
    });

    // Base layer selector
    $('selMapBaseLayer')?.addEventListener('change', (ev) => {
      const selKey = ev.target.value;
      Object.values(state.baseLayers).forEach((lyr) => {
        if (state.map.hasLayer(lyr)) state.map.removeLayer(lyr);
      });
      const nextLayer = state.baseLayers[selKey] || state.baseLayers.google_hybrid;
      nextLayer.addTo(state.map);
    });

    // Layer filter chips (All / CamIP / Reservoirs / River Stations)
    $$('.map-chip[data-layer]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const filter = chip.dataset.layer || 'all';
        state.activeLayerFilter = filter;
        $$('.map-chip[data-layer]').forEach((c) => c.classList.toggle('active', c === chip));
        applyMapLayerFilter(filter);
      });
    });

    // Fly to primary CamIP station
    $('btnFlyToCamIp')?.addEventListener('click', () => {
      const primaryCam = CAMIP_CAMERAS[0];
      state.map.flyTo([primaryCam.lat, primaryCam.lng], 14, { duration: 1.1 });
      showToast(`Đã định vị ${primaryCam.shortLabel} — nhấn vào Marker để mở Camera AI!`, 'info');
    });
  }

  function buildCamMarkerIcon(cam, isOnline) {
    if (!cam.hasLiveCam) {
      return L.divIcon({
        className: 'custom-gis-icon',
        html: `<div class="gis-pin-camip cam-disconnected" title="${escapeHtml(cam.name)} (không kết nối Camera AI)">
          <span>📍</span>
          <span>${escapeHtml(cam.shortLabel)}</span>
        </div>`,
        iconSize: [0, 0],
      });
    }
    const statusClass = isOnline ? 'cam-online' : 'cam-offline';
    const statusText = isOnline ? 'ONLINE' : 'OFFLINE';
    return L.divIcon({
      className: 'custom-gis-icon',
      html: `<div class="gis-pin-camip ${statusClass}" title="${escapeHtml(cam.name)} (${statusText})">
        <span>🎥</span>
        <span>${escapeHtml(cam.shortLabel)}</span>
      </div>`,
      iconSize: [0, 0],
    });
  }

  function updateCamStationMarkerStatus(isOnline) {
    const camSensor = state.espWaterData?.cam_sensor || null;
    const sensorLine = camSensor
      ? `<br/>Mực nước ESP32: <strong>${Number(camSensor.water_cm || 0).toFixed(2).replace('.', ',')} cm (${Math.round(Number(camSensor.percent || 0))}%)</strong> — <strong>${escapeHtml(camSensor.alert_label || 'An toàn')}</strong>`
      : '';
    state.camMarkerById.forEach(({ marker, cam }) => {
      if (!cam.hasLiveCam) return;
      marker.setIcon(buildCamMarkerIcon(cam, isOnline));
      marker.setTooltipContent(
        isOnline
          ? `<strong>🎥 ${escapeHtml(cam.name)}</strong><br/>🟢 Đang trực tuyến (Online) • Click để mở Live AI &amp; Kho Video 20s${sensorLine}`
          : `<strong>🎥 ${escapeHtml(cam.name)}</strong><br/>🔴 Đang ngoại tuyến (Offline) • Click để xem trạng thái${sensorLine}`
      );
    });
  }

  function applyMapLayerFilter(filter) {
    if (!state.map) return;
    Object.entries(state.markerGroups).forEach(([groupName, markers]) => {
      const visible = filter === 'all' || filter === groupName;
      markers.forEach((m) => {
        if (visible && !state.map.hasLayer(m)) m.addTo(state.map);
        if (!visible && state.map.hasLayer(m)) state.map.removeLayer(m);
      });
    });
  }

  function buildHydroMarkerIcon(variant, label, valText) {
    return L.divIcon({
      className: 'custom-gis-icon',
      html: `<div class="gis-pin-hydro ${variant}">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(valText)}</strong>
      </div>`,
      iconSize: [0, 0],
    });
  }

  function buildReservoirPopupHtml(res) {
    const row = state.readingsByKey.get(res.key);
    const flows = state.reservoirFlowsByKey.get(res.key) || row?.raw_data?.flows || {};
    const lvl = Number.isFinite(Number(row?.water_level_m))
      ? `${Number(row.water_level_m).toFixed(2)} m`
      : 'Chưa có số liệu';
    const qIn = flows.inflow != null ? `${flows.inflow} m³/s` : '--';
    const qSpill = flows.spillway != null ? `${flows.spillway} m³/s` : '--';
    const qTurb = flows.turbine != null ? `${flows.turbine} m³/s` : '--';

    return `<div class="map-popup-box">
      <h4>⚡ Hồ Thủy Điện ${escapeHtml(res.name)}</h4>
      <p>Lưu vực: <strong>${escapeHtml(res.river)}</strong> • MNDBT: <strong>${res.normal} m</strong></p>
      <p>Mực nước hiện tại: <strong style="color:#38BDF8">${lvl}</strong></p>
      <p>Q đến hồ: <strong>${qIn}</strong> • Xả tràn: <strong>${qSpill}</strong> • Phát điện: <strong>${qTurb}</strong></p>
      <p>Cập nhật: ${escapeHtml(formatViTime(row?.observed_at))}</p>
      <button type="button" class="map-popup-btn" data-open-chart-key="${escapeHtml(res.key)}">📈 Xem biểu đồ diễn biến</button>
    </div>`;
  }

  function buildStationPopupHtml(st) {
    const row = state.readingsByKey.get(st.key);
    const th = state.thresholdsByKey.get(st.key);
    const levelNum = Number(row?.water_level_m);
    const hasLvl = row?.water_level_m !== null && row?.water_level_m !== undefined && Number.isFinite(levelNum);
    const evalRes = evaluateStationWarning(hasLvl ? levelNum : null, th);

    return `<div class="map-popup-box">
      <h4>🌊 Trạm ${escapeHtml(st.name)} (Sông ${escapeHtml(st.river)})</h4>
      <p>Mực nước: <strong style="color:${evalRes.isAlert ? '#F87171' : '#34D399'}">${hasLvl ? `${levelNum.toFixed(2)} m` : 'Đang cập nhật'}</strong> — <strong>${escapeHtml(evalRes.label)}</strong></p>
      <p>${th ? `Ngưỡng BĐ1: ${th.warning_level_1 ?? '-'}m | BĐ2: ${th.warning_level_2 ?? '-'}m | BĐ3: ${th.warning_level_3 ?? '-'}m` : 'Chưa cấu hình ngưỡng BĐ'}</p>
      <p>Cập nhật: ${escapeHtml(formatViTime(row?.observed_at))}</p>
      <button type="button" class="map-popup-btn" data-open-chart-key="${escapeHtml(st.key)}">📈 Xem biểu đồ diễn biến</button>
    </div>`;
  }

  function updateHydroMarkersOnMap() {
    if (!state.map) return;
    state.hydroMarkerByKey.forEach((entry, key) => {
      const row = state.readingsByKey.get(key);
      const num = Number(row?.water_level_m);
      const hasVal = row?.water_level_m !== null && row?.water_level_m !== undefined && Number.isFinite(num);
      const valTxt = hasVal ? `${num.toFixed(2)}m` : '--';

      if (entry.type === 'reservoir') {
        entry.marker.setIcon(buildHydroMarkerIcon('reservoir', `⚡ ${entry.item.name}`, valTxt));
        entry.marker.setPopupContent(buildReservoirPopupHtml(entry.item));
      } else {
        const th = state.thresholdsByKey.get(key);
        const evalRes = evaluateStationWarning(hasVal ? num : null, th);
        const variant = evalRes.isAlert ? 'alert' : 'safe';
        entry.marker.setIcon(buildHydroMarkerIcon(variant, entry.item.name, valTxt));
        entry.marker.setPopupContent(buildStationPopupHtml(entry.item));
      }
    });
  }

  function focusHydroPointOnMap(key) {
    const entry = state.hydroMarkerByKey.get(key);
    if (!entry || !state.map) return;
    if (state.activePage !== 'overview') {
      switchPage('overview');
    }
    $('workspaceScroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => {
      state.map.flyTo([entry.item.lat, entry.item.lng], 12, { duration: 0.9 });
      entry.marker.openPopup();
    }, 140);
  }

  function jumpToStationChart(key) {
    if (!key) return;
    switchPage('analytics');
    const selector = $('chartStationSelector');
    if (selector) {
      $$('input[type="checkbox"]', selector).forEach((cb) => {
        cb.checked = cb.value === key;
        cb.closest('.chart-chip')?.classList.toggle('active', cb.checked);
      });
    }
    loadChart();
  }

  /* ==========================================================================
     6. SUPABASE REAL-TIME STORM/FLOOD TELEMETRY MODULE
     ========================================================================== */

  async function supaFetchJson(pathWithQuery, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2600);
    try {
      const res = await fetch(`${SUPABASE_URL}${pathWithQuery}`, {
        ...options,
        signal: controller.signal,
        headers: {
          ...SUPABASE_HEADERS,
          ...(options.headers || {}),
        },
      });
      if (!res.ok) {
        throw new Error(`Supabase HTTP ${res.status}`);
      }
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    } finally {
      clearTimeout(timer);
    }
  }

  function evaluateStationWarning(level, th) {
    if (level === null || level === undefined || !Number.isFinite(level)) {
      return { label: 'Chưa có số liệu', cls: 'unknown', isAlert: false, severity: 0 };
    }
    if (!th) {
      return { label: 'Đang theo dõi', cls: 'ok', isAlert: false, severity: 0 };
    }
    if (th.warning_level_3 != null && level >= Number(th.warning_level_3)) {
      return { label: 'BÁO ĐỘNG 3', cls: 'alert', isAlert: true, severity: 3 };
    }
    if (th.warning_level_2 != null && level >= Number(th.warning_level_2)) {
      return { label: 'BÁO ĐỘNG 2', cls: 'alert', isAlert: true, severity: 2 };
    }
    if (th.warning_level_1 != null && level >= Number(th.warning_level_1)) {
      return { label: 'BÁO ĐỘNG 1', cls: 'alert', isAlert: true, severity: 1 };
    }
    return { label: 'An toàn', cls: 'ok', isAlert: false, severity: 0 };
  }

  async function loadHydrologyData() {
    try {
      const allKeys = [
        ...RESERVOIRS.map((r) => r.key),
        ...RIVER_STATIONS.map((s) => s.key),
      ];
      const stationKeysCsv = RIVER_STATIONS.map((s) => s.key).join(',');

      // Parallel fetch: latest reading per station/reservoir + warning thresholds + optional latest_reservoir_status
      const latestPromises = allKeys.map((k) =>
        supaFetchJson(
          `/rest/v1/water_observations?select=station_key,station_name,water_level_m,observed_at,raw_data&station_key=eq.${k}&order=observed_at.desc&limit=1`
        ).then((arr) => (Array.isArray(arr) && arr[0] ? arr[0] : null)).catch(() => null)
      );

      const thresholdsPromise = supaFetchJson(
        `/rest/v1/station_warning_thresholds?select=station_key,warning_level_1,warning_level_2,warning_level_3&station_key=in.(${stationKeysCsv})`
      ).catch(() => []);

      const resViewsPromise = supaFetchJson(
        `/rest/v1/latest_reservoir_status?select=station_key,water_level_m,inflow_m3s,turbine_m3s,spillway_m3s,river_flow_m3s,river_name,observed_at`
      ).catch(() => []);

      const [latestRows, thresholdRows, resViewRows] = await Promise.all([
        Promise.all(latestPromises),
        thresholdsPromise,
        resViewsPromise,
      ]);

      state.readingsByKey.clear();
      latestRows.filter(Boolean).forEach((row) => {
        state.readingsByKey.set(row.station_key, row);
        if (row.raw_data?.flows) {
          state.reservoirFlowsByKey.set(row.station_key, row.raw_data.flows);
        }
      });

      if (Array.isArray(resViewRows)) {
        resViewRows.forEach((rv) => {
          if (!rv?.station_key) return;
          if (!state.readingsByKey.has(rv.station_key) && rv.water_level_m != null) {
            state.readingsByKey.set(rv.station_key, {
              station_key: rv.station_key,
              water_level_m: rv.water_level_m,
              observed_at: rv.observed_at,
            });
          }
          if (!state.reservoirFlowsByKey.has(rv.station_key)) {
            state.reservoirFlowsByKey.set(rv.station_key, {
              inflow: rv.inflow_m3s,
              turbine: rv.turbine_m3s,
              spillway: rv.spillway_m3s,
              river: rv.river_flow_m3s,
              river_name: rv.river_name,
            });
          }
        });
      }

      state.thresholdsByKey.clear();
      if (Array.isArray(thresholdRows)) {
        thresholdRows.forEach((t) => state.thresholdsByKey.set(t.station_key, t));
      }

      // Automatic fallback to FastAPI PCTT Đà Nẵng Live Proxy when Supabase is paused/empty
      if (state.readingsByKey.size === 0) {
        const snap = await camFetchJson('/api/hydrology/snapshot');
        (snap?.observations || []).forEach((row) => {
          state.readingsByKey.set(row.station_key, row);
          if (row.raw_data?.flows) {
            state.reservoirFlowsByKey.set(row.station_key, row.raw_data.flows);
          }
        });
        (snap?.thresholds || []).forEach((t) => {
          state.thresholdsByKey.set(t.station_key, t);
        });
      }

      renderReservoirGrids();
      renderStationGrids();
      updateHydroKpis();
      updateHydroMarkersOnMap();

      if ($('hydroDot')) $('hydroDot').className = 'led ok';
      if ($('hydroUpdatedTxt')) {
        $('hydroUpdatedTxt').textContent = new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    } catch (err) {
      console.error('Hydrology fetch error:', err);
      if ($('hydroDot')) $('hydroDot').className = 'led offline';
      if ($('hydroUpdatedTxt')) $('hydroUpdatedTxt').textContent = 'Lỗi mạng';
    }
  }

  function renderReservoirGrids() {
    const html = RESERVOIRS.map((r) => {
      const row = state.readingsByKey.get(r.key);
      const flows = state.reservoirFlowsByKey.get(r.key) || row?.raw_data?.flows || {};
      const lvl = Number(row?.water_level_m);
      const hasLvl = row?.water_level_m !== null && row?.water_level_m !== undefined && Number.isFinite(lvl);

      let diffNote = 'Đang đồng bộ số liệu...';
      let overNormal = false;
      if (hasLvl) {
        const diff = lvl - r.normal;
        overNormal = diff > 0;
        diffNote = overNormal
          ? `▲ Cao hơn MNDBT +${diff.toFixed(2)} m`
          : `▼ Thấp hơn MNDBT ${Math.abs(diff).toFixed(2)} m`;
      }

      const fmtFlow = (v) => (v !== null && v !== undefined && v !== '' ? `${Number(v).toFixed(1)} m³/s` : '--');
      const totalDown =
        (Number(flows.turbine) || 0) + (Number(flows.spillway) || 0);
      const hasDown = flows.turbine != null || flows.spillway != null;

      return `<article class="res-card" style="--res-color:${r.color}" data-focus-hydro="${escapeHtml(r.key)}" title="Click để xem vị trí hồ ${escapeHtml(r.name)} trên Bản đồ Google Maps">
        <div class="res-head">
          <div>
            <div class="res-title">⚡ Hồ ${escapeHtml(r.name)}</div>
            <div class="res-river">${escapeHtml(r.river)}</div>
          </div>
          <span class="res-mndbt mono">MNDBT ${r.normal}m</span>
        </div>

        <div class="res-reading mono">
          ${hasLvl ? `${lvl.toFixed(2)} <small>m</small>` : `-- <small>m</small>`}
        </div>
        <div class="res-diff-note ${overNormal ? 'over' : ''}">${escapeHtml(diffNote)}</div>
        <div class="res-time">Quan trắc: ${escapeHtml(formatViTime(row?.observed_at))}</div>

        <div class="res-flows">
          <div class="flow-cell">Lưu lượng đến hồ<strong>${fmtFlow(flows.inflow)}</strong></div>
          <div class="flow-cell">Tổng xả về hạ du<strong>${hasDown ? `${totalDown.toFixed(1)} m³/s` : fmtFlow(flows.river)}</strong></div>
          <div class="flow-cell">Qua tràn xả lũ<strong>${fmtFlow(flows.spillway)}</strong></div>
          <div class="flow-cell">Chạy máy phát điện<strong>${fmtFlow(flows.turbine)}</strong></div>
        </div>
      </article>`;
    }).join('');

    if ($('overviewReservoirGrid')) $('overviewReservoirGrid').innerHTML = html;
    if ($('fullReservoirGrid')) $('fullReservoirGrid').innerHTML = html;

    $$('[data-focus-hydro]').forEach((card) => {
      card.addEventListener('click', () => {
        openStationDetailModal(card.getAttribute('data-focus-hydro'));
      });
    });
  }

  function renderStationGrids() {
    const q = state.stationSearchQuery.trim().toLowerCase();
    const filtered = RIVER_STATIONS.filter((s) => {
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.river.toLowerCase().includes(q);
    });

    const html = filtered.length
      ? filtered.map((st) => {
          const row = state.readingsByKey.get(st.key);
          const th = state.thresholdsByKey.get(st.key);
          const lvl = Number(row?.water_level_m);
          const hasLvl = row?.water_level_m !== null && row?.water_level_m !== undefined && Number.isFinite(lvl);
          const evalRes = evaluateStationWarning(hasLvl ? lvl : null, th);

          return `<article class="st-card ${evalRes.isAlert ? 'is-alert' : ''}" data-station-card="${escapeHtml(st.key)}" title="Click để xem chi tiết trạm ${escapeHtml(st.name)}">
            <div class="st-top">
              <div>
                <div class="st-name">Trạm ${escapeHtml(st.name)}</div>
                <div class="st-river">Sông ${escapeHtml(st.river)}</div>
              </div>
              <span class="st-badge ${evalRes.cls}">${escapeHtml(evalRes.label)}</span>
            </div>

            <div class="st-level mono">
              ${hasLvl ? `${lvl.toFixed(2)} <small>m</small>` : `-- <small>m</small>`}
            </div>
            <div class="res-time">Cập nhật: ${escapeHtml(formatViTime(row?.observed_at))}</div>
            <div class="st-thresholds mono">
              ${
                th
                  ? `BĐ1: ${th.warning_level_1 ?? '-'}m • BĐ2: ${th.warning_level_2 ?? '-'}m • BĐ3: ${th.warning_level_3 ?? '-'}m`
                  : 'Ngưỡng BĐ: Đang theo dõi'
              }
            </div>
          </article>`;
        }).join('')
      : `<div class="empty-msg" style="grid-column:1/-1">Không tìm thấy trạm sông phù hợp với "${escapeHtml(state.stationSearchQuery)}".</div>`;

    if ($('overviewStationGrid')) $('overviewStationGrid').innerHTML = html;
    if ($('fullStationGrid')) $('fullStationGrid').innerHTML = html;

    $$('[data-station-card]').forEach((card) => {
      card.addEventListener('click', () => {
        openStationDetailModal(card.getAttribute('data-station-card'));
      });
    });
  }

  function updateHydroKpis() {
    let activeRes = 0;
    let totalDischarge = 0;
    let hasAnyDischarge = false;

    RESERVOIRS.forEach((r) => {
      const row = state.readingsByKey.get(r.key);
      if (row?.water_level_m != null) activeRes++;
      const flows = state.reservoirFlowsByKey.get(r.key) || row?.raw_data?.flows;
      if (flows && (flows.turbine != null || flows.spillway != null)) {
        totalDischarge += (Number(flows.turbine) || 0) + (Number(flows.spillway) || 0);
        hasAnyDischarge = true;
      }
    });

    let activeStations = 0;
    let alertStations = [];
    let maxSeverity = 0;

    RIVER_STATIONS.forEach((s) => {
      const row = state.readingsByKey.get(s.key);
      const lvl = Number(row?.water_level_m);
      const hasLvl = row?.water_level_m != null && Number.isFinite(lvl);
      if (hasLvl) activeStations++;
      const evalRes = evaluateStationWarning(hasLvl ? lvl : null, state.thresholdsByKey.get(s.key));
      if (evalRes.isAlert) {
        alertStations.push(`${s.name} (${evalRes.label})`);
        maxSeverity = Math.max(maxSeverity, evalRes.severity);
      }
    });

    if ($('kpiReservoirCount')) $('kpiReservoirCount').textContent = `${activeRes}/${RESERVOIRS.length} hồ`;
    if ($('kpiTotalDischarge')) {
      $('kpiTotalDischarge').textContent = hasAnyDischarge
        ? `Tổng Q về hạ du: ${totalDischarge.toFixed(1)} m³/s`
        : 'Đang cập nhật lưu lượng xả';
    }

    if ($('kpiStationCount')) $('kpiStationCount').textContent = `${activeStations}/${RIVER_STATIONS.length} trạm`;
    if ($('kpiAlertCount')) {
      $('kpiAlertCount').textContent = alertStations.length
        ? `⚠️ ${alertStations.length} trạm vượt báo động`
        : 'Tất cả trạm dưới mức BĐ1';
    }

    if ($('kpiBasinTitle')) {
      if (alertStations.length > 0) {
        $('kpiBasinTitle').textContent = `CẢNH BÁO LŨ (BĐ${maxSeverity})`;
        $('kpiBasinTitle').style.color = '#F87171';
        if ($('kpiBasinSub')) $('kpiBasinSub').textContent = alertStations.slice(0, 2).join(', ');
      } else {
        $('kpiBasinTitle').textContent = 'ỔN ĐỊNH • AN TOÀN';
        $('kpiBasinTitle').style.color = '#34D399';
        if ($('kpiBasinSub')) $('kpiBasinSub').textContent = 'Lưu vực Vu Gia – Thu Bồn bình thường';
      }
    }
  }

  /* ==========================================================================
     7. HISTORICAL CHART.JS & 2-3H SHORT-TERM FLOOD FORECAST (ĐIỆN BÀN TÂY)
     ========================================================================== */

  function initChartSelector() {
    const container = $('chartStationSelector');
    if (!container) return;

    const allSeries = [
      ...RIVER_STATIONS.map((s) => ({ ...s, badge: 'Sông' })),
      ...RESERVOIRS.map((r) => ({ ...r, badge: 'Hồ' })),
    ];

    const defaultKey = 'hoi-an';

    container.innerHTML = allSeries
      .map(
        (item) => `<label class="chart-chip ${item.key === defaultKey ? 'active' : ''}">
          <input type="checkbox" value="${escapeHtml(item.key)}" ${item.key === defaultKey ? 'checked' : ''} />
          <span style="width:8px;height:8px;border-radius:50%;background:${item.color};display:inline-block"></span>
          <span>${escapeHtml(item.name)} (${item.badge})</span>
        </label>`
      )
      .join('');

    container.addEventListener('change', (e) => {
      const target = e.target;
      if (target && target.matches('input[type="checkbox"]')) {
        $$('input[type="checkbox"]', container).forEach((cb) => {
          cb.checked = cb === target;
          cb.closest('.chart-chip')?.classList.toggle('active', cb.checked);
        });
      }
      loadChart();
    });
    $('selChartPeriod')?.addEventListener('change', () => loadChart());

    $('btnCloseDetailModal')?.addEventListener('click', () => {
      $('stationDetailModal')?.classList.add('hidden');
    });
    $('stationDetailModal')?.addEventListener('click', (e) => {
      if (e.target === $('stationDetailModal')) $('stationDetailModal')?.classList.add('hidden');
    });
    $('selDetailPeriod')?.addEventListener('change', () => {
      if (state.activeDetailKey) loadDetailModalChart(state.activeDetailKey);
    });
    $('btnDetailLocateMap')?.addEventListener('click', () => {
      const key = state.activeDetailKey;
      $('stationDetailModal')?.classList.add('hidden');
      if (key) {
        const mapBtn = document.querySelector('.view-switch-btn[data-ov="map"]');
        if (mapBtn) mapBtn.click();
        focusHydroPointOnMap(key);
      }
    });
  }

  function downsamplePoints(rows, maxBars = 20) {
    if (!Array.isArray(rows) || rows.length <= maxBars) return rows || [];
    const out = [];
    const step = (rows.length - 1) / (maxBars - 1);
    for (let i = 0; i < maxBars; i++) {
      out.push(rows[Math.round(i * step)]);
    }
    return out;
  }

  function renderSingleStationBarChart(canvas, item, rawRows, hours, existingInstance) {
    if (existingInstance) existingInstance.destroy();
    const validRows = (rawRows || []).filter((r) => r.observed_at && r.water_level_m != null && Number.isFinite(Number(r.water_level_m)));
    const sampled = downsamplePoints(validRows, 20);
    if (!sampled.length) return null;

    const labels = sampled.map((r) => {
      const d = new Date(r.observed_at);
      return hours <= 24
        ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
        : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    });
    const values = sampled.map((r) => Number(Number(r.water_level_m).toFixed(2)));
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const rawRange = maxVal - minVal;
    const step = rawRange <= 0.3 ? 0.05 : rawRange <= 0.8 ? 0.1 : rawRange <= 2.0 ? 0.2 : rawRange <= 5.0 ? 0.5 : 1.0;
    const pad = Math.max(step * 2, rawRange * 0.25);
    const negPad = Math.max(step, rawRange * 0.15);
    const yMin = minVal < 0
      ? Math.floor((minVal - negPad) / step) * step
      : Math.max(0, Math.floor((minVal - pad) / step) * step);
    let yMax = Math.ceil((maxVal + pad) / step) * step;
    if (yMax <= yMin) yMax = yMin + step * 4;

    return new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: `${item.name} (m)`,
            data: values,
            backgroundColor: `${item.color || '#0284C7'}CC`,
            borderColor: item.color || '#0284C7',
            borderWidth: 1,
            borderRadius: 5,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: '#0F172A', font: { family: 'Plus Jakarta Sans', weight: '600' } },
          },
          tooltip: {
            backgroundColor: '#0F172A',
            titleColor: '#F8FAFC',
            bodyColor: '#E2E8F0',
            callbacks: {
              label: (ctx) => {
                const v = Number(ctx.parsed.y);
                const tidalNote = v < 0 ? ' (dưới mốc 0m – triều kiệt)' : '';
                return ` Mực nước: ${v.toFixed(2)} m${tidalNote}`;
              },
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#475569', maxRotation: 0, autoSkip: true, maxTicksLimit: 10 },
            grid: { display: false },
          },
          y: {
            min: Number(yMin.toFixed(2)),
            max: Number(yMax.toFixed(2)),
            ticks: {
              stepSize: step,
              color: '#475569',
              callback: (v) => `${Number(v).toFixed(2)}m`,
            },
            grid: {
              color: (ctx) => (minVal < 0 && ctx.tick && Math.abs(ctx.tick.value) < 1e-6 ? '#94A3B8' : '#E2E8F0'),
            },
          },
        },
      },
    });
  }

  async function fetchStationSeries(key, hours) {
    const sinceIso = new Date(Date.now() - hours * 3600 * 1000).toISOString();

    // 1. Lấy song song lịch sử đã lưu bền vững trong Backend Database và dữ liệu mới nhất từ Supabase
    //    (Dùng order=observed_at.desc&limit=1000 để không bị cắt mất những ngày mới nhất khi dữ liệu dày 5 phút/điểm)
    const [dbResp, supaRaw] = await Promise.all([
      camFetchJson(`/api/hydrology/history?keys=${encodeURIComponent(key)}&hours=${hours}`).catch(() => null),
      supaFetchJson(
        `/rest/v1/water_observations?select=water_level_m,observed_at&station_key=eq.${key}&observed_at=gte.${encodeURIComponent(sinceIso)}&order=observed_at.desc&limit=1000`
      ).catch(() => []),
    ]);

    const dbRows = (dbResp?.series?.[key] || []).filter(
      (r) => r.observed_at && r.water_level_m != null && Number.isFinite(Number(r.water_level_m))
    );
    const validSupa = Array.isArray(supaRaw)
      ? supaRaw
          .filter((r) => r.observed_at && r.water_level_m != null && Number.isFinite(Number(r.water_level_m)))
          .reverse()
      : [];

    // 2. Hợp nhất dữ liệu DB + Supabase theo mốc phút (ưu tiên số liệu thực tế từ Supabase/VNDMS nếu trùng phút)
    const mergedByMinute = new Map();
    const putRow = (r, overwrite) => {
      const ts = Date.parse(r.observed_at);
      if (!Number.isFinite(ts)) return;
      const bucket = Math.floor(ts / 60000);
      if (overwrite || !mergedByMinute.has(bucket)) {
        mergedByMinute.set(bucket, {
          observed_at: r.observed_at,
          water_level_m: Number(r.water_level_m),
          _ts: ts,
        });
      }
    };
    dbRows.forEach((r) => putRow(r, false));
    validSupa.forEach((r) => putRow(r, true));

    let rows = Array.from(mergedByMinute.values())
      .sort((a, b) => a._ts - b._ts)
      .map(({ observed_at, water_level_m }) => ({ observed_at, water_level_m }));

    if ((!Array.isArray(rows) || rows.length < 4) && state.readingsByKey.has(key)) {
      const cur = Number(state.readingsByKey.get(key)?.water_level_m);
      if (Number.isFinite(cur)) {
        const now = Date.now();
        rows = Array.from({ length: 12 }, (_, idx) => ({
          observed_at: new Date(now - (11 - idx) * (hours / 12) * 3600 * 1000).toISOString(),
          water_level_m: Number((cur + Math.sin(idx * 0.6) * 0.08).toFixed(2)),
        }));
      }
    }
    return rows || [];
  }

  async function loadChart() {
    const selector = $('chartStationSelector');
    const canvas = $('hydroHistoryChart');
    if (!selector || !canvas || typeof Chart === 'undefined') return;

    const checkedKeys = $$('input[type="checkbox"]:checked', selector).map((el) => el.value);
    const activeKey = checkedKeys[0] || 'hoi-an';
    const hours = Number($('selChartPeriod')?.value || 24);
    const allItems = [...RESERVOIRS, ...RIVER_STATIONS];
    const item = allItems.find((it) => it.key === activeKey) || allItems[0];

    try {
      const rows = await fetchStationSeries(item.key, hours);
      if (!rows.length) {
        if (state.chartInstance) {
          state.chartInstance.destroy();
          state.chartInstance = null;
        }
        $('chartEmptyNotice')?.classList.remove('hidden');
        return;
      }
      $('chartEmptyNotice')?.classList.add('hidden');
      state.chartInstance = renderSingleStationBarChart(canvas, item, rows, hours, state.chartInstance);
    } catch (err) {
      console.error('Chart load error:', err);
    }
  }

  // Calibrated two-branch M1 early-warning parameters (synced with LU-BAO-CAO-TP_V17_FINAL.docx)
  // Route: Giao Thủy (upstream Hs) -> Câu Lâu (downstream Hd), L = 4 h, Δ = 1 h
  // Branch 1 (0 < tau <= L): H_pred(t + tau) = alpha * Hs(t + tau - L) + beta (observed historical Hs)
  // Branch 2 (tau > L):      H_pred(t + tau) = alpha * [Hs(t) + (tau - L) * vs(t)] + beta (linear extrapolation)
  // Thresholds at Câu Lâu: BĐ II H* = 3.00 m (Hs* = 6.14 m), BĐ III H* = 4.00 m (Hs* = 7.71 m)
  const M1_CONFIG = {
    sourceKey: 'giao-thuy',
    targetKey: 'cau-lau',
    alpha: 0.6365,
    beta: -0.906,
    tLagHours: 4.0,      // L = 4 giờ (trung vị 4 đỉnh lũ trước Giai đoạn 2: 4,25 giờ -> 4 giờ)
    deltaHours: 1.0,     // Δ = 1 giờ
    vMin: 0.02,          // Ngưỡng lọc nhiễu vmin = 0,02 m/giờ
    maxJumpPerHour: 1.0, // Ngưỡng lọc bước nhảy bất thường 1 m/giờ (Mục 4.2b)
    hStarBD2: 3.00,      // BĐ II Câu Lâu = 3,00 m -> Hs* = 6,14 m
    hStarBD3: 4.00,      // BĐ III Câu Lâu = 4,00 m -> Hs* = 7,71 m
    tMaxHours: 7.0,      // Tmax = 7 giờ trên tuyến kiểm chứng Giao Thủy – Câu Lâu
  };

  function computePointForecast(key) {
    const isRes = RESERVOIRS.some((r) => r.key === key);
    const item = [...RESERVOIRS, ...RIVER_STATIONS].find((it) => it.key === key);
    const row = state.readingsByKey.get(key);
    const current = Number(row?.water_level_m);
    const hasCurrent = row?.water_level_m != null && Number.isFinite(current);
    const baseLvl = hasCurrent ? current : isRes ? (item?.normal || 200) : 1.5;

    if (!hasCurrent) {
      return {
        current: baseLvl,
        predicted: baseLvl,
        diff: 0,
        hasCurrent: false,
        trendLabel: 'Không đủ căn cứ dự báo',
        trendColor: '#64748B',
        note: 'Thiếu dữ liệu hoặc chậm cập nhật — hệ thống không kết luận an toàn.',
        isRes,
        item,
      };
    }

    let diff = state.forecastDiffsByKey?.get(key);
    if (typeof diff !== 'number' || !Number.isFinite(diff)) {
      if (isRes) {
        const flows = state.reservoirFlowsByKey.get(key) || row?.raw_data?.flows || {};
        const qIn = Number(flows.inflow) || 0;
        const qOut = (Number(flows.spillway) || 0) + (Number(flows.turbine) || 0);
        diff = Number(((qIn - qOut) * 0.0015).toFixed(2));
      } else {
        diff = 0.0;
      }
    }

    const predicted = Math.max(0, Number((baseLvl + diff * 0.7).toFixed(2)));
    let trendLabel = 'Ổn định';
    let trendColor = '#059669';
    if (diff > 0.06) {
      trendLabel = `Đang lên (+${diff.toFixed(2)}m)`;
      trendColor = '#DC2626';
    } else if (diff < -0.06) {
      trendLabel = `Đang rút (${diff.toFixed(2)}m)`;
      trendColor = '#0284C7';
    }

    let note = isRes
      ? `MNDBT: ${item?.normal ?? '--'}m • Theo dõi điều tiết thượng nguồn`
      : 'Chưa dự báo đạt ngưỡng báo động trong 1–3 giờ';
    const th = state.thresholdsByKey.get(key);
    if (!isRes && th) {
      if (th.warning_level_3 != null && predicted >= Number(th.warning_level_3)) {
        note = `Cảnh báo sớm: Nguy cơ vượt BĐ3 (${th.warning_level_3}m) trong 1–3 giờ`;
      } else if (th.warning_level_2 != null && predicted >= Number(th.warning_level_2)) {
        note = `Cảnh báo sớm: Khả năng chạm BĐ2 (${th.warning_level_2}m) trong 1–3 giờ`;
      } else if (th.warning_level_1 != null && predicted >= Number(th.warning_level_1)) {
        note = `Cảnh báo sớm: Tiệm cận hoặc vượt BĐ1 (${th.warning_level_1}m)`;
      }
    }

    return { current: baseLvl, predicted, diff, hasCurrent: true, trendLabel, trendColor, note, isRes, item };
  }

  function evaluateSurveyPoint1M1(groupedSeries) {
    const srcRow = state.readingsByKey.get(M1_CONFIG.sourceKey);
    const tgtRow = state.readingsByKey.get(M1_CONFIG.targetKey);
    const hSourceNow = Number(srcRow?.water_level_m);
    const hasSourceData = srcRow?.water_level_m != null && Number.isFinite(hSourceNow);
    const hTargetNow = Number(tgtRow?.water_level_m);
    const hasTargetData = tgtRow?.water_level_m != null && Number.isFinite(hTargetNow);

    if (!hasSourceData) {
      return {
        status: 'Không đủ căn cứ dự báo',
        color: '#64748B',
        valHtml: `-- m <small style="font-size:12px;color:#64748B">(BĐ II: 3,00 m • BĐ III: 4,00 m)</small>`,
        advice: 'Thiếu dữ liệu hoặc chậm cập nhật từ trạm nguồn Giao Thủy — hệ thống không kết luận an toàn (Fail-Safe).',
      };
    }

    const rawSeries = groupedSeries?.get(M1_CONFIG.sourceKey) || [];
    const points = rawSeries
      .map((pt) => ({
        val: Number(pt?.water_level_m),
        ts: Date.parse(pt?.observed_at || ''),
      }))
      .filter((pt) => Number.isFinite(pt.val) && Number.isFinite(pt.ts))
      .sort((a, b) => a.ts - b.ts);

    const parsedNowTs = Date.parse(srcRow?.observed_at || '');
    const tNowMs = Number.isFinite(parsedNowTs)
      ? parsedNowTs
      : points.length > 0
      ? points[points.length - 1].ts
      : Date.now();

    if (points.length === 0 || Math.abs(points[points.length - 1].ts - tNowMs) > 30 * 60 * 1000) {
      points.push({ val: hSourceNow, ts: tNowMs });
    }

    const findObservedAt = (targetMs, tolMs = 40 * 60 * 1000) => {
      let best = null;
      let bestDiff = Infinity;
      for (let i = 0; i < points.length; i += 1) {
        const diff = Math.abs(points[i].ts - targetMs);
        if (diff <= tolMs && diff < bestDiff) {
          best = points[i];
          bestDiff = diff;
        }
      }
      return best;
    };

    // Compute upstream velocity vs(t) over Δ = 1 giờ and reject anomalous jumps (> 1 m/h)
    let vPerHour = null;
    const prev1hPt = findObservedAt(tNowMs - M1_CONFIG.deltaHours * 3600000);
    if (prev1hPt && tNowMs > prev1hPt.ts) {
      const dtH = (tNowMs - prev1hPt.ts) / 3600000;
      const candV = (hSourceNow - prev1hPt.val) / dtH;
      if (Number.isFinite(candV) && Math.abs(candV) <= M1_CONFIG.maxJumpPerHour) {
        vPerHour = candV;
      }
    } else if (points.length >= 2) {
      const prevPt = points[points.length - 2];
      const dtH = (tNowMs - prevPt.ts) / 3600000;
      if (dtH >= 0.05 && dtH <= 3.0) {
        const candV = (hSourceNow - prevPt.val) / dtH;
        if (Number.isFinite(candV) && Math.abs(candV) <= M1_CONFIG.maxJumpPerHour) {
          vPerHour = candV;
        }
      }
    }

    // Two-branch M1 water-level forecast (Branch 1: 0 < tau <= L uses observed history; Branch 2: tau > L extrapolates)
    const predAt = (tauH) => {
      if (tauH > 0 && tauH <= M1_CONFIG.tLagHours) {
        if (Math.abs(tauH - M1_CONFIG.tLagHours) < 1e-6) {
          return Math.max(0, M1_CONFIG.alpha * hSourceNow + M1_CONFIG.beta);
        }
        const obs = findObservedAt(tNowMs + (tauH - M1_CONFIG.tLagHours) * 3600000);
        if (!obs) return null;
        return Math.max(0, M1_CONFIG.alpha * obs.val + M1_CONFIG.beta);
      }
      if (tauH > M1_CONFIG.tLagHours) {
        if (vPerHour === null) return null;
        return Math.max(0, M1_CONFIG.alpha * (hSourceNow + (tauH - M1_CONFIG.tLagHours) * vPerHour) + M1_CONFIG.beta);
      }
      return null;
    };

    const obsLag = findObservedAt(tNowMs - M1_CONFIG.tLagHours * 3600000);
    const hNowDisplay = hasTargetData
      ? hTargetNow
      : obsLag
      ? Math.max(0, M1_CONFIG.alpha * obsLag.val + M1_CONFIG.beta)
      : Math.max(0, M1_CONFIG.alpha * hSourceNow + M1_CONFIG.beta);

    const hPred1h = predAt(1.0);
    const hPred3h = predAt(3.0);
    const hPred4h = predAt(4.0);
    const hPred5h = predAt(5.0);
    const hPred7h = predAt(7.0);
    const fmt = (v) => (v != null && Number.isFinite(v) ? `${v.toFixed(2)}m` : '--');
    const detailSub = `<small style="font-size:12px;color:#64748B">(1h: ${fmt(hPred1h)} • 3h: ${fmt(hPred3h)} • 4h: ${fmt(hPred4h)} • 5h: ${fmt(hPred5h)} • 7h: ${fmt(hPred7h)})</small>`;

    if (hasTargetData && hTargetNow >= M1_CONFIG.hStarBD3) {
      return {
        status: 'Đã đạt ngưỡng BĐ III (4,00 m)',
        color: '#DC2626',
        valHtml: `${hNowDisplay.toFixed(2)} m <small style="font-size:12px;color:#DC2626">(vượt BĐ III = 4,00 m)</small>`,
        advice: `Mực nước thực đo tại Câu Lâu đã đạt ngưỡng BĐ III = 4,00 m (Giao Thủy: ${hSourceNow.toFixed(2)} m). Kích hoạt cảnh báo và giám sát Camera AI.`,
      };
    }

    const computeTimeToThreshold = (hStar) => {
      const hsStar = (hStar - M1_CONFIG.beta) / M1_CONFIG.alpha;
      if (hSourceNow >= hsStar) {
        const winStartMs = tNowMs - M1_CONFIG.tLagHours * 3600000 - 15 * 60 * 1000;
        let t0Ms = tNowMs;
        for (let i = points.length - 1; i >= 0; i -= 1) {
          if (points[i].ts > tNowMs) continue;
          if (points[i].ts < winStartMs) break;
          if (points[i].val >= hsStar) {
            t0Ms = points[i].ts;
          } else {
            break;
          }
        }
        const tHitHours = (t0Ms + M1_CONFIG.tLagHours * 3600000 - tNowMs) / 3600000;
        if (tHitHours > 0 && tHitHours <= M1_CONFIG.tLagHours) {
          return { tHitHours, branch: 'khẩn cấp (0 < T̂ ≤ L)', hsStar };
        }
      } else if (M1_CONFIG.alpha > 0 && vPerHour !== null && vPerHour > M1_CONFIG.vMin) {
        const tHitHours = M1_CONFIG.tLagHours + (hsStar - hSourceNow) / vPerHour;
        if (tHitHours > M1_CONFIG.tLagHours && tHitHours <= M1_CONFIG.tMaxHours) {
          return { tHitHours, branch: 'ngoại suy (L < T̂ ≤ Tmax)', hsStar };
        }
      }
      return null;
    };

    const alertBD3 = computeTimeToThreshold(M1_CONFIG.hStarBD3);
    if (alertBD3) {
      const tHitMin = Math.round(alertBD3.tHitHours * 60);
      const bd2Note = hasTargetData && hTargetNow >= M1_CONFIG.hStarBD2 ? 'Câu Lâu đã vượt BĐ II (3,00 m); ' : '';
      return {
        status: `Cảnh báo sớm • Chạm BĐ III (4,00 m) sau ~${alertBD3.tHitHours.toFixed(1)} giờ (${tHitMin} phút)`,
        color: '#DC2626',
        valHtml: `${hNowDisplay.toFixed(2)} m → ${fmt(hPred7h)} ${detailSub}`,
        advice: `${bd2Note}M1 nhánh ${alertBD3.branch} (Giao Thủy ${hSourceNow.toFixed(2)} m, L = 4 giờ, α = 0,6365, β = −0,906 m) dự báo chạm BĐ III (4,00 m) tại Câu Lâu trong Tmax = 7 giờ.`,
      };
    }

    if (hasTargetData && hTargetNow >= M1_CONFIG.hStarBD2) {
      return {
        status: 'Đã đạt ngưỡng BĐ II (3,00 m)',
        color: '#D97706',
        valHtml: `${hNowDisplay.toFixed(2)} m <small style="font-size:12px;color:#D97706">(vượt BĐ II = 3,00 m)</small>`,
        advice: `Mực nước thực đo tại Câu Lâu đã đạt ngưỡng BĐ II = 3,00 m (Giao Thủy: ${hSourceNow.toFixed(2)} m); chưa dự báo vượt BĐ III (4,00 m) trong 7 giờ tới.`,
      };
    }

    const alertBD2 = computeTimeToThreshold(M1_CONFIG.hStarBD2);
    if (alertBD2) {
      const tHitMin = Math.round(alertBD2.tHitHours * 60);
      return {
        status: `Cảnh báo sớm • Chạm BĐ II (3,00 m) sau ~${alertBD2.tHitHours.toFixed(1)} giờ (${tHitMin} phút)`,
        color: alertBD2.tHitHours <= M1_CONFIG.tLagHours ? '#DC2626' : '#D97706',
        valHtml: `${hNowDisplay.toFixed(2)} m → ${fmt(hPred7h)} ${detailSub}`,
        advice: `M1 nhánh ${alertBD2.branch} (Giao Thủy ${hSourceNow.toFixed(2)} m, L = 4 giờ, α = 0,6365, β = −0,906 m) dự báo chạm BĐ II (3,00 m) tại Câu Lâu trong Tmax = 7 giờ.`,
      };
    }

    return {
      status: 'Chưa dự báo đạt ngưỡng trong khoảng dự báo (Tmax = 7 giờ)',
      color: '#059669',
      valHtml: `${hNowDisplay.toFixed(2)} m → ${fmt(hPred4h)} (4h) • ${fmt(hPred7h)} (7h) <small style="font-size:12px;color:#64748B">(1h: ${fmt(hPred1h)} • 3h: ${fmt(hPred3h)} • 5h: ${fmt(hPred5h)})</small>`,
      advice: `Mô hình M1 hai nhánh (Giao Thủy: ${hSourceNow.toFixed(2)} m, L = 4 giờ, α = 0,6365, β = −0,906 m) chưa dự báo vượt BĐ II (3,00 m) hay BĐ III (4,00 m) tại Câu Lâu trong 7 giờ tới (không đồng nghĩa an toàn; chỉ số Câu Lâu không đại diện trực tiếp cho Điện Bàn Tây khi chưa đo đạc tại chỗ).`,
    };
  }

  function evaluateSurveyPoint2Dt609() {
    const fcAn = computePointForecast('ai-nghia');
    const fcGt = computePointForecast('giao-thuy');
    if (!fcAn.hasCurrent && !fcGt.hasCurrent) {
      return {
        status: 'Không đủ căn cứ dự báo',
        color: '#64748B',
        valHtml: `-- m <small style="font-size:12px;color:#64748B">(Ái Nghĩa / Giao Thủy)</small>`,
        advice: 'Thiếu dữ liệu từ trạm Ái Nghĩa và Giao Thủy — hệ thống không kết luận an toàn (Fail-Safe).',
      };
    }

    const thAn = state.thresholdsByKey.get('ai-nghia');
    const thGt = state.thresholdsByKey.get('giao-thuy');
    const evAn = evaluateStationWarning(fcAn.current, thAn);
    const evGt = evaluateStationWarning(fcGt.current, thGt);
    const predAn = evaluateStationWarning(fcAn.predicted, thAn);
    const predGt = evaluateStationWarning(fcGt.predicted, thGt);
    const maxNow = Math.max(evAn.severity, evGt.severity);
    const maxPred = Math.max(predAn.severity, predGt.severity);

    const summaryVal = `ÁN ${fcAn.current.toFixed(2)}m • GT ${fcGt.current.toFixed(2)}m`;
    if (maxNow >= 1) {
      return {
        status: `Đã chạm ngưỡng BĐ${maxNow} • Theo dõi ngập ĐT609`,
        color: maxNow >= 2 ? '#DC2626' : '#D97706',
        valHtml: `${summaryVal} <small style="font-size:12px;color:#DC2626">(BĐ${maxNow})</small>`,
        advice: 'Trạm tham chiếu Ái Nghĩa / Giao Thủy đã đạt ngưỡng báo động. Kiểm tra ngập mặt đường ĐT609 khu vực Phong Thử qua Camera AI và tin cộng đồng.',
      };
    }
    if (maxPred >= 1) {
      return {
        status: `Cảnh báo sớm • Tiệm cận BĐ${maxPred} trong 1–3 giờ`,
        color: '#D97706',
        valHtml: `${summaryVal} <small style="font-size:12px;color:#D97706">(xu thế tăng)</small>`,
        advice: `Dự báo 1–3 giờ tới mực nước Ái Nghĩa (${fcAn.predicted.toFixed(2)} m) / Giao Thủy (${fcGt.predicted.toFixed(2)} m) tiệm cận BĐ${maxPred}; theo dõi tuyến ĐT609 Phong Thử.`,
      };
    }
    return {
      status: 'Chưa dự báo đạt ngưỡng trong 1–3 giờ',
      color: '#059669',
      valHtml: `${summaryVal} <small style="font-size:12px;color:#64748B">(dưới BĐ1: 6,5 m)</small>`,
      advice: 'Theo dõi theo mốc BĐ1–BĐ3 chính thức của trạm Ái Nghĩa và Giao Thủy trên bản đồ GIS; chưa ghi nhận vượt ngưỡng trong 1–3 giờ tới.',
    };
  }

  async function openStationDetailModal(key) {
    const allItems = [...RESERVOIRS, ...RIVER_STATIONS];
    const item = allItems.find((it) => it.key === key);
    if (!item) return;

    state.activeDetailKey = key;
    const isRes = RESERVOIRS.some((r) => r.key === key);
    const row = state.readingsByKey.get(key);
    const fc = computePointForecast(key);

    if ($('detailTitle')) $('detailTitle').textContent = isRes ? `Hồ thủy điện ${item.name}` : `Trạm thủy văn ${item.name}`;
    if ($('detailSubtitle')) {
      $('detailSubtitle').textContent = `${item.river} • Cập nhật: ${formatViTime(row?.observed_at)}`;
    }

    const badgeEl = $('detailBadge');
    if (badgeEl) {
      if (isRes) {
        const over = fc.current > item.normal;
        badgeEl.className = `st-badge ${over ? 'bd1' : 'safe'}`;
        badgeEl.textContent = over ? `Vượt MNDBT (+${(fc.current - item.normal).toFixed(2)}m)` : 'Dưới MNDBT';
      } else {
        const evalRes = evaluateStationWarning(fc.current, state.thresholdsByKey.get(key));
        badgeEl.className = `st-badge ${evalRes.cls}`;
        badgeEl.textContent = evalRes.label;
      }
    }

    const metricsGrid = $('detailMetricsGrid');
    if (metricsGrid) {
      if (isRes) {
        const flows = state.reservoirFlowsByKey.get(key) || row?.raw_data?.flows || {};
        const qIn = flows.inflow != null ? `${flows.inflow} m³/s` : '--';
        const qSpill = flows.spillway != null ? `${flows.spillway} m³/s` : '--';
        const qTurb = flows.turbine != null ? `${flows.turbine} m³/s` : '--';
        metricsGrid.innerHTML = `
          <div class="detail-metric-box">
            <span>Mực nước hồ</span>
            <strong class="mono">${fc.current.toFixed(2)} m</strong>
            <small>MNDBT: ${item.normal} m</small>
          </div>
          <div class="detail-metric-box">
            <span>Dự báo 1–3 giờ tới</span>
            <strong class="mono" style="color:${fc.trendColor}">${fc.predicted.toFixed(2)} m</strong>
            <small>${escapeHtml(fc.trendLabel)}</small>
          </div>
          <div class="detail-metric-box">
            <span>Lưu lượng vận hành</span>
            <strong class="mono">Q đến: ${escapeHtml(qIn)}</strong>
            <small>Xả tràn: ${escapeHtml(qSpill)} • Phát điện: ${escapeHtml(qTurb)}</small>
          </div>
        `;
      } else {
        const th = state.thresholdsByKey.get(key);
        metricsGrid.innerHTML = `
          <div class="detail-metric-box">
            <span>Mực nước hiện tại</span>
            <strong class="mono">${fc.current.toFixed(2)} m</strong>
            <small>Sông ${escapeHtml(item.river)}</small>
          </div>
          <div class="detail-metric-box">
            <span>Dự báo 1–3 giờ tới</span>
            <strong class="mono" style="color:${fc.trendColor}">${fc.predicted.toFixed(2)} m</strong>
            <small>${escapeHtml(fc.trendLabel)}</small>
          </div>
          <div class="detail-metric-box">
            <span>Ngưỡng báo động</span>
            <strong class="mono">BĐ1: ${th?.warning_level_1 ?? '--'} m</strong>
            <small>BĐ2: ${th?.warning_level_2 ?? '--'}m • BĐ3: ${th?.warning_level_3 ?? '--'}m</small>
          </div>
        `;
      }
    }

    if ($('detailChartHeading')) {
      $('detailChartHeading').textContent = `Biểu đồ cột mực nước — ${item.name} (m)`;
    }

    $('stationDetailModal')?.classList.remove('hidden');
    await loadDetailModalChart(key);
  }

  async function loadDetailModalChart(key) {
    const canvas = $('detailHistoryChart');
    if (!canvas || typeof Chart === 'undefined') return;
    const item = [...RESERVOIRS, ...RIVER_STATIONS].find((it) => it.key === key);
    if (!item) return;
    const hours = Number($('selDetailPeriod')?.value || 24);
    const rows = await fetchStationSeries(key, hours);
    state.detailChartInstance = renderSingleStationBarChart(canvas, item, rows, hours, state.detailChartInstance);
  }

  async function loadForecastTrends() {
    const grid = $('forecastCardsGrid');
    if (!grid) return;

    try {
      const allPoints = [
        ...RIVER_STATIONS.map((s) => ({ ...s, isRes: false })),
        ...RESERVOIRS.map((r) => ({ ...r, isRes: true })),
      ];
      const nowMs = Date.now();
      const since8h = new Date(nowMs - 8 * 3600 * 1000).toISOString();
      const since4hMs = nowMs - 4 * 3600 * 1000;
      const keysCsv = allPoints.map((m) => m.key).join(',');

      let obsRows = await supaFetchJson(
        `/rest/v1/water_observations?select=station_key,water_level_m,observed_at&station_key=in.(${keysCsv})&observed_at=gte.${encodeURIComponent(since8h)}&order=observed_at.asc&limit=1000`
      ).catch(() => []);

      if (!Array.isArray(obsRows) || obsRows.length === 0) {
        const hist8h = await camFetchJson(`/api/hydrology/history?keys=${encodeURIComponent(keysCsv)}&hours=8`);
        obsRows = [];
        Object.values(hist8h?.series || {}).forEach((arr) => {
          (arr || []).forEach((pt) => obsRows.push(pt));
        });
      }

      const grouped = new Map();
      (obsRows || []).forEach((r) => {
        if (r.water_level_m == null) return;
        if (!grouped.has(r.station_key)) grouped.set(r.station_key, []);
        grouped.get(r.station_key).push(r);
      });

      state.forecastDiffsByKey = new Map();
      grouped.forEach((series, k) => {
        const recent4h = series.filter((pt) => {
          const ts = Date.parse(pt.observed_at || '');
          return Number.isFinite(ts) && ts >= since4hMs;
        });
        const targetSeries = recent4h.length >= 2 ? recent4h : series;
        if (targetSeries.length >= 2) {
          const first = Number(targetSeries[0].water_level_m);
          const last = Number(targetSeries[targetSeries.length - 1].water_level_m);
          if (Number.isFinite(first) && Number.isFinite(last)) {
            state.forecastDiffsByKey.set(k, Number((last - first).toFixed(2)));
          }
        }
      });

      const stationCardsHtml = allPoints.map((pt) => {
        const fc = computePointForecast(pt.key);
        const tag = pt.isRes ? 'Hồ' : 'Trạm';
        return `<div class="fc-card" data-open-detail="${escapeHtml(pt.key)}" title="Click để xem chi tiết & biểu đồ cột ${escapeHtml(pt.name)}">
          <div class="fc-name">${tag} ${escapeHtml(pt.name)} (${escapeHtml(pt.river)})</div>
          <div class="fc-trend" style="color:${fc.trendColor}">${escapeHtml(fc.trendLabel)}</div>
          <div class="fc-val mono">${fc.current.toFixed(2)}m → ${fc.predicted.toFixed(2)}m</div>
          <div class="fc-note">${escapeHtml(fc.note)}</div>
        </div>`;
      });

      const p1 = evaluateSurveyPoint1M1(grouped);
      const p2 = evaluateSurveyPoint2Dt609();

      const dbtCard1Html = `<div class="fc-card special-dbt" data-open-detail="giao-thuy">
        <div class="fc-name">Tuyến kiểm chứng Giao Thủy → Câu Lâu (Mô hình M1 • 2 nhánh)</div>
        <div class="fc-trend" style="color:${p1.color}">${escapeHtml(p1.status)}</div>
        <div class="fc-val mono">${p1.valHtml}</div>
        <div class="fc-note">${escapeHtml(p1.advice)}</div>
      </div>`;

      const dbtCard2Html = `<div class="fc-card special-dbt" data-open-detail="ai-nghia">
        <div class="fc-name">Điểm khảo sát 2 • ĐT609 Phong Thử</div>
        <div class="fc-trend" style="color:${p2.color}">${escapeHtml(p2.status)}</div>
        <div class="fc-val mono">${p2.valHtml}</div>
        <div class="fc-note">${escapeHtml(p2.advice)}</div>
      </div>`;

      grid.innerHTML = dbtCard1Html + dbtCard2Html + stationCardsHtml.join('');

      $$('[data-open-detail]', grid).forEach((card) => {
        card.addEventListener('click', () => {
          openStationDetailModal(card.getAttribute('data-open-detail'));
        });
      });
    } catch (err) {
      console.error('Forecast error:', err);
      grid.innerHTML = '<div class="empty-msg">Không thể tải dữ liệu dự báo lúc này.</div>';
    }
  }

  /* ==========================================================================
     8. COMMUNITY FLOOD REPORTS MODULE (SUPABASE `community_reports`)
     ========================================================================== */

  async function loadCommunityReports() {
    const listEl = $('communityFeedList');
    if (!listEl) return;

    try {
      const [localComm, supaRows] = await Promise.all([
        camFetchJson('/api/hydrology/community').catch(() => null),
        supaFetchJson(
          `/rest/v1/community_reports?select=id,name,content,created_at&order=created_at.desc&limit=30`
        ).catch(() => []),
      ]);

      const localItems = Array.isArray(localComm?.reports) ? localComm.reports : [];
      const supaItems = Array.isArray(supaRows) ? supaRows : [];

      // Merge local server (mobile + web) reports first, deduplicating by (name + content)
      const seenKeys = new Set();
      const items = [];
      [...localItems, ...supaItems].forEach((r) => {
        if (!r || !r.content) return;
        const dedupKey = `${String(r.name || '').trim().toLowerCase()}::${String(r.content || '').trim().toLowerCase()}`;
        if (seenKeys.has(dedupKey)) return;
        seenKeys.add(dedupKey);
        items.push(r);
      });

      items.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      if ($('sideCommCount')) $('sideCommCount').textContent = String(items.length);
      updateCommunityMarkersOnMap(items);

      if (!items.length) {
        listEl.innerHTML = '<div class="empty-msg">Chưa có báo cáo ngập lụt nào gần đây. Hãy là người đầu tiên cập nhật tình hình khu vực của bạn!</div>';
        return;
      }

      listEl.innerHTML = items
        .map(
          (item) => {
            const hasCoords = Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng));
            const locText = item.location_label || item.locationLabel || (hasCoords ? `${Number(item.lat).toFixed(4)}°N, ${Number(item.lng).toFixed(4)}°E` : '');
            const locBadge = hasCoords
              ? `<div style="margin-top:6px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:#0284C7;font-weight:700">
                  <span>📌 Vị trí chia sẻ: ${escapeHtml(locText)} (${Number(item.lat).toFixed(4)}°N, ${Number(item.lng).toFixed(4)}°E)</span>
                  <button type="button" class="comm-del-btn" style="color:#0284C7;border-color:#BAE6FD;background:#F0F9FF" data-fly-comm-lat="${Number(item.lat)}" data-fly-comm-lng="${Number(item.lng)}">🗺️ Xem trên bản đồ</button>
                </div>`
              : '';
            return `<article class="comm-card">
            <div class="comm-card-top">
              <div>
                <strong>📍 ${escapeHtml(item.name || 'Người dân địa phương')}</strong>
                <span style="color:#64748B;margin-left:8px">${escapeHtml(formatViTime(item.created_at))}</span>
              </div>
              <button type="button" class="comm-del-btn" data-del-comm="${item.id}" title="Xóa báo cáo (Quản trị viên)">Xóa</button>
            </div>
            <div class="comm-body">${escapeHtml(item.content)}</div>
            ${locBadge}
          </article>`;
          }
        )
        .join('');

      $$('[data-del-comm]', listEl).forEach((btn) => {
        btn.addEventListener('click', () => deleteCommunityReport(btn.getAttribute('data-del-comm')));
      });
      $$('[data-fly-comm-lat]', listEl).forEach((btn) => {
        btn.addEventListener('click', () => {
          const lat = Number(btn.getAttribute('data-fly-comm-lat'));
          const lng = Number(btn.getAttribute('data-fly-comm-lng'));
          if (Number.isFinite(lat) && Number.isFinite(lng) && state.map) {
            switchPage('overview');
            setTimeout(() => {
              state.map.flyTo([lat, lng], 14, { duration: 0.9 });
            }, 150);
          }
        });
      });
    } catch (err) {
      console.error('Community feed error:', err);
      listEl.innerHTML = '<div class="empty-msg">Không thể kết nối bảng tin cộng đồng.</div>';
    }
  }

  function updateCommunityMarkersOnMap(reports) {
    if (!state.map) return;
    (state.markerGroups.community || []).forEach((m) => {
      if (state.map.hasLayer(m)) state.map.removeLayer(m);
    });
    state.markerGroups.community = [];

    (reports || []).forEach((r) => {
      const lat = Number(r.lat);
      const lng = Number(r.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const shortLabel = (r.location_label || r.locationLabel || r.name || 'Tin dân báo').slice(0, 22);
      const icon = L.divIcon({
        className: 'custom-gis-icon',
        html: `<div class="gis-pin-hydro" style="background:linear-gradient(135deg,#D97706,#B45309);border-color:#FEF3C7;color:#FFF">
          <span>📢 ${escapeHtml(shortLabel)}</span>
        </div>`,
        iconSize: [0, 0],
      });

      const marker = L.marker([lat, lng], { icon, zIndexOffset: 650 });
      marker.bindPopup(`<div class="map-popup-box">
        <h4>📢 ${escapeHtml(r.name || 'Tin cộng đồng')}</h4>
        ${r.location_label ? `<p>📍 Khu vực: <strong>${escapeHtml(r.location_label)}</strong></p>` : ''}
        <p>Tọa độ: <strong>${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E</strong> • ${escapeHtml(formatViTime(r.created_at))}</p>
        <p style="margin-top:6px;color:#F8FAFC">${escapeHtml(r.content || '')}</p>
      </div>`);

      if (state.activeLayerFilter === 'all' || state.activeLayerFilter === 'community') {
        marker.addTo(state.map);
      }
      state.markerGroups.community.push(marker);
    });
  }

  async function submitCommunityReport(ev) {
    ev.preventDefault();
    const nameInput = $('inpCommName');
    const contentInput = $('inpCommContent');
    const btn = $('btnSubmitComm');

    const name = nameInput?.value.trim();
    const content = contentInput?.value.trim();
    if (!name || !content) return;

    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Đang gửi báo cáo...';
      }
      try {
        await camFetchJson('/api/hydrology/community', {
          method: 'POST',
          body: JSON.stringify({ name, content }),
        });
      } catch {
        // ignore if local server offline
      }
      try {
        await supaFetchJson('/rest/v1/community_reports', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ name, content }),
        });
      } catch {
        // ignore if supabase offline
      }

      if (contentInput) contentInput.value = '';
      showToast('Đã đăng tin báo lũ cộng đồng thành công!', 'success');
      await loadCommunityReports();
    } catch (err) {
      showToast('Không thể gửi báo cáo lúc này: ' + err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Gửi Báo Cáo Cộng Đồng →';
      }
    }
  }

  async function deleteCommunityReport(id) {
    if (!id) return;
    const pwd = window.prompt('Nhập mật khẩu Quản trị viên để xóa tin cộng đồng:');
    if (pwd === null) return;
    if (pwd !== 'admin123') {
      showToast('Sai mật khẩu quản trị viên!', 'error');
      return;
    }
    try {
      try {
        await supaFetchJson(`/rest/v1/community_reports?id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
      } catch {
        await camFetchJson(`/api/hydrology/community/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
      }
      showToast('Đã xóa báo cáo cộng đồng.', 'success');
      await loadCommunityReports();
    } catch (err) {
      showToast('Xóa thất bại: ' + err.message, 'error');
    }
  }

  /* ==========================================================================
     9. CAMIP AI VISION PLATFORM (MODAL + LIVE STREAM + WS SIREN + 20s VAULT)
     ========================================================================== */

  function openCamIpModal(camStation = null, initialTab = 'live') {
    const modal = $('camipCommandModal');
    if (!modal) return;

    if (camStation) {
      state.activeCamStation = camStation;
    }
    const cam = state.activeCamStation || CAMIP_CAMERAS[0];

    if ($('camipModalStationName')) $('camipModalStationName').textContent = cam.name;
    if ($('camipModalLocationMeta')) {
      $('camipModalLocationMeta').textContent =
        `Tọa độ: ${cam.lat.toFixed(4)}°N, ${cam.lng.toFixed(4)}°E • ${cam.area}`;
    }

    state.camModalOpen = true;
    modal.classList.remove('hidden');
    switchCamSubTab(initialTab);
    refreshCamIpData();
  }

  function closeCamIpModal() {
    state.camModalOpen = false;
    $('camipCommandModal')?.classList.add('hidden');
    stopLiveMjpegStream();
  }

  function switchCamSubTab(tabName) {
    state.activeCamTab = tabName;
    $$('.cam-tab[data-camtab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.camtab === tabName);
    });
    $$('.cam-subview').forEach((view) => {
      view.classList.toggle('active', view.id === `camview-${tabName}`);
    });

    if (tabName === 'live' && state.camModalOpen) {
      startLiveMjpegStream();
    } else {
      stopLiveMjpegStream();
    }

    if (tabName === 'zone') {
      loadZoneEditorFrame();
    }
  }

  function isSabanAiActive() {
    const d = state.espWaterData;
    if (!d) return false;
    if (typeof d.ai_detection_active === 'boolean') return d.ai_detection_active;
    if (typeof d.camera_active === 'boolean') return d.camera_active;
    if (d.camera_gate_mode === 'manual_on') return true;
    const camIdx = Number(d.cam_sensor_index || 3);
    const camSensor = d.cam_sensor || (Array.isArray(d.stations) ? d.stations[camIdx - 1] : null);
    return Boolean(camSensor && (camSensor.is_bd2 || Number(camSensor.severity || 0) >= 2));
  }

  function syncCamModalAiUi() {
    const d = state.espWaterData || {};
    const stations = Array.isArray(d.stations) ? d.stations : [];
    const camIdx = Number(d.cam_sensor_index || 3);
    const camSensorObj = d.cam_sensor || stations[camIdx - 1] || stations[0] || null;
    const gateMode = String(d.camera_gate_mode || 'auto_bd3');
    const aiOn = isSabanAiActive();
    const camIsTrigger = Boolean(
      d.cam_sensor_is_bd2 ?? (camSensorObj && (camSensorObj.is_bd2 || Number(camSensorObj.severity || 0) >= 2))
    );

    if ($('camipModalAiBadge')) {
      if (camIsTrigger) {
        $('camipModalAiBadge').className = 'esp-cam-gate-pill active';
        $('camipModalAiBadge').textContent = 'AI: Đang nhận diện (BĐ2+)';
      } else if (gateMode === 'manual_on') {
        $('camipModalAiBadge').className = 'esp-cam-gate-pill manual';
        $('camipModalAiBadge').textContent = 'AI: Bật thủ công';
      } else {
        $('camipModalAiBadge').className = 'esp-cam-gate-pill standby';
        $('camipModalAiBadge').textContent = 'AI: Chờ BĐ2';
      }
    }
    if ($('btnCamModalToggleAi')) {
      const isManual = gateMode === 'manual_on';
      $('btnCamModalToggleAi').textContent = isManual ? 'AI: Bật thủ công (Chuyển tự động)' : 'AI tự động theo BĐ2';
    }
    if ($('hudFpsBadge') && state.camStatus) {
      const camConnected =
        typeof state.camStatus?.raspi_online === 'boolean'
          ? state.camStatus.raspi_online && Boolean(state.camStatus?.is_camera_connected ?? true)
          : Boolean(state.camStatus?.is_camera_connected ?? state.camStatus?.camera_connected);
      const rawFps = Number(state.camStatus.capture_fps || state.camStatus.camera_info?.fps || state.camStatus.fps || (camConnected ? 20 : 0));
      const fps = Math.max(1, Math.round(rawFps));
      const threat = aiOn ? (state.camStatus.threat_level || 'SAFE') : 'SAFE';
      $('hudFpsBadge').textContent = camConnected
        ? (aiOn
            ? `LIVE • ${fps} FPS • AI ĐANG NHẬN DIỆN (${threat})`
            : `LIVE • ${fps} FPS • Camera thường (AI chờ BĐ2)`)
        : 'ĐANG CHỜ TÍN HIỆU CAMERA';
    }
    if (!aiOn && !state.sirenActive && $('camipModalThreatBadge')) {
      $('camipModalThreatBadge').className = 'threat-tag safe';
      $('camipModalThreatBadge').textContent = 'AN TOÀN';
    }
  }

  function startLiveMjpegStream() {
    const img = $('liveStreamImg');
    const placeholder = $('streamPlaceholder');
    if (!img) return;

    const streamBase = (state.camStatus?.raspi_tunnel_url || camApiBase()).replace(/\/+$/, '');
    const feedUrl = `${streamBase}/api/stream?t=${Date.now()}`;
    img.classList.remove('loaded');
    if (placeholder) placeholder.classList.remove('hidden');
    img.src = feedUrl;
  }

  function stopLiveMjpegStream() {
    const img = $('liveStreamImg');
    if (img) {
      img.removeAttribute('src');
      img.classList.remove('loaded');
    }
  }

  async function camFetchJson(path, options = {}) {
    const res = await fetch(`${camApiBase()}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(errText || `HTTP ${res.status}`);
    }
    return res.json();
  }

  async function pollCamIpStatus() {
    try {
      const status = await camFetchJson('/api/status');
      state.camServerOnline = true;
      state.camStatus = status;

      if (status.esp_water_levels) {
        applyEspWaterLevels(status.esp_water_levels);
      }

      if (Array.isArray(status.water_zone) && status.water_zone.length >= 3) {
        state.waterZone = status.water_zone;
        if (!state.zoneDraft.length) {
          state.zoneDraft = status.water_zone.map((pt) => [Number(pt[0]), Number(pt[1])]);
        }
        renderLiveZoneSvgOverlay();
      }

      const camConnected =
        typeof status.raspi_online === 'boolean'
          ? status.raspi_online && Boolean(status.is_camera_connected ?? true)
          : Boolean(status.is_camera_connected ?? status.camera_connected);
      updateCamStationMarkerStatus(camConnected);
      const rawFps = Number(status.capture_fps || status.camera_info?.fps || status.fps || (camConnected ? 20 : 0));
      const fps = Math.max(1, Math.round(rawFps));
      const tempSuffix = status.cpu_temp_c ? ` • Pi ${Number(status.cpu_temp_c).toFixed(0)}°C` : '';
      const threat = status.threat_level || 'SAFE';

      if ($('camipDot')) $('camipDot').className = camConnected ? 'led ok' : 'led warn';
      if ($('camipStatusTxt')) {
        $('camipStatusTxt').textContent = camConnected ? `RasPi Live (${fps} FPS)` : 'Server OK (Chờ Camera)';
      }
      if ($('topCamDot')) {
        $('topCamDot').style.background = camConnected ? '#4ADE80' : '#FBBF24';
      }

      if ($('camipModalOnlineBadge')) {
        $('camipModalOnlineBadge').className = `conn-pill ${camConnected ? 'online' : 'offline'}`;
        $('camipModalOnlineBadge').textContent = camConnected ? `RASPI LIVE • ${fps} FPS${tempSuffix}` : 'SERVER ONLINE • STANDBY';
      }
      if ($('camipModalThreatBadge') && !state.sirenActive) {
        if (threat === 'CRITICAL') {
          $('camipModalThreatBadge').className = 'threat-tag critical';
          $('camipModalThreatBadge').textContent = 'NGUY HIỂM: RƠI NƯỚC';
        } else if (threat === 'WARNING') {
          $('camipModalThreatBadge').className = 'threat-tag warn';
          $('camipModalThreatBadge').textContent = 'SÁT MÉP NƯỚC';
        } else {
          $('camipModalThreatBadge').className = 'threat-tag safe';
          $('camipModalThreatBadge').textContent = 'AN TOÀN';
        }
      }
      if ($('hudFpsBadge')) {
        const aiOn = isSabanAiActive();
        $('hudFpsBadge').textContent = camConnected
          ? (aiOn
              ? `LIVE • ${fps} FPS • AI ĐANG NHẬN DIỆN (${threat})`
              : `LIVE • ${fps} FPS • Camera thường (AI chờ BĐ2)`)
          : 'ĐANG CHỜ TÍN HIỆU CAMERA';
      }
      if ($('hudZoneInfo')) {
        $('hudZoneInfo').textContent = `Vùng nước AI: ${state.waterZone.length} đỉnh`;
      }

      if (!state.sirenActive && $('kpiCamStatus')) {
        const aiOn = isSabanAiActive();
        $('kpiCamStatus').textContent = !camConnected
          ? 'ĐANG CHỜ CAMERA'
          : (aiOn ? 'AI ĐANG GIÁM SÁT (BĐ2+)' : 'TRỰC TIẾP • AI CHỜ BĐ2');
        $('kpiCamStatus').style.color = !camConnected ? '#38BDF8' : (aiOn ? '#EF4444' : '#0284C7');
      }
    } catch {
      state.camServerOnline = false;
      updateCamStationMarkerStatus(false);
      if ($('camipDot')) $('camipDot').className = 'led offline';
      if ($('camipStatusTxt')) $('camipStatusTxt').textContent = 'Mất kết nối cổng 8000';
      if ($('topCamDot')) $('topCamDot').style.background = '#EF4444';
      if ($('camipModalOnlineBadge')) {
        $('camipModalOnlineBadge').className = 'conn-pill offline';
        $('camipModalOnlineBadge').textContent = 'OFFLINE';
      }
    }
  }

  async function refreshCamIpData() {
    await pollCamIpStatus();
    renderZoneStudioCanvas();
    await Promise.all([
      loadCamVideosAndAlerts(),
      loadCameraConfigForm(),
    ]);
  }

  async function loadCamVideosAndAlerts() {
    try {
      const [vidRes, alertRes] = await Promise.all([
        camFetchJson('/api/videos').catch(() => null),
        camFetchJson('/api/alerts').catch(() => null),
      ]);

      state.videos = Array.isArray(vidRes?.videos) ? vidRes.videos : [];
      state.alerts = Array.isArray(alertRes?.alerts)
        ? alertRes.alerts
        : Array.isArray(alertRes)
          ? alertRes
          : [];

      if ($('camTabVidCount')) $('camTabVidCount').textContent = String(state.videos.length);
      if ($('sideCamIpBadge')) $('sideCamIpBadge').textContent = `${state.videos.length} clip`;
      if ($('kpiCamVideos')) {
        $('kpiCamVideos').textContent = `Kho sự cố: ${state.videos.length} video 20s • Click mở Live →`;
      }

      renderCamLiveRightDock();
      renderVideoVaultGrid();
      renderAlertsAuditTable();
    } catch (err) {
      console.warn('CamIP videos/alerts fetch warning:', err.message);
    }
  }

  function renderCamLiveRightDock() {
    const feedEl = $('camLiveFeedList');
    if (!feedEl) return;

    if (!state.videos.length && !state.alerts.length) {
      feedEl.innerHTML = '<div class="empty-msg">Chưa ghi nhận sự cố té nước nào.</div>';
      return;
    }

    // Prioritize playable 20s videos merged with alert metadata
    const items = state.videos.slice(0, 12);
    feedEl.innerHTML = items
      .map((v) => {
        const snap = resolveCamAssetUrl(v.snapshot_url);
        const badgeTxt = 'SỰ CỐ';
        const badgeColor = '#EF4444';
        return `<article class="cam-feed-card">
          <div class="cam-feed-top">
            ${
              snap
                ? `<img src="${escapeHtml(snap)}" class="cam-feed-thumb" alt="Snapshot" data-play-vid="${escapeHtml(v.filename)}" />`
                : `<div class="cam-feed-thumb" style="background:#0F172A;display:grid;place-items:center;font-size:18px" data-play-vid="${escapeHtml(v.filename)}">🎬</div>`
            }
            <div style="min-width:0;flex:1">
              <div style="display:flex;align-items:center;gap:6px">
                <span style="font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:5px;background:${badgeColor}28;color:${badgeColor}">${badgeTxt}</span>
                <span class="mono" style="font-size:10.5px;color:#94A3B8">${v.size_mb ?? '--'} MB</span>
              </div>
              <strong class="truncate" style="display:block;font-size:12px;margin-top:3px">${escapeHtml(v.created_at || v.filename)}</strong>
              <small style="color:#64748B;font-size:10.5px">10s trước + 10s sau thời điểm rơi</small>
            </div>
          </div>
          <button type="button" class="btn-watch-20s" data-play-vid="${escapeHtml(v.filename)}">▶ Phân Tích Video Sự Cố 20s</button>
        </article>`;
      })
      .join('');

    $$('[data-play-vid]', feedEl).forEach((el) => {
      el.addEventListener('click', () => {
        const fname = el.getAttribute('data-play-vid');
        const found = state.videos.find((x) => x.filename === fname);
        if (found) openIncidentPlayer(found);
      });
    });
  }

  function renderVideoVaultGrid() {
    const grid = $('videoVaultGrid');
    if (!grid) return;

    if ($('cntAllVids')) $('cntAllVids').textContent = String(state.videos.length);

    const q = state.videoSearch.trim().toLowerCase();
    const filtered = state.videos.filter((v) => {
      if (q) {
        return (
          String(v.filename || '').toLowerCase().includes(q) ||
          String(v.created_at || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="empty-msg" style="grid-column:1/-1">Không có video 20s nào khớp bộ lọc hiện tại.</div>';
      return;
    }

    grid.innerHTML = filtered
      .map((v) => {
        const snap = resolveCamAssetUrl(v.snapshot_url);
        return `<article class="v-card">
          <div class="v-poster" data-vault-play="${escapeHtml(v.filename)}">
            ${
              snap
                ? `<img src="${escapeHtml(snap)}" alt="${escapeHtml(v.filename)}" loading="lazy" />`
                : `<div style="width:100%;height:100%;background:#091326;display:grid;place-items:center;color:#38BDF8;font-weight:700">20s INCIDENT CLIP</div>`
            }
            <div class="v-play-icon">▶</div>
          </div>
          <div class="v-meta">
            <strong class="truncate">${escapeHtml(v.created_at || v.filename)}</strong>
            <small class="mono">${escapeHtml(v.filename)} • ${v.size_mb ?? '--'} MB</small>
            <button type="button" class="btn-watch-20s" data-vault-play="${escapeHtml(v.filename)}">⚡ Xem Phân Tích 10s Trước / 10s Sau</button>
          </div>
        </article>`;
      })
      .join('');

    $$('[data-vault-play]', grid).forEach((el) => {
      el.addEventListener('click', () => {
        const fname = el.getAttribute('data-vault-play');
        const found = state.videos.find((x) => x.filename === fname);
        if (found) openIncidentPlayer(found);
      });
    });
  }

  function renderAlertsAuditTable() {
    const tbody = $('alertsTableBody');
    if (!tbody) return;

    if (!state.alerts.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-msg">Chưa ghi nhận cảnh báo nào trong nhật ký hệ thống.</td></tr>';
      return;
    }

    tbody.innerHTML = state.alerts
      .map((a) => {
        const snap = resolveCamAssetUrl(a.snapshot_url);
        const confPct = a.confidence ? `${Math.round(Number(a.confidence) * 100)}%` : '95%';
        const hasReadyVid = a.video_status === 'READY' && a.video_url;
        const vidFname = a.video_url ? a.video_url.split('/').pop() : '';

        return `<tr>
          <td>${snap ? `<img src="${escapeHtml(snap)}" alt="Snap" style="width:68px;height:42px;object-fit:cover;border-radius:6px" />` : '--'}</td>
          <td><span class="st-badge alert">${escapeHtml(a.type || 'WATER_FALL')}</span></td>
          <td>${escapeHtml(a.message || 'Phát hiện người rơi xuống vùng nước')}</td>
          <td class="mono">${escapeHtml(confPct)}</td>
          <td class="mono">${escapeHtml(a.timestamp_str || a.timestamp || '--')}</td>
          <td>
            ${
              hasReadyVid
                ? `<button type="button" class="btn-top-ghost" data-alert-vid="${escapeHtml(vidFname)}">▶ Xem 20s</button>`
                : `<span class="mono" style="color:#FBBF24;font-size:11px">${escapeHtml(a.video_status || 'RECORDING')}</span>`
            }
          </td>
        </tr>`;
      })
      .join('');

    $$('[data-alert-vid]', tbody).forEach((btn) => {
      btn.addEventListener('click', () => {
        const fname = btn.getAttribute('data-alert-vid');
        const found =
          state.videos.find((v) => v.filename === fname) || {
            filename: fname,
            video_url: `/videos/${fname}`,
            web_video_url: `/videos/web/${fname.replace(/\.mp4$/i, '.webm')}`,
            created_at: 'Từ nhật ký cảnh báo',
          };
        openIncidentPlayer(found);
      });
    });
  }

  /* ==========================================================================
     10. WEBSOCKET REAL-TIME FALL ALERT & DUAL-OSCILLATOR AUDIO SIREN
     ========================================================================== */

  function connectCamWebSocket() {
    if (state.ws) {
      try {
        state.ws.close();
      } catch {
        // ignore
      }
    }

    try {
      const ws = new WebSocket(camWsUrl());
      state.ws = ws;

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          handleCamWsPayload(msg);
        } catch {
          // ignore non-json keepalive
        }
      };

      ws.onclose = () => {
        clearTimeout(state.wsReconnectTimer);
        state.wsReconnectTimer = setTimeout(connectCamWebSocket, 3500);
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };
    } catch {
      clearTimeout(state.wsReconnectTimer);
      state.wsReconnectTimer = setTimeout(connectCamWebSocket, 4500);
    }
  }

  function showLoraAlertPopup(payload) {
    let modal = document.getElementById('loraFallPopupModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'loraFallPopupModal';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.78);display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }
    const snap = resolveCamAssetUrl(payload.snapshot_url);
    const confPct = payload.confidence ? `${Math.round(Number(payload.confidence) * 100)}%` : '95%';
    modal.innerHTML = `
      <div style="background:#fff;color:#0f172a;max-width:520px;width:100%;border-radius:14px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.45);border:3px solid #dc2626;">
        <div style="background:#dc2626;color:#fff;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <strong style="font-size:15px;">🚨 ${escapeHtml(payload.title || 'CẢNH BÁO RƠI XUỐNG NƯỚC!')}</strong>
          <button id="btnCloseLoraPopup" type="button" style="background:#fff;color:#b91c1c;border:none;border-radius:6px;padding:4px 10px;font-weight:700;cursor:pointer;">Đóng</button>
        </div>
        <div style="padding:14px 16px;">
          ${snap ? `<img src="${escapeHtml(snap)}" alt="Ảnh hiện trường LoRa" style="width:100%;max-height:300px;object-fit:contain;background:#0f172a;border-radius:8px;margin-bottom:10px;" />` : ''}
          <div style="font-size:13px;color:#334155;margin-bottom:8px;">${escapeHtml(payload.message || '')}</div>
          <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:#64748b;font-family:monospace;">
            <span>AI: <b>${escapeHtml(confPct)}</b></span>
            <span>Thời gian: <b>${escapeHtml(payload.timestamp || '')}</b></span>
            <span>Mã: <b>${escapeHtml(payload.id || '')}</b></span>
          </div>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
    const closeBtn = document.getElementById('btnCloseLoraPopup');
    if (closeBtn) {
      closeBtn.onclick = () => {
        modal.style.display = 'none';
        stopEmergencySiren();
      };
    }
    modal.onclick = (e) => {
      if (e.target === modal) {
        modal.style.display = 'none';
        stopEmergencySiren();
      }
    };
  }

  function handleCamWsPayload(payload) {
    if (!payload || !payload.type) return;

    if (payload.type === 'CONNECTION_ESTABLISHED') {
      if (Array.isArray(payload.water_zone) && payload.water_zone.length >= 3) {
        state.waterZone = payload.water_zone;
        if (!state.zoneDraft.length) {
          state.zoneDraft = payload.water_zone.map((pt) => [Number(pt[0]), Number(pt[1])]);
        }
        renderLiveZoneSvgOverlay();
        renderZoneStudioCanvas();
      }
      if (payload.esp_water_levels) {
        applyEspWaterLevels(payload.esp_water_levels);
      }
      return;
    }

    if (payload.type === 'ESP_WATER_LEVELS_UPDATED') {
      if (payload.data) {
        applyEspWaterLevels(payload.data);
      }
      return;
    }

    if (payload.type === 'WATER_ZONE_UPDATED') {
      if (Array.isArray(payload.water_zone) && payload.water_zone.length >= 3) {
        state.waterZone = payload.water_zone;
        if (state.draggingVertexIdx < 0) {
          state.zoneDraft = payload.water_zone.map((pt) => [Number(pt[0]), Number(pt[1])]);
        }
        renderLiveZoneSvgOverlay();
        renderZoneStudioCanvas();
      }
      return;
    }

    if (payload.type === 'WATER_FALL_DETECTED') {
      state.latestEmergencyAlert = payload;
      document.body.dataset.threat = 'CRITICAL';

      const confPct = payload.confidence ? `${Math.round(Number(payload.confidence) * 100)}%` : '98%';
      if ($('emgMetaBadge')) $('emgMetaBadge').textContent = `AI ${confPct}`;
      if ($('emgMessage')) {
        $('emgMessage').textContent =
          payload.message || 'Phát hiện người rơi xuống vùng nước tại Trạm CamIP Điểm khảo sát 2 (ĐT609 Phong Thử) — đang ghi tiếp 10s sau sự cố!';
      }
      $('emergencyAlertBar')?.classList.remove('hidden');

      if ($('kpiCamStatus')) {
        $('kpiCamStatus').textContent = '🚨 PHÁT HIỆN TÉ NƯỚC!';
        $('kpiCamStatus').style.color = '#F87171';
      }
      if ($('camipModalThreatBadge')) {
        $('camipModalThreatBadge').className = 'threat-tag critical';
        $('camipModalThreatBadge').textContent = '🚨 BÁO ĐỘNG ĐỎ';
      }

      startEmergencySiren();
      startPostIncidentRecordingProgress(payload.post_seconds || 10);
      triggerBrowserNotification(payload);
      if (payload.snapshot_url) {
        showLoraAlertPopup(payload);
      }
      loadCamVideosAndAlerts();
    } else if (payload.type === 'VIDEO_RECORDED') {
      finishPostIncidentRecordingProgress();
      showToast('🎬 Đã xuất xong Video Sự Cố 20s (10s trước + 10s sau)! Nhấn để xem ngay.', 'success');
      loadCamVideosAndAlerts();
    } else if (payload.type === 'COMMUNITY_REPORT_CREATED') {
      const rep = payload.report || {};
      const sender = rep.name || 'Người dân';
      const bodyTxt = rep.content || '';
      const hasLoc = Number.isFinite(Number(rep.lat)) && Number.isFinite(Number(rep.lng));
      const locInfo = hasLoc
        ? ` (📍 ${rep.location_label || `${Number(rep.lat).toFixed(4)}°N, ${Number(rep.lng).toFixed(4)}°E`})`
        : '';
      showToast(`📢 Tin cộng đồng mới từ ${sender}${locInfo}: "${bodyTxt.slice(0, 90)}"`, 'info');
      playCommunityNotificationChime();
      triggerCommunityBrowserNotification(rep);
      loadCommunityReports();
    } else if (payload.type === 'COMMUNITY_REPORT_DELETED') {
      loadCommunityReports();
    }
  }

  function playCommunityNotificationChime() {
    if (state.muted) return;
    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCls) return;
      if (!state.audioCtx) state.audioCtx = new AudioContextCls();
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();

      const now = state.audioCtx.currentTime;
      const osc = state.audioCtx.createOscillator();
      const gain = state.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880.0, now + 0.11); // A5

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(gain);
      gain.connect(state.audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } catch {
      // ignore if audio context blocked
    }
  }

  function triggerCommunityBrowserNotification(report) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const hasLoc = Number.isFinite(Number(report?.lat)) && Number.isFinite(Number(report?.lng));
      const locStr = hasLoc ? ` • 📍 ${report.location_label || `${Number(report.lat).toFixed(4)}, ${Number(report.lng).toFixed(4)}`}` : '';
      const n = new Notification(`📢 Tin cộng đồng: ${report?.name || 'Người dân'}${locStr}`, {
        body: report?.content || 'Có báo cáo tình hình ngập lụt mới từ ứng dụng di động.',
        icon: '/web/icon.svg',
      });
      n.onclick = () => {
        window.focus();
        switchPage('community');
      };
    } catch {
      // ignore
    }
  }

  function startPostIncidentRecordingProgress(postSeconds = 10) {
    const banner = $('camRecordingNotice');
    const fill = $('camRecFill');
    const pctTxt = $('camRecPct');
    const label = $('camRecText');
    if (!banner || !fill || !pctTxt) return;

    banner.classList.remove('hidden');
    clearInterval(state.recProgressTimer);
    const started = Date.now();
    const totalMs = Math.max(3000, Number(postSeconds) * 1000);

    state.recProgressTimer = setInterval(() => {
      const pct = Math.min(96, Math.round(((Date.now() - started) / totalMs) * 100));
      fill.style.width = `${pct}%`;
      pctTxt.textContent = `${pct}%`;
      if (label) label.textContent = 'Đang thu 10s sau sự cố & mã hóa WebM/MP4...';
    }, 180);
  }

  function finishPostIncidentRecordingProgress() {
    clearInterval(state.recProgressTimer);
    if ($('camRecFill')) $('camRecFill').style.width = '100%';
    if ($('camRecPct')) $('camRecPct').textContent = '100%';
    if ($('camRecText')) $('camRecText').textContent = 'Đã lưu hoàn tất Video 20s!';
    setTimeout(() => {
      $('camRecordingNotice')?.classList.add('hidden');
    }, 2800);
  }

  function unlockWebAudio() {
    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCls) return;
      if (!state.audioCtx) state.audioCtx = new AudioContextCls();
      if (state.audioCtx.state === 'suspended') {
        state.audioCtx.resume().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => {
    window.addEventListener(ev, unlockWebAudio, { passive: true });
  });

  function startEmergencySiren() {
    state.sirenActive = true;
    if (state.muted) return;

    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCls) return;
      if (!state.audioCtx) state.audioCtx = new AudioContextCls();
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();

      clearInterval(state.sirenInterval);
      let high = false;
      const playTone = () => {
        if (state.muted || !state.sirenActive || !state.audioCtx) return;
        const osc = state.audioCtx.createOscillator();
        const gain = state.audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(high ? 1140 : 760, state.audioCtx.currentTime);
        high = !high;

        gain.gain.setValueAtTime(0.001, state.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.14, state.audioCtx.currentTime + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, state.audioCtx.currentTime + 0.36);

        osc.connect(gain);
        gain.connect(state.audioCtx.destination);
        osc.start();
        osc.stop(state.audioCtx.currentTime + 0.38);
      };

      playTone();
      state.sirenInterval = setInterval(playTone, 420);
    } catch {
      // Autoplay blocked until user gesture
    }
  }

  function stopEmergencySiren() {
    state.sirenActive = false;
    clearInterval(state.sirenInterval);
    state.sirenInterval = null;
  }

  function dismissEmergencyAlert() {
    stopEmergencySiren();
    document.body.dataset.threat = 'SAFE';
    $('emergencyAlertBar')?.classList.add('hidden');
    if ($('camipModalThreatBadge')) {
      $('camipModalThreatBadge').className = 'threat-tag safe';
      $('camipModalThreatBadge').textContent = 'AN TOÀN';
    }
    pollCamIpStatus();
  }

  function updateMuteUi() {
    $('iconSoundOn')?.classList.toggle('hidden', state.muted);
    $('iconSoundOff')?.classList.toggle('hidden', !state.muted);
  }

  function triggerBrowserNotification(payload) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const n = new Notification('🚨 CẢNH BÁO CAMIP ĐIỂM KHẢO SÁT 2 (ĐT609 PHONG THỬ)!', {
        body: payload.message || 'Phát hiện người rơi xuống vùng nước nguy hiểm!',
        icon: '/web/icon.svg',
      });
      n.onclick = () => {
        window.focus();
        openCamIpModal(CAMIP_CAMERAS[0], 'live');
      };
    } catch {
      // ignore
    }
  }

  /* ==========================================================================
     11. INTERACTIVE WATER ZONE POLYGON STUDIO (<canvas> + AI AUTO-DETECT)
     ========================================================================== */

  function renderLiveZoneSvgOverlay() {
    const svg = $('liveZoneOverlay');
    if (!svg) return;
    svg.classList.toggle('hidden', !state.showVectorOverlay);
    if (!state.waterZone || state.waterZone.length < 3) {
      svg.innerHTML = '';
      return;
    }
    const pts = state.waterZone
      .map((p) => `${(Number(p[0]) * 1000).toFixed(1)},${(Number(p[1]) * 1000).toFixed(1)}`)
      .join(' ');
    svg.innerHTML = `<polygon points="${pts}" fill="rgba(14, 165, 233, 0.24)" stroke="#38BDF8" stroke-width="5" stroke-dasharray="14 8" />`;
  }

  function loadZoneEditorFrame() {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      state.zoneBgImage = img;
      renderZoneStudioCanvas();
    };
    img.onerror = () => {
      state.zoneBgImage = null;
      renderZoneStudioCanvas();
    };
    const frameBase = edgeDirectBase() || camApiBase();
    img.src = `${frameBase}/api/frame?raw=true&t=${Date.now()}`;
  }

  function renderZoneStudioCanvas() {
    const canvas = $('waterZoneCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.clearRect(0, 0, W, H);

    if (state.zoneBgImage) {
      ctx.drawImage(state.zoneBgImage, 0, 0, W, H);
    } else {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#071224');
      grad.addColorStop(1, '#0D2240');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      for (let x = 0; x < W; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y < H; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Khung mô phỏng vùng nước (Click để chấm đỉnh đa giác vùng nguy hiểm)', W / 2, H / 2);
    }

    const pts = state.zoneDraft;
    if (pts.length > 0) {
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const px = p[0] * W;
        const py = p[1] * H;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (pts.length >= 3) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
        ctx.fill();
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#38BDF8';
      ctx.stroke();

      pts.forEach((p, idx) => {
        const px = p[0] * W;
        const py = p[1] * H;
        ctx.beginPath();
        ctx.arc(px, py, idx === state.hoverVertexIdx ? 9 : 7, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? '#F59E0B' : '#0EA5E9';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`#${idx + 1}`, px + 10, py - 8);
      });
    }

    renderZoneVerticesList();
  }

  function renderZoneVerticesList() {
    const list = $('zoneVerticesList');
    if (!list) return;
    if (!state.zoneDraft.length) {
      list.innerHTML = '<div class="empty-msg">Chưa có đỉnh nào. Click lên khung hình để tạo từ 3 đỉnh trở lên.</div>';
      return;
    }
    list.innerHTML = state.zoneDraft
      .map(
        (p, i) => `<div class="vtx-row">
          <span>Đỉnh #${i + 1}</span>
          <span>X: ${(p[0] * 100).toFixed(1)}% • Y: ${(p[1] * 100).toFixed(1)}%</span>
        </div>`
      )
      .join('');
  }

  function initZoneCanvasInteractions() {
    const canvas = $('waterZoneCanvas');
    if (!canvas) return;

    const getNormCoords = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height));
      return [x, y];
    };

    const findNearVertex = (nx, ny) => {
      const thresh = 0.028;
      for (let i = 0; i < state.zoneDraft.length; i++) {
        const dx = state.zoneDraft[i][0] - nx;
        const dy = state.zoneDraft[i][1] - ny;
        if (Math.hypot(dx, dy) <= thresh) return i;
      }
      return -1;
    };

    canvas.addEventListener('pointerdown', (ev) => {
      const [nx, ny] = getNormCoords(ev);
      const hitIdx = findNearVertex(nx, ny);
      if (hitIdx >= 0) {
        state.draggingVertexIdx = hitIdx;
        canvas.setPointerCapture(ev.pointerId);
      } else {
        state.zoneDraft.push([Number(nx.toFixed(4)), Number(ny.toFixed(4))]);
        renderZoneStudioCanvas();
      }
    });

    canvas.addEventListener('pointermove', (ev) => {
      const [nx, ny] = getNormCoords(ev);
      if ($('zoneCursorReadout')) {
        $('zoneCursorReadout').textContent = `X: ${(nx * 100).toFixed(1)}% | Y: ${(ny * 100).toFixed(1)}%`;
      }
      if (state.draggingVertexIdx >= 0) {
        state.zoneDraft[state.draggingVertexIdx] = [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
        renderZoneStudioCanvas();
      } else {
        const hover = findNearVertex(nx, ny);
        if (hover !== state.hoverVertexIdx) {
          state.hoverVertexIdx = hover;
          renderZoneStudioCanvas();
        }
      }
    });

    const releaseDrag = () => {
      state.draggingVertexIdx = -1;
    };
    canvas.addEventListener('pointerup', releaseDrag);
    canvas.addEventListener('pointercancel', releaseDrag);
  }

  async function runAiAutoDetectWaterZone() {
    $('zoneScanOverlay')?.classList.remove('hidden');
    try {
      const edgeBase = edgeDirectBase();
      let res = null;
      if (edgeBase && edgeBase !== camApiBase()) {
        try {
          const edgeResp = await fetch(`${edgeBase}/api/config/water-zone/auto-detect`, { method: 'POST' });
          if (edgeResp.ok) {
            res = await edgeResp.json();
          }
        } catch {
          // fallback to cloud below
        }
      }
      if (!res) {
        res = await camFetchJson('/api/config/water-zone/auto-detect', { method: 'POST' });
      }
      if (Array.isArray(res?.points) && res.points.length >= 3) {
        const cleanPts = res.points.map((p) => [Number(p[0]), Number(p[1])]);
        state.waterZone = cleanPts;
        state.zoneDraft = cleanPts.map((p) => [...p]);
        // Đảm bảo Cloud cũng lưu bản mới nhất
        if (edgeBase && edgeBase !== camApiBase()) {
          camFetchJson('/api/config/water-zone', {
            method: 'POST',
            body: JSON.stringify({ points: cleanPts, source: 'edge' }),
          }).catch(() => {});
        }
        renderLiveZoneSvgOverlay();
        renderZoneStudioCanvas();
        showToast(res.message || `✨ AI đã phát hiện vùng mặt nước (${cleanPts.length} đỉnh)!`, 'success');
      } else {
        showToast(res?.message || 'AI chưa nhận diện rõ mặt nước, bạn có thể chấm đỉnh thủ công.', 'info');
      }
    } catch (err) {
      showToast('Không thể chạy AI quét mặt nước: ' + err.message, 'error');
    } finally {
      $('zoneScanOverlay')?.classList.add('hidden');
    }
  }

  async function saveWaterZonePolygon() {
    if (state.zoneDraft.length < 3) {
      showToast('Vùng nước cần tối thiểu 3 đỉnh để tạo đa giác khép kín!', 'error');
      return;
    }
    const cleanPts = state.zoneDraft.map((p) => [
      Number(Number(p[0]).toFixed(4)),
      Number(Number(p[1]).toFixed(4)),
    ]);
    try {
      const edgeBase = edgeDirectBase();
      let edgeSyncedDirectly = false;
      if (edgeBase && edgeBase !== camApiBase()) {
        try {
          const edgeResp = await fetch(`${edgeBase}/api/config/water-zone`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ points: cleanPts }),
          });
          edgeSyncedDirectly = edgeResp.ok;
        } catch {
          edgeSyncedDirectly = false;
        }
      }

      const res = await camFetchJson('/api/config/water-zone', {
        method: 'POST',
        body: JSON.stringify({
          points: cleanPts,
          source: edgeSyncedDirectly ? 'edge' : 'web',
        }),
      });
      const savedPts = Array.isArray(res?.points) && res.points.length >= 3 ? res.points : cleanPts;
      state.waterZone = savedPts.map((p) => [Number(p[0]), Number(p[1])]);
      state.zoneDraft = savedPts.map((p) => [Number(p[0]), Number(p[1])]);
      renderLiveZoneSvgOverlay();
      renderZoneStudioCanvas();
      if ($('hudZoneInfo')) $('hudZoneInfo').textContent = `Vùng nước: ${state.waterZone.length} đỉnh`;
      pollCamIpStatus();
      showToast(
        edgeSyncedDirectly
          ? '💾 Đã lưu vùng nước trực tiếp lên trạm RasPi & Cloud!'
          : res?.message || '💾 Đã lưu vùng nước lên Cloud (tự đồng bộ xuống RasPi)!',
        'success'
      );
    } catch (err) {
      showToast('Lỗi lưu vùng nước: ' + err.message, 'error');
    }
  }

  /* ==========================================================================
     12. 20s INCIDENT VIDEO REPLAY PLAYER (10s PRE + T=0 IMPACT + 10s POST)
     ========================================================================== */

  function openIncidentPlayer(videoItem) {
    const modal = $('videoPlayerModal');
    const videoEl = $('incidentVideoEl');
    if (!modal || !videoEl || !videoItem) return;

    state.activeVideoItem = videoItem;
    modal.classList.remove('hidden');
    $('playerLoading')?.classList.remove('hidden');

    if ($('playerTitle')) {
      $('playerTitle').textContent = 'Video Sự Cố Té Nước (20s)';
    }
    if ($('playerTimestamp')) {
      $('playerTimestamp').textContent = `${videoItem.created_at || ''} • ${videoItem.filename || ''}`;
    }

    const mp4Url = resolveCamAssetUrl(videoItem.video_url || `/videos/${videoItem.filename}`);
    const webmUrl = resolveCamAssetUrl(
      videoItem.web_video_url || `/videos/web/${String(videoItem.filename || '').replace(/\.mp4$/i, '.webm')}`
    );

    if ($('btnDownloadMp4')) {
      $('btnDownloadMp4').href = mp4Url;
      $('btnDownloadMp4').setAttribute('download', videoItem.filename || 'incident_20s.mp4');
    }

    // Use WebM VP8 first for 100% browser compatibility, fallback to MP4
    videoEl.pause();
    videoEl.innerHTML = `
      <source src="${escapeHtml(webmUrl)}" type="video/webm" />
      <source src="${escapeHtml(mp4Url)}" type="video/mp4" />
    `;
    videoEl.load();
    videoEl.playbackRate = state.playbackRates[state.playbackRateIdx];
    videoEl.play().catch(() => {});
  }

  function closeIncidentPlayer() {
    const videoEl = $('incidentVideoEl');
    if (videoEl) {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.innerHTML = '';
    }
    $('videoPlayerModal')?.classList.add('hidden');
  }

  function initIncidentPlayerControls() {
    const videoEl = $('incidentVideoEl');
    const scrubber = $('timelineScrubber');
    if (!videoEl || !scrubber) return;

    const getFallPointSec = () => {
      const dur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 20;
      return Math.min(10, dur * 0.5);
    };

    const syncTimelineUi = () => {
      const dur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 20;
      const cur = videoEl.currentTime || 0;
      const fallSec = getFallPointSec();
      const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
      const fallPct = (fallSec / dur) * 100;

      if ($('timelineProgress')) $('timelineProgress').style.width = `${pct}%`;
      if ($('timelineThumb')) $('timelineThumb').style.left = `${pct}%`;
      if ($('fallPinMarker')) $('fallPinMarker').style.left = `${fallPct}%`;
      if ($('segPre')) $('segPre').style.width = `${fallPct}%`;
      if ($('segPost')) $('segPost').style.width = `${100 - fallPct}%`;
      if ($('txtJumpFallSec')) $('txtJumpFallSec').textContent = String(Math.round(fallSec));
      if ($('lblFallPoint')) $('lblFallPoint').textContent = `⚡ THỜI ĐIỂM TÉ NƯỚC (${formatSec(fallSec)})`;
      if ($('playerTimeReadout')) $('playerTimeReadout').textContent = `${formatSec(cur)} / ${formatSec(dur)}`;
      if ($('btnPlayPause')) $('btnPlayPause').textContent = videoEl.paused ? '▶' : '⏸';

      const phaseBadge = $('playerPhaseBadge');
      const phaseTxt = $('playerPhaseText');
      if (phaseBadge && phaseTxt) {
        const rel = cur - fallSec;
        if (Math.abs(rel) <= 0.8) {
          phaseBadge.className = 'phase-pill impact';
          phaseTxt.textContent = '⚡ KHOẢNH KHẮC RƠI XUỐNG NƯỚC (T=0.0s)';
        } else if (rel < 0) {
          phaseBadge.className = 'phase-pill before';
          phaseTxt.textContent = `◀ TRƯỚC SỰ CỐ (${rel.toFixed(1)}s)`;
        } else {
          phaseBadge.className = 'phase-pill after';
          phaseTxt.textContent = `SAU SỰ CỐ (+${rel.toFixed(1)}s) ▶`;
        }
      }
    };

    videoEl.addEventListener('loadeddata', () => {
      $('playerLoading')?.classList.add('hidden');
      syncTimelineUi();
    });
    videoEl.addEventListener('canplay', () => $('playerLoading')?.classList.add('hidden'));
    videoEl.addEventListener('waiting', () => $('playerLoading')?.classList.remove('hidden'));
    videoEl.addEventListener('playing', () => {
      $('playerLoading')?.classList.add('hidden');
      syncTimelineUi();
    });
    videoEl.addEventListener('pause', syncTimelineUi);
    videoEl.addEventListener('timeupdate', syncTimelineUi);

    const seekByEvent = (ev) => {
      const rect = scrubber.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
      const dur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 20;
      videoEl.currentTime = ratio * dur;
      syncTimelineUi();
    };

    scrubber.addEventListener('pointerdown', (ev) => {
      state.scrubbing = true;
      scrubber.setPointerCapture(ev.pointerId);
      seekByEvent(ev);
    });
    scrubber.addEventListener('pointermove', (ev) => {
      if (state.scrubbing) seekByEvent(ev);
    });
    scrubber.addEventListener('pointerup', () => {
      state.scrubbing = false;
    });

    $('btnPlayPause')?.addEventListener('click', () => {
      if (videoEl.paused) videoEl.play().catch(() => {});
      else videoEl.pause();
    });
    $('btnSeekStart')?.addEventListener('click', () => {
      videoEl.currentTime = 0;
      videoEl.play().catch(() => {});
    });
    $('btnStepBack')?.addEventListener('click', () => {
      videoEl.currentTime = Math.max(0, (videoEl.currentTime || 0) - 1);
    });
    $('btnStepFwd')?.addEventListener('click', () => {
      const dur = Number.isFinite(videoEl.duration) ? videoEl.duration : 20;
      videoEl.currentTime = Math.min(dur, (videoEl.currentTime || 0) + 1);
    });
    $('btnJumpFall')?.addEventListener('click', () => {
      videoEl.currentTime = Math.max(0, getFallPointSec() - 0.4);
      videoEl.play().catch(() => {});
    });
    $('btnPlaybackSpeed')?.addEventListener('click', () => {
      state.playbackRateIdx = (state.playbackRateIdx + 1) % state.playbackRates.length;
      const rate = state.playbackRates[state.playbackRateIdx];
      videoEl.playbackRate = rate;
      if ($('btnPlaybackSpeed')) $('btnPlaybackSpeed').textContent = `${rate.toFixed(1)}x`;
    });
    $('btnClosePlayer')?.addEventListener('click', closeIncidentPlayer);
  }

  /* ==========================================================================
     13. CAMERA IMOU CONFIG & OPERATOR ACTIONS
     ========================================================================== */

  async function loadCameraConfigForm() {
    if ($('inpServerHost')) $('inpServerHost').value = state.serverHost;
    try {
      const net = await camFetchJson('/api/network-info');
      const cfg = net?.camera_config || {};
      if ($('inpCamIp') && cfg.ip) $('inpCamIp').value = cfg.ip;
      if ($('inpSafetyCode') && cfg.safety_code) $('inpSafetyCode').value = cfg.safety_code;
      if ($('inpCamPort') && cfg.port) $('inpCamPort').value = cfg.port;
      if ($('inpCamSubtype') && cfg.subtype != null) $('inpCamSubtype').value = String(cfg.subtype);
    } catch {
      // ignore
    }
  }

  async function saveCameraConfigForm(ev) {
    ev.preventDefault();
    const ip = $('inpCamIp')?.value.trim();
    const safety_code = $('inpSafetyCode')?.value.trim();
    const port = Number($('inpCamPort')?.value || 554);
    const subtype = Number($('inpCamSubtype')?.value || 1);

    if (!ip || !safety_code) {
      showToast('Vui lòng nhập đầy đủ IP Camera và Safety Code!', 'error');
      return;
    }

    try {
      const res = await edgeFetchJson('/api/config/camera', {
        method: 'POST',
        body: JSON.stringify({ ip, safety_code, port, subtype }),
      });
      showToast(res?.message || 'Đã cập nhật cấu hình Camera Imou!', 'success');
      switchCamSubTab('live');
      setTimeout(pollCamIpStatus, 1200);
    } catch (err) {
      showToast('Không thể lưu cấu hình Camera: ' + err.message, 'error');
    }
  }

  function captureStreamSnapshot() {
    const base = edgeDirectBase() || camApiBase();
    const url = `${base}/api/frame?raw=false&t=${Date.now()}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `camip_snapshot_${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('📸 Đã tải ảnh chụp nhanh từ luồng AI!', 'success');
  }

  /* ==========================================================================
     14. EVENT BINDINGS & BOOTSTRAP
     ========================================================================== */

  function bindGlobalEvents() {
    // Sidebar navigation
    $$('.nav-btn[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => switchPage(btn.dataset.page));
    });

    $('btnMenuMobile')?.addEventListener('click', () => {
      $('sidebar')?.classList.toggle('open');
      $('sidebarBackdrop')?.classList.toggle('hidden');
    });
    $('sidebarBackdrop')?.addEventListener('click', closeMobileSidebar);

    // Open CamIP AI Modal from Topbar, Sidebar, KPI Card, or Emergency Banner
    $('btnTopOpenCamIp')?.addEventListener('click', () => openCamIpModal(CAMIP_CAMERAS[0], 'live'));
    $('btnSidebarOpenCamIp')?.addEventListener('click', () => openCamIpModal(CAMIP_CAMERAS[0], 'live'));
    $('kpiCamIpTile')?.addEventListener('click', () => openCamIpModal(CAMIP_CAMERAS[0], 'live'));
    $('btnEmgOpenCamIp')?.addEventListener('click', () => {
      openCamIpModal(CAMIP_CAMERAS[0], 'live');
      if (state.videos.length > 0) {
        openIncidentPlayer(state.videos[0]);
      }
    });

    $('btnCloseCamIpModal')?.addEventListener('click', closeCamIpModal);
    $('camipCommandModal')?.addEventListener('click', (ev) => {
      if (ev.target === $('camipCommandModal')) closeCamIpModal();
    });
    $('videoPlayerModal')?.addEventListener('click', (ev) => {
      if (ev.target === $('videoPlayerModal')) closeIncidentPlayer();
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (!$('videoPlayerModal')?.classList.contains('hidden')) {
          closeIncidentPlayer();
        } else if (state.camModalOpen) {
          closeCamIpModal();
        }
      }
    });

    // Global refresh button
    $('btnRefreshAll')?.addEventListener('click', async () => {
      if ($('txtRefreshBtn')) $('txtRefreshBtn').textContent = 'Đang tải...';
      await Promise.all([
        loadHydrologyData(),
        loadForecastTrends(),
        loadCommunityReports(),
        refreshCamIpData(),
      ]);
      if (state.activePage === 'analytics') await loadChart();
      if ($('txtRefreshBtn')) $('txtRefreshBtn').textContent = 'Làm mới';
      showToast('Đã đồng bộ dữ liệu Thủy văn & CamIP AI mới nhất!', 'success');
    });

    // Siren mute & dismiss
    updateMuteUi();
    $('btnToggleMute')?.addEventListener('click', () => {
      state.muted = !state.muted;
      localStorage.setItem('camip_muted', state.muted ? '1' : '0');
      updateMuteUi();
      if (state.muted) stopEmergencySiren();
      showToast(state.muted ? '🔇 Đã tắt âm thanh còi báo động.' : '🔊 Đã bật âm thanh còi khẩn cấp.', 'info');
    });
    $('btnDismissAlarm')?.addEventListener('click', dismissEmergencyAlert);

    // River station search inputs (Overview & Full page synced)
    const onStationSearch = (val) => {
      state.stationSearchQuery = val;
      if ($('inpStationSearchOverview') && $('inpStationSearchOverview').value !== val) {
        $('inpStationSearchOverview').value = val;
      }
      if ($('inpStationSearchFull') && $('inpStationSearchFull').value !== val) {
        $('inpStationSearchFull').value = val;
      }
      renderStationGrids();
    };
    $('inpStationSearchOverview')?.addEventListener('input', (e) => onStationSearch(e.target.value));
    $('inpStationSearchFull')?.addEventListener('input', (e) => onStationSearch(e.target.value));

    // Community form & refresh
    $('formCommunityReport')?.addEventListener('submit', submitCommunityReport);
    $('btnRefreshComm')?.addEventListener('click', loadCommunityReports);

    // CamIP Modal Sub-tabs
    $$('.cam-tab[data-camtab]').forEach((tab) => {
      tab.addEventListener('click', () => switchCamSubTab(tab.dataset.camtab));
    });

    // Live MJPEG stream load/error handlers
    $('liveStreamImg')?.addEventListener('load', () => {
      $('liveStreamImg')?.classList.add('loaded');
      $('streamPlaceholder')?.classList.add('hidden');
    });
    $('liveStreamImg')?.addEventListener('error', () => {
      $('liveStreamImg')?.classList.remove('loaded');
      $('streamPlaceholder')?.classList.remove('hidden');
    });
    $('btnRetryStream')?.addEventListener('click', startLiveMjpegStream);

    // CamIP Live quick actions
    $('btnCamAiAutoScan')?.addEventListener('click', async () => {
      switchCamSubTab('zone');
      await runAiAutoDetectWaterZone();
    });
    $('btnCamGoZoneTab')?.addEventListener('click', () => switchCamSubTab('zone'));
    $('btnFlipCamera180')?.addEventListener('click', async () => {
      try {
        let curFlip = Boolean(state.cameraFlipped);
        try {
          const edgeStatus = await edgeFetchJson('/api/status');
          if (typeof edgeStatus?.camera_diagnostics?.vflip === 'boolean') {
            curFlip = edgeStatus.camera_diagnostics.vflip;
          }
        } catch {
          // fallback to local state
        }
        const nextFlip = !curFlip;
        const res = await edgeFetchJson('/api/config/camera', {
          method: 'POST',
          body: JSON.stringify({ hflip: nextFlip, vflip: nextFlip }),
        });
        state.cameraFlipped = Boolean(res?.diagnostics?.vflip ?? nextFlip);
        await pollCamIpStatus();
        showToast(
          state.cameraFlipped ? '🔄 Đã xoay xuôi khung hình Camera 180°!' : '🔄 Đã trả khung hình Camera về chiều gốc!',
          'success'
        );
      } catch (e) {
        showToast(`Không đổi được chiều camera: ${e.message}`, 'error');
      }
    });
    $('btnToggleZoneSvg')?.addEventListener('click', () => {
      state.showVectorOverlay = !state.showVectorOverlay;
      if ($('btnToggleZoneSvg')) {
        $('btnToggleZoneSvg').textContent = state.showVectorOverlay ? '🔷 Ẩn Viền Vector' : '🔷 Bật Viền Vector';
      }
      renderLiveZoneSvgOverlay();
    });
    $('btnCaptureSnapshot')?.addEventListener('click', captureStreamSnapshot);
    $('btnFullscreenStream')?.addEventListener('click', () => {
      const box = $('camStreamStage');
      if (!box) return;
      if (!document.fullscreenElement) box.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });
    $('btnRefreshCamData')?.addEventListener('click', refreshCamIpData);

    // Video Vault filters & search
    $$('.v-chip[data-vfilter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.videoFilter = chip.dataset.vfilter || 'all';
        $$('.v-chip[data-vfilter]').forEach((c) => c.classList.toggle('active', c === chip));
        renderVideoVaultGrid();
      });
    });
    $('inpSearchVideos')?.addEventListener('input', (e) => {
      state.videoSearch = e.target.value;
      renderVideoVaultGrid();
    });

    // Water Zone Studio buttons
    $('btnStudioAiDetect')?.addEventListener('click', runAiAutoDetectWaterZone);
    $('btnReloadZoneFrame')?.addEventListener('click', loadZoneEditorFrame);
    $('btnZoneUndo')?.addEventListener('click', () => {
      state.zoneDraft.pop();
      renderZoneStudioCanvas();
    });
    $('btnZoneClear')?.addEventListener('click', () => {
      state.zoneDraft = [];
      renderZoneStudioCanvas();
    });
    $('btnSaveZone')?.addEventListener('click', saveWaterZonePolygon);

    // Camera Imou & Server settings
    $('btnToggleCodeVis')?.addEventListener('click', () => {
      const inp = $('inpSafetyCode');
      if (!inp) return;
      const isPwd = inp.type === 'password';
      inp.type = isPwd ? 'text' : 'password';
      $('btnToggleCodeVis').textContent = isPwd ? 'Ẩn' : 'Hiện';
    });
    $('formCameraConfig')?.addEventListener('submit', saveCameraConfigForm);

    $('btnEnablePush')?.addEventListener('click', async () => {
      if (!('Notification' in window)) {
        showToast('Trình duyệt này không hỗ trợ Desktop Notification.', 'error');
        return;
      }
      const perm = await Notification.requestPermission();
      showToast(
        perm === 'granted' ? '🔔 Đã bật thông báo khẩn cấp trên màn hình!' : 'Quyền thông báo chưa được cấp.',
        perm === 'granted' ? 'success' : 'info'
      );
    });

    $('formServerHost')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const val = $('inpServerHost')?.value.trim() || window.location.host || 'localhost:8000';
      state.serverHost = val;
      localStorage.setItem('camip_server_host', val);
      connectCamWebSocket();
      refreshCamIpData();
      showToast(`Đã chuyển kết nối tới máy chủ AI: ${val}`, 'success');
    });

    $('btnResetServerHost')?.addEventListener('click', () => {
      const defHost =
        window.CAMIP_CLOUD_CONFIG?.API_BASE_URL ||
        'https://backend-webbaolu.onrender.com';
      state.serverHost = defHost;
      localStorage.removeItem('camip_server_host');
      if ($('inpServerHost')) $('inpServerHost').value = defHost;
      connectCamWebSocket();
      refreshCamIpData();
      showToast('Đã khôi phục địa chỉ máy chủ mặc định (Render Cloud).', 'info');
    });
  }

  async function autoDiscoverRasPiCloudTunnel() {
    const queryTunnel = new URLSearchParams(window.location.search).get('tunnel');
    if (queryTunnel) {
      state.serverHost = queryTunnel.trim().replace(/\/+$/, '');
      localStorage.setItem('camip_server_host', state.serverHost);
      return;
    }

    // Quy 1 đầu mối duy nhất về Render Cloud Backend (nhận cả 4G trực tiếp lẫn dự phòng LoRa -> ESP32-S3)
    const cloudBase = (
      window.CAMIP_CLOUD_CONFIG?.API_BASE_URL || 'https://hethongcanhbaongap.cam'
    )
      .trim()
      .replace(/\/+$/, '');
    state.serverHost = cloudBase;
    localStorage.removeItem('camip_server_host');
    if ($('inpServerHost')) $('inpServerHost').value = state.serverHost;
  }

  /* ==========================================================================
     10. ESP32 4-STATION SA BÀN WATER LEVEL & CAMIP ATTACHED SENSOR
     ========================================================================== */

  function espLevelClasses(alertLevel) {
    const lv = String(alertLevel || 'AN_TOAN').toUpperCase();
    if (lv === 'BD3') return { tileCls: 'level-bd3', tagCls: 'bd3', label: 'BÁO ĐỘNG 3' };
    if (lv === 'BD2') return { tileCls: 'level-bd2', tagCls: 'bd2', label: 'BÁO ĐỘNG 2' };
    if (lv === 'BD1') return { tileCls: 'level-bd1', tagCls: 'bd1', label: 'BÁO ĐỘNG 1' };
    return { tileCls: 'level-safe', tagCls: 'safe', label: 'An toàn' };
  }

  function formatViDecimal(num, digits = 2) {
    const n = Number(num);
    if (!Number.isFinite(n)) return '0,00';
    return n.toFixed(digits).replace('.', ',');
  }

  function applyEspWaterLevels(data) {
    if (!data || typeof data !== 'object') return;
    const prevCamActive = state.lastSabanCamActive;
    state.espWaterData = data;

    const espOnline = Boolean(data.esp_online);
    const stations = Array.isArray(data.stations) ? data.stations : [];
    const bd3Count = Number(data.bd3_count ?? stations.filter((s) => s.is_bd3).length);
    const camIdx = Number(data.cam_sensor_index || 3);
    const gateMode = String(data.camera_gate_mode || 'auto_bd3');
    const aiActive = isSabanAiActive();
    const camSensorObj = data.cam_sensor || stations[camIdx - 1] || stations[0] || null;
    const camIsTrigger = Boolean(
      data.cam_sensor_is_bd2 ?? (camSensorObj && (camSensorObj.is_bd2 || Number(camSensorObj.severity || 0) >= 2))
    );
    state.lastSabanCamActive = aiActive;

    if ($('espBd3Summary')) {
      $('espBd3Summary').className = `water-tag ${bd3Count > 0 ? 'bd3' : 'safe'}`;
      $('espBd3Summary').textContent = bd3Count > 0 ? `${bd3Count}/4 trạm BĐ3` : '0/4 trạm BĐ3';
    }
    if ($('espCamTriggerPill')) {
      if (camIsTrigger) {
        $('espCamTriggerPill').className = 'esp-cam-gate-pill active';
        $('espCamTriggerPill').textContent = 'Nhận diện AI: Đang hoạt động (BĐ2+)';
      } else if (gateMode === 'manual_on') {
        $('espCamTriggerPill').className = 'esp-cam-gate-pill manual';
        $('espCamTriggerPill').textContent = 'Nhận diện AI: Bật thủ công';
      } else {
        $('espCamTriggerPill').className = 'esp-cam-gate-pill standby';
        $('espCamTriggerPill').textContent = 'Nhận diện AI: Chờ BĐ2';
      }
    }
    if ($('btnToggleCamGateMode')) {
      const isManual = gateMode === 'manual_on';
      $('btnToggleCamGateMode').className = `btn-esp-gate${isManual ? ' manual' : ''}`;
      $('btnToggleCamGateMode').textContent = isManual ? 'AI: Bật thủ công' : 'AI tự động theo BĐ2';
    }
    if ($('espDeviceLabel')) {
      $('espDeviceLabel').textContent = espOnline ? 'Cảm biến: Trực tuyến' : 'Cảm biến: Đang chờ tín hiệu';
    }
    if ($('espUpdatedAt')) {
      $('espUpdatedAt').textContent = data.updated_at ? `Cập nhật: ${data.updated_at}` : 'Chưa có dữ liệu';
    }

    const grid = $('espStationGrid');
    if (grid && stations.length > 0) {
      grid.innerHTML = stations
        .map((st) => {
          const ui = espLevelClasses(st.alert_level);
          const pct = Math.max(0, Math.min(100, Number(st.percent || 0)));
          const cmTxt = formatViDecimal(st.water_cm, 2);
          const isCamAttached = Number(st.index) === camIdx;
          const isStTrigger = Boolean(st.is_bd2 || Number(st.severity || 0) >= 2);
          const footLeft = isCamAttached
            ? (isStTrigger ? 'AI đang bật' : 'AI chờ BĐ2')
            : (st.is_bd3 ? 'Ngập mức BĐ3' : 'Bình thường');
          return `<div class="esp-station-tile clickable ${ui.tileCls}" data-espid="${escapeHtml(st.id || `saban-tram-${st.index}`)}" role="button" tabindex="0" title="Nhấn để xem biểu đồ biến thiên mực nước">
            <div class="esp-st-top">
              <div>
                <div class="esp-st-name">${escapeHtml(st.name || `Trạm ${st.index}`)}</div>
                <div class="esp-st-zone">${escapeHtml(st.zone || '')}${isCamAttached ? ' • Camera' : ''}</div>
              </div>
              <span class="water-tag ${ui.tagCls}">${escapeHtml(st.alert_label || ui.label)}</span>
            </div>
            <div class="esp-st-mid">
              <div class="esp-st-cm mono">${cmTxt} <small>cm</small></div>
              <div class="esp-st-sub mono">${Math.round(pct)}%</div>
            </div>
            <div class="esp-bar-track">
              <div class="esp-bar-fill" style="width:${pct.toFixed(1)}%"></div>
              <span class="esp-tick" style="left:25%" title="BĐ1"></span>
              <span class="esp-tick" style="left:50%" title="BĐ2"></span>
              <span class="esp-tick bd3" style="left:75%" title="BĐ3"></span>
            </div>
            <div class="esp-st-foot mono">
              <span>${footLeft}</span>
              <span class="esp-chart-link">Xem biểu đồ</span>
            </div>
          </div>`;
        })
        .join('');
    }

    // Ghi nhận điểm dữ liệu mới vào bộ đệm lịch sử cho biểu đồ biến thiên
    const tsKey = data.updated_at || new Date().toTimeString().slice(0, 8);
    if (stations.length > 0 && tsKey !== state.espLastRecordedTs) {
      state.espLastRecordedTs = tsKey;
      const shortT = tsKey.length >= 19 ? tsKey.slice(11, 19) : tsKey;
      stations.forEach((st) => {
        const sid = st.id || `saban-tram-${st.index}`;
        if (!state.espHistoryById[sid]) state.espHistoryById[sid] = [];
        state.espHistoryById[sid].push({
          t: shortT,
          ts: tsKey,
          water_cm: Number(st.water_cm || 0),
          percent: Number(st.percent || 0),
          adc: Number(st.adc || 0),
          alert_level: st.alert_level || 'AN_TOAN',
        });
        if (state.espHistoryById[sid].length > 180) {
          state.espHistoryById[sid].shift();
        }
      });
    }

    // Update attached water-level sensor in CamIP Station (Modal + Map + KPI)
    const camSensor = data.cam_sensor || stations[camIdx - 1] || stations[0] || null;
    if (camSensor) {
      const cui = espLevelClasses(camSensor.alert_level);
      const cpct = Math.max(0, Math.min(100, Number(camSensor.percent || 0)));
      const ccm = formatViDecimal(camSensor.water_cm, 2);

      if ($('camipModalWaterBadge')) {
        $('camipModalWaterBadge').className = `water-tag ${cui.tagCls}`;
        $('camipModalWaterBadge').textContent = `${ccm} cm • ${camSensor.alert_label || cui.label}`;
      }
      if ($('camEspWaterCard')) {
        $('camEspWaterCard').className = `cam-esp-water-card clickable ${cui.tileCls}`;
        $('camEspWaterCard').title = 'Nhấn để xem biểu đồ biến thiên mực nước';
      }
      if ($('camEspSensorName')) {
        $('camEspSensorName').textContent = camSensor.name || 'Cảm biến mực nước — Trạm CamIP';
      }
      if ($('camEspAlertBadge')) {
        $('camEspAlertBadge').className = `water-tag ${cui.tagCls}`;
        $('camEspAlertBadge').textContent = camSensor.alert_label || cui.label;
      }
      if ($('camEspWaterCm')) $('camEspWaterCm').textContent = ccm;
      if ($('camEspPercent')) $('camEspPercent').textContent = `${Math.round(cpct)}%`;
      if ($('camEspAdc')) $('camEspAdc').textContent = `ADC ${Number(camSensor.adc || 0)}`;
      if ($('camEspBarFill')) $('camEspBarFill').style.width = `${cpct.toFixed(1)}%`;
      if ($('camEspUpdatedAt')) {
        $('camEspUpdatedAt').textContent = data.updated_at ? String(data.updated_at).slice(11, 19) : '--:--:--';
      }
      if (!state.sirenActive && $('kpiCamStatus')) {
        $('kpiCamStatus').textContent = aiActive
          ? (camIsTrigger ? 'AI ĐANG GIÁM SÁT (BĐ2+)' : 'AI BẬT THỦ CÔNG')
          : 'TRỰC TIẾP • AI CHỜ BĐ2';
        $('kpiCamStatus').style.color = aiActive ? '#EF4444' : '#0284C7';
      }
      if ($('kpiCamVideos')) {
        $('kpiCamVideos').textContent = aiActive
          ? `${ccm} cm (${camSensor.alert_label || cui.label}) • Đang nhận diện AI`
          : `${ccm} cm • Camera trực tiếp (AI bật khi BĐ2)`;
      }

      const camConnected =
        typeof state.camStatus?.raspi_online === 'boolean'
          ? state.camStatus.raspi_online && Boolean(state.camStatus?.is_camera_connected ?? true)
          : Boolean(state.camStatus?.is_camera_connected ?? state.camStatus?.camera_connected);
      updateCamStationMarkerStatus(camConnected);
    }

    // Cập nhật tức thì toàn bộ trạng thái AI bên trong cửa sổ Camera (nếu đang mở)
    syncCamModalAiUi();

    // Thông báo khi trạng thái nhận diện AI bật/tắt theo mức Báo động 2 (luồng camera vẫn phát liên tục)
    if (prevCamActive !== null && prevCamActive !== aiActive) {
      if (aiActive) {
        showToast(
          camIsTrigger
            ? '🚨 Mực nước chạm Báo động 2 — Nhận diện AI đã tự động kích hoạt!'
            : '🎥 Đã bật nhận diện AI thủ công trên luồng camera.',
          camIsTrigger ? 'alert' : 'success'
        );
      } else {
        showToast('✅ Mực nước dưới Báo động 2 — Tắt nhận diện AI, camera tiếp tục phát bình thường.', 'info');
      }
      if (state.camModalOpen && state.activeCamTab === 'live') {
        if (!$('liveStreamImg')?.classList.contains('loaded')) {
          startLiveMjpegStream();
        }
        setTimeout(pollCamIpStatus, 700);
      }
    }

    if (state.espChartOpen) {
      renderEspLiveChart();
    }
  }

  const ESP_STATION_COLORS = {
    'saban-tram-1': '#0284C7',
    'saban-tram-2': '#059669',
    'saban-tram-3': '#D97706',
    'saban-tram-4': '#DC2626',
  };

  async function syncEspHistoryFromServer() {
    try {
      const resp = await camFetchJson('/api/esp/water-levels/history');
      if (resp?.series && typeof resp.series === 'object') {
        Object.entries(resp.series).forEach(([sid, rows]) => {
          if (Array.isArray(rows) && rows.length > 0) {
            state.espHistoryById[sid] = rows.slice(-180);
          }
        });
      }
    } catch (_) {
      // Fallback to client-side buffer
    }
  }

  async function openEspChartModal(targetId = 'saban-tram-1') {
    const modal = $('espChartModal');
    if (!modal) return;
    state.espChartTargetId = targetId || 'saban-tram-1';
    state.espChartOpen = true;
    modal.classList.remove('hidden');

    $$('.esp-chart-tab', $('espChartTabs')).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.espid === state.espChartTargetId);
    });

    renderEspLiveChart();
    await syncEspHistoryFromServer();
    if (state.espChartOpen) {
      renderEspLiveChart();
    }
  }

  function closeEspChartModal() {
    state.espChartOpen = false;
    $('espChartModal')?.classList.add('hidden');
  }

  function renderEspLiveChart() {
    const canvas = $('espLiveChartCanvas');
    if (!canvas || typeof Chart === 'undefined') return;

    const targetId = state.espChartTargetId || 'saban-tram-1';
    const stations = Array.isArray(state.espWaterData?.stations) ? state.espWaterData.stations : [];
    const isAll = targetId === 'all';

    if (isAll) {
      const bd3Count = stations.filter((s) => s.is_bd3).length;
      if ($('espChartTitle')) $('espChartTitle').textContent = 'Biểu đồ biến thiên mực nước — Cả 4 trạm Sa bàn';
      if ($('espChartBadge')) {
        $('espChartBadge').className = `water-tag ${bd3Count > 0 ? 'bd3' : 'safe'}`;
        $('espChartBadge').textContent = `${bd3Count}/4 trạm BĐ3`;
      }
      const maxSt = stations.reduce((acc, s) => (Number(s.water_cm || 0) > Number(acc?.water_cm || -1) ? s : acc), stations[0]);
      if ($('espStatCm')) $('espStatCm').textContent = `${formatViDecimal(maxSt?.water_cm || 0, 2)} cm (Max)`;
      if ($('espStatPct')) $('espStatPct').textContent = `${Math.round(Number(maxSt?.percent || 0))}%`;
      if ($('espStatAdc')) $('espStatAdc').textContent = String(Number(maxSt?.adc || 0));
      const basePts = state.espHistoryById['saban-tram-1'] || [];
      if ($('espStatPoints')) $('espStatPoints').textContent = String(basePts.length);
    } else {
      const st = stations.find((s) => s.id === targetId) || stations[0] || { id: targetId, name: targetId, water_cm: 0, percent: 0, adc: 0, alert_level: 'AN_TOAN', alert_label: 'An toàn' };
      const ui = espLevelClasses(st.alert_level);
      const pts = state.espHistoryById[targetId] || [];
      if ($('espChartTitle')) $('espChartTitle').textContent = `Biểu đồ biến thiên mực nước — ${st.name || targetId}`;
      if ($('espChartBadge')) {
        $('espChartBadge').className = `water-tag ${ui.tagCls}`;
        $('espChartBadge').textContent = st.alert_label || ui.label;
      }
      if ($('espStatCm')) $('espStatCm').textContent = `${formatViDecimal(st.water_cm, 2)} cm`;
      if ($('espStatPct')) $('espStatPct').textContent = `${Math.round(Number(st.percent || 0))}%`;
      if ($('espStatAdc')) $('espStatAdc').textContent = String(Number(st.adc || 0));
      if ($('espStatPoints')) $('espStatPoints').textContent = String(pts.length);
    }

    const baseSeries = isAll
      ? (state.espHistoryById['saban-tram-1'] || [])
      : (state.espHistoryById[targetId] || []);
    const labels = baseSeries.length > 0 ? baseSeries.map((p) => p.t) : ['Hiện tại'];
    const pointCount = labels.length;

    const datasets = [];
    if (isAll) {
      const ids = ['saban-tram-1', 'saban-tram-2', 'saban-tram-3', 'saban-tram-4'];
      const shortNames = ['Trạm 1', 'Trạm 2', 'Trạm 3', 'Trạm 4 (Cam)'];
      ids.forEach((sid, idx) => {
        const pts = state.espHistoryById[sid] || [];
        const vals = pts.length > 0 ? pts.map((p) => Number(p.water_cm || 0)) : [Number(stations[idx]?.water_cm || 0)];
        datasets.push({
          label: shortNames[idx],
          data: vals,
          borderColor: ESP_STATION_COLORS[sid],
          backgroundColor: 'transparent',
          borderWidth: 2.2,
          tension: 0.25,
          pointRadius: pointCount <= 20 ? 3 : 1.5,
        });
      });
    } else {
      const st = stations.find((s) => s.id === targetId);
      const vals = baseSeries.length > 0 ? baseSeries.map((p) => Number(p.water_cm || 0)) : [Number(st?.water_cm || 0)];
      const lineColor = ESP_STATION_COLORS[targetId] || '#0284C7';
      datasets.push({
        label: st?.name || targetId,
        data: vals,
        borderColor: lineColor,
        backgroundColor: `${lineColor}22`,
        fill: true,
        borderWidth: 2.6,
        tension: 0.25,
        pointRadius: pointCount <= 25 ? 3.2 : 1.8,
      });
    }

    // Các đường ngưỡng tham chiếu BĐ1 (1,0 cm), BĐ2 (2,0 cm), BĐ3 (3,0 cm)
    datasets.push(
      {
        label: 'Ngưỡng BĐ3 (3,0 cm)',
        data: Array(pointCount).fill(3.0),
        borderColor: '#DC2626',
        borderDash: [6, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        fill: false,
      },
      {
        label: 'Ngưỡng BĐ2 (2,0 cm)',
        data: Array(pointCount).fill(2.0),
        borderColor: '#F97316',
        borderDash: [5, 5],
        borderWidth: 1.2,
        pointRadius: 0,
        fill: false,
      },
      {
        label: 'Ngưỡng BĐ1 (1,0 cm)',
        data: Array(pointCount).fill(1.0),
        borderColor: '#D97706',
        borderDash: [4, 5],
        borderWidth: 1.2,
        pointRadius: 0,
        fill: false,
      }
    );

    if (state.espChartInstance) {
      state.espChartInstance.data.labels = labels;
      state.espChartInstance.data.datasets = datasets;
      state.espChartInstance.update('none');
      return;
    }

    state.espChartInstance = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#334155', boxWidth: 12, font: { size: 11 } },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(2).replace('.', ',')} cm`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#64748B', maxTicksLimit: 10, font: { size: 11 } },
            grid: { color: '#E2E8F0' },
          },
          y: {
            min: 0,
            max: 4.2,
            title: { display: true, text: 'Mực nước (cm)', color: '#475569', font: { size: 11, weight: '600' } },
            ticks: {
              color: '#475569',
              stepSize: 0.5,
              callback: (v) => `${Number(v).toFixed(1).replace('.', ',')} cm`,
            },
            grid: { color: '#E2E8F0' },
          },
        },
      },
    });
  }

  function bindEspChartEvents() {
    $('espStationGrid')?.addEventListener('click', (e) => {
      const tile = e.target.closest('.esp-station-tile[data-espid]');
      if (!tile) return;
      openEspChartModal(tile.dataset.espid);
    });
    $('camEspWaterCard')?.addEventListener('click', () => {
      const camIdx = Number(state.espWaterData?.cam_sensor_index || 3);
      openEspChartModal(`saban-tram-${camIdx}`);
    });
    $('btnCloseEspChartModal')?.addEventListener('click', closeEspChartModal);
    $('espChartModal')?.addEventListener('click', (e) => {
      if (e.target === $('espChartModal')) closeEspChartModal();
    });
    $('espChartTabs')?.addEventListener('click', (e) => {
      const tab = e.target.closest('.esp-chart-tab[data-espid]');
      if (!tab) return;
      state.espChartTargetId = tab.dataset.espid;
      $$('.esp-chart-tab', $('espChartTabs')).forEach((b) => b.classList.toggle('active', b === tab));
      renderEspLiveChart();
    });
    $('btnEspChartClear')?.addEventListener('click', async () => {
      Object.keys(state.espHistoryById).forEach((k) => {
        state.espHistoryById[k] = [];
      });
      state.espLastRecordedTs = '';
      try {
        const curAdcs = (state.espWaterData?.stations || []).map((s) => Number(s.adc || 0));
        await camFetchJson('/api/esp/water-levels', {
          method: 'POST',
          body: JSON.stringify({
            device_id: state.espWaterData?.device_id || 'esp32-saban-01',
            cam_sensor_index: state.espWaterData?.cam_sensor_index || 3,
            sensors: curAdcs.length === 4 ? curAdcs : [0, 0, 0, 0],
            clear_history: true,
          }),
        });
      } catch (_) {}
      renderEspLiveChart();
      showToast('Đã xóa lịch sử biểu đồ mực nước ESP32.', 'info');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.espChartOpen) closeEspChartModal();
    });
  }

  async function pollEspWaterLevels() {
    try {
      const data = await camFetchJson('/api/esp/water-levels');
      applyEspWaterLevels(data);
    } catch (_) {
      // Ignore transient poll error; WebSocket or next poll will refresh
    }
  }

  async function resetEspWaterLevels() {
    const btn = $('btnResetEspStations');
    if (btn) btn.disabled = true;
    try {
      const data = await camFetchJson('/api/esp/water-levels', {
        method: 'POST',
        body: JSON.stringify({
          device_id: state.espWaterData?.device_id || 'esp32-saban-01',
          cam_station_id: state.espWaterData?.cam_station_id || 'cam-dbt-dt609',
          cam_sensor_index: state.espWaterData?.cam_sensor_index || 3,
          sensors: [0, 0, 0, 0],
        }),
      });
      applyEspWaterLevels(data);
      showToast('Đã cài lại 4 trạm đo và cảm biến Trạm Cam về 0,00 cm (An toàn).', 'success');
    } catch (err) {
      showToast(`Không thể cài lại: ${err?.message || 'Lỗi kết nối'}`, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function setEspCameraGateMode(mode) {
    try {
      const data = await camFetchJson('/api/esp/camera-gate', {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      applyEspWaterLevels(data);
      // Đồng bộ song song xuống Pi nếu có tunnel để phản hồi ngay lập tức
      if (typeof edgeFetchJson === 'function') {
        edgeFetchJson('/api/esp/camera-gate', {
          method: 'POST',
          body: JSON.stringify({ mode, from_cloud_sync: true }),
        }).catch(() => {});
      }
    } catch (err) {
      showToast(`Không thể đổi chế độ AI: ${err?.message || 'Lỗi kết nối'}`, 'error');
    }
  }

  async function bootstrap() {
    startSystemClock();
    await autoDiscoverRasPiCloudTunnel();
    bindGlobalEvents();
    bindEspChartEvents();
    $('btnResetEspStations')?.addEventListener('click', resetEspWaterLevels);
    $('espCamTriggerPill')?.addEventListener('click', () => openCamIpModal(CAMIP_CAMERAS[0], 'live'));
    const onToggleAiMode = () => {
      const curMode = String(state.espWaterData?.camera_gate_mode || 'auto_bd3');
      setEspCameraGateMode(curMode === 'manual_on' ? 'auto_bd3' : 'manual_on');
    };
    $('btnToggleCamGateMode')?.addEventListener('click', onToggleAiMode);
    $('btnCamModalToggleAi')?.addEventListener('click', onToggleAiMode);
    initFloodMap();
    initChartSelector();
    initZoneCanvasInteractions();
    initIncidentPlayerControls();

    // Connect single unified WebSocket to Render Cloud Backend
    connectCamWebSocket();
    await Promise.all([
      loadHydrologyData(),
      loadForecastTrends(),
      loadCommunityReports(),
      refreshCamIpData(),
      pollEspWaterLevels(),
    ]);

    // Periodic live telemetry refresh
    setInterval(pollCamIpStatus, 5000);
    setInterval(pollEspWaterLevels, 2500);
    setInterval(loadCommunityReports, 15000);
    setInterval(() => {
      loadHydrologyData();
      loadForecastTrends();
    }, 60000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
