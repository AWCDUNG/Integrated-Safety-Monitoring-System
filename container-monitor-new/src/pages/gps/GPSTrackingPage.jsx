// src/pages/gps/GPSTrackingPage.jsx
// Theo dõi Hành trình & Định vị GPS — Tích hợp Định tuyến lộ trình an toàn (A → B), vệt hành trình & bản đồ toàn khung hình
import { useState, useEffect, useRef, useMemo } from 'react';
import {
  MapPin,
  Navigation,
  Compass,
  Gauge,
  Radio,
  Route,
  Layers,
  Crosshair,
  Maximize2,
  Minimize2,
  LoaderCircle,
  Truck,
  Cpu,
  Hash,
  User,
  ShieldCheck,
  X,
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api, { getErrorMessage } from '../../services/api';
import toast from 'react-hot-toast';
import StatCard from '../../components/ui/StatCard';
import TelemetrySourceBadge from '../../components/ui/TelemetrySourceBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import { FitAllMarkers } from '../dashboard/components/MapComponents';
import { createTruckIcon } from '../dashboard/components/mapIcons';
import { getVehicleAlertInfo, useThresholds } from '../../lib/thresholds';
import useSafeRoutePlanner from '../../hooks/useSafeRoutePlanner';
import RoutePlannerPanel from '../../components/map/RoutePlannerPanel';
import RoutePlannerMapLayer from '../../components/map/RoutePlannerMapLayer';

const TILES = {
  google: {
    label: 'Bản đồ đường phố',
    url: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    subdomains: '0123',
    attribution: '&copy; Google Maps',
    maxZoom: 20,
  },
  satellite: {
    label: 'Ảnh vệ tinh (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri',
    maxZoom: 19,
  },
};

const isValidCoord = (lat, lng) =>
  typeof lat === 'number' &&
  typeof lng === 'number' &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  !(lat === 0 && lng === 0);

const MapSyncController = ({ center, focusKey, isFullscreen }) => {
  const map = useMap();
  const lastFocusedRef = useRef('');

  useEffect(() => {
    if (!center || !isValidCoord(center[0], center[1])) return;
    const key = `${focusKey}:${center[0].toFixed(4)},${center[1].toFixed(4)}`;
    if (lastFocusedRef.current.startsWith(`${focusKey}:`)) return;
    lastFocusedRef.current = key;
    map.setView(center, 14);
  }, [center, focusKey, map]);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 180);
    return () => clearTimeout(timer);
  }, [isFullscreen, map]);

  return null;
};

const GPSTrackingPage = () => {
  const { isAdmin, isGuest } = useAuth();
  const { socket, connected } = useSocket();
  const { statusOf, hint, values: thresholdValues } = useThresholds();
  const [data, setData] = useState(null);
  const [containers, setContainers] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState('');
  const [allDevicesData, setAllDevicesData] = useState([]);
  const [trail, setTrail] = useState([]);
  const [showTrail, setShowTrail] = useState(true);
  const [tileKey, setTileKey] = useState('google');
  const [fitTrigger, setFitTrigger] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loading, setLoading] = useState(true);

  const selectedDeviceRef = useRef('');
  const allDevicesRef = useRef([]);
  const containersRef = useRef([]);

  useEffect(() => {
    containersRef.current = containers;
  }, [containers]);

  useEffect(() => {
    selectedDeviceRef.current = selectedDevice;
  }, [selectedDevice]);

  useEffect(() => {
    allDevicesRef.current = allDevicesData;
  }, [allDevicesData]);

  const currentContainer = containers.find((c) => c.deviceId === selectedDevice) || null;
  const lat = data?.latitude;
  const lng = data?.longitude;
  const hasValidCoord = isValidCoord(lat, lng);
  const currentCode = currentContainer?.code;

  const vehicleCoord = useMemo(
    () => (hasValidCoord ? { lat, lng, label: currentCode || selectedDevice } : null),
    [hasValidCoord, lat, lng, currentCode, selectedDevice]
  );

  const hazardPoints = useMemo(() => {
    const pts = [];
    for (const { container: c, data: d } of allDevicesData) {
      if (!c || !isValidCoord(d?.latitude, d?.longitude)) continue;
      if (c.deviceId === selectedDevice) continue;
      const { level } = getVehicleAlertInfo(d, thresholdValues);
      if (level === 'danger' || level === 'warning') {
        pts.push({ lat: d.latitude, lng: d.longitude, label: c.code, level });
      }
    }
    return pts;
  }, [allDevicesData, selectedDevice, thresholdValues]);

  const planner = useSafeRoutePlanner({
    vehicleCoord,
    hazardPoints,
  });

  useEffect(() => {
    if (!isFullscreen || planner.pickMode) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen, planner.pickMode]);

  useEffect(() => {
    let cancelled = false;
    const canViewFleet = isAdmin() || isGuest();

    const loadInitial = async () => {
      try {
        let list = [];
        let allData = [];

        if (canViewFleet) {
          const [cRes, dRes] = await Promise.all([
            api.get('/containers'),
            api.get('/device-data/all').catch(() => ({ data: { data: [] } })),
          ]);
          list = cRes.data?.data || [];
          allData = dRes.data?.data || [];
        } else {
          const myRes = await api.get('/containers/my').catch(() => ({ data: { data: null } }));
          if (myRes.data?.data) {
            const myContainer = myRes.data.data;
            list = [myContainer];
            if (myContainer.deviceId) {
              const latestRes = await api
                .get('/device-data/latest', { params: { deviceId: myContainer.deviceId } })
                .catch(() => ({ data: { data: null } }));
              if (latestRes.data?.data) allData = [latestRes.data.data];
            }
          }
        }

        if (cancelled) return;
        setContainers(list);

        const results = list.map((c) => ({
          container: c,
          data: allData.find((d) => d.deviceId === c.deviceId) || null,
        }));
        setAllDevicesData(results.filter((r) => isValidCoord(r.data?.latitude, r.data?.longitude)));

        if (list.length > 0 && list[0]?.deviceId) {
          const firstDevice = list[0].deviceId;
          setSelectedDevice(firstDevice);
          const firstData = allData.find((d) => d.deviceId === firstDevice) || null;
          setData(firstData);
        }
      } catch (err) {
        if (!cancelled) toast.error(getErrorMessage(err, 'Không tải được dữ liệu GPS phương tiện'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, isGuest]);

  useEffect(() => {
    if (!selectedDevice || selectedDevice === 'undefined') return;
    let cancelled = false;

    const found = allDevicesRef.current.find((item) => item.container?.deviceId === selectedDevice);
    queueMicrotask(() => {
      if (!cancelled) {
        setData(found?.data || null);
        setTrail([]);
      }
    });

    Promise.all([
      api.get('/device-data/latest', { params: { deviceId: selectedDevice } }).catch(() => ({ data: { data: null } })),
      api.get('/device-data/history', { params: { deviceId: selectedDevice, limit: 60 } }).catch(() => ({ data: { data: [] } })),
    ]).then(([latestRes, histRes]) => {
      if (cancelled) return;
      setData(latestRes.data?.data || found?.data || null);

      const histRows = (histRes.data?.data || [])
        .slice()
        .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

      const pts = [];
      for (const r of histRows) {
        if (!isValidCoord(r.latitude, r.longitude)) continue;
        const prev = pts[pts.length - 1];
        if (!prev || prev[0] !== r.latitude || prev[1] !== r.longitude) {
          pts.push([r.latitude, r.longitude]);
        }
      }
      setTrail(pts);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedDevice]);

  useEffect(() => {
    if (!socket) return;
    const handleNewData = (newRecord) => {
      if (!newRecord?.deviceId) return;

      if (newRecord.deviceId === selectedDeviceRef.current) {
        setData(newRecord);
        if (isValidCoord(newRecord.latitude, newRecord.longitude)) {
          setTrail((prev) => {
            const last = prev[prev.length - 1];
            if (last && last[0] === newRecord.latitude && last[1] === newRecord.longitude) return prev;
            return [...prev.slice(-119), [newRecord.latitude, newRecord.longitude]];
          });
        }
      }

      if (isValidCoord(newRecord.latitude, newRecord.longitude)) {
        setAllDevicesData((prev) => {
          const idx = prev.findIndex((item) => item.container?.deviceId === newRecord.deviceId);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = { ...updated[idx], data: newRecord };
            return updated;
          }
          const matched = containersRef.current.find((c) => c.deviceId === newRecord.deviceId);
          return matched ? [...prev, { container: matched, data: newRecord }] : prev;
        });
      }
    };

    socket.on('newDeviceData', handleNewData);
    return () => {
      socket.off('newDeviceData', handleNewData);
    };
  }, [socket]);

  const mapCenter = useMemo(
    () => (isValidCoord(lat, lng) ? [lat, lng] : [10.7769, 106.7009]),
    [lat, lng]
  );

  const activeTile = TILES[tileKey] || TILES.google;
  const lastTime = data?.timestamp
    ? new Date(data.timestamp).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <section className="space-y-5">
      {/* Thẻ Header điều hành */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:text-blue-400">
              <MapPin className="size-5" />
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">Theo dõi Hành trình & Định vị GPS</h1>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  <span className="relative flex size-2">
                    {connected && (
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    )}
                    <span
                      className={`relative inline-flex size-2 rounded-full ${
                        connected ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                  </span>
                  {lastTime ? <span className="font-mono">Mẫu lúc {lastTime}</span> : 'Trực tuyến · chờ mẫu'}
                </span>
              </div>

              <p className="text-xs text-slate-500">
                Giám sát tọa độ vệ tinh WGS84, vẽ vệt hành trình lịch sử và lập lộ trình A → B ít nguy hiểm nhất
              </p>

              {currentContainer && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    <Cpu className="size-3" />
                    {currentContainer.deviceId}
                  </span>
                  <TelemetrySourceBadge data={data} />
                  {currentContainer.licensePlate && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      <Hash className="size-3 text-slate-400" />
                      {currentContainer.licensePlate}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    <User className="size-3 text-slate-400" />
                    {currentContainer.assignedDriver?.name || 'Chưa gán tài xế'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {containers.length > 0 ? (
              <select
                value={selectedDevice}
                onChange={(e) => setSelectedDevice(e.target.value)}
                aria-label="Chọn thiết bị định vị"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
              >
                {containers.map((c) => (
                  <option key={c.deviceId} value={c.deviceId}>
                    {c.code} — {c.name || c.deviceId}
                  </option>
                ))}
              </select>
            ) : (
              <select
                disabled
                value=""
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-400 cursor-not-allowed"
              >
                <option value="">Chưa có thiết bị được gán</option>
              </select>
            )}
          </div>
        </div>

        {loading ? (
          <div className="border-t border-blue-100 bg-blue-50/60 px-4 sm:px-5 py-2 flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-300">
            <LoaderCircle className="size-3.5 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
            <span>Đang đồng bộ vị trí GPS và lịch sử lộ trình từ máy chủ...</span>
          </div>
        ) : containers.length === 0 ? (
          <div className="border-t border-amber-200 bg-amber-50 px-4 sm:px-5 py-2 flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-300">
            <Truck className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Chưa có phương tiện nào được phân công — bạn vẫn có thể mở Lập lộ trình A → B ngay trên bản đồ bên dưới.</span>
          </div>
        ) : !hasValidCoord ? (
          <div className="border-t border-slate-100 bg-slate-50 px-4 sm:px-5 py-2 flex items-center gap-2 text-xs text-slate-600">
            <Radio className="size-3.5 shrink-0 animate-pulse text-blue-600 dark:text-blue-400" />
            <span>
              Thiết bị <strong className="font-mono text-slate-800">{selectedDevice}</strong> chưa khóa tọa độ vệ tinh — bạn vẫn có thể bấm <strong>Lập lộ trình A → B</strong> để tính tuyến đường an toàn trước khi xe lăn bánh.
            </span>
          </div>
        ) : null}
      </div>

      {/* 4 Thẻ tọa độ & tốc độ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Navigation}
          label="Vĩ độ (Latitude)"
          value={typeof data?.latitude === 'number' ? data.latitude.toFixed(6) : null}
          unit="°N"
          status={hasValidCoord ? 'ok' : 'neutral'}
          subtitle="Hệ quy chiếu toàn cầu WGS84"
          footerLabel="Điểm lộ trình lưu"
          footerRight={<span className="font-mono text-[11px] font-bold text-slate-700">{trail.length} điểm</span>}
        />

        <StatCard
          icon={Compass}
          label="Kinh độ (Longitude)"
          value={typeof data?.longitude === 'number' ? data.longitude.toFixed(6) : null}
          unit="°E"
          status={hasValidCoord ? 'ok' : 'neutral'}
          subtitle="Hệ quy chiếu toàn cầu WGS84"
          footerLabel="Xe có tín hiệu GPS"
          footerRight={
            <span className="font-mono text-[11px] font-bold text-slate-700">
              {allDevicesData.length}/{containers.length}
            </span>
          }
        />

        <StatCard
          icon={Gauge}
          label="Tốc độ di chuyển GPS"
          value={typeof data?.speed === 'number' ? data.speed.toFixed(1) : null}
          unit="km/h"
          status={!data ? 'neutral' : statusOf('speed', data?.speed)}
          progress={typeof data?.speed === 'number' ? (data.speed / 120) * 100 : null}
          subtitle={hint('speed')}
          footerLabel="Trạng thái lăn bánh"
          footerRight={
            <span className="font-mono text-[11px] font-bold text-slate-700">
              {!data ? '—' : data.speed > 1 ? 'Đang chạy' : 'Đang dừng'}
            </span>
          }
        />

        <StatCard
          icon={Radio}
          label="Chất lượng khóa vệ tinh"
          value={!data ? null : data.isValid ? 'HỢP LỆ' : 'YẾU'}
          status={!data ? 'neutral' : data.isValid ? 'ok' : 'warning'}
          progress={!data ? null : data.isValid ? 100 : 35}
          subtitle={!data ? 'Đang chờ bản tin NMEA từ ESP32' : data.isValid ? 'Đã khóa ≥ 4 vệ tinh GPS' : 'Tín hiệu khuất / lưu đệm'}
          footerLabel="Lộ trình A → B"
          footerRight={
            <span className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              {planner.selectedRoute ? `An toàn ${planner.selectedRoute.safetyScore}/100` : 'Chưa lập'}
            </span>
          }
        />
      </div>

      {/* Khung Bản đồ lớn toàn màn hình + Tích hợp Lập lộ trình an toàn A → B */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-[9999] h-screen w-screen bg-white flex flex-col'
            : 'w-full rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden flex flex-col'
        }
      >
        {/* Thanh công cụ trên đỉnh bản đồ */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <Route className="size-4 text-blue-600 dark:text-blue-400" />
            <span>Bản đồ hành trình & Định tuyến an toàn</span>
            {currentContainer && (
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                {currentContainer.code}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Nút bật/tắt bảng Lập lộ trình A → B */}
            <button
              type="button"
              onClick={() => planner.setIsOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                planner.isOpen || planner.selectedRoute
                  ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 shadow-2xs'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
              }`}
            >
              <ShieldCheck className="size-3.5" />
              <span>Lập lộ trình A → B</span>
              {planner.selectedRoute && (
                <span className="rounded bg-white/20 px-1.5 py-0.2 font-mono text-[10px]">
                  {planner.selectedRoute.safetyScore}/100
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowTrail((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                showTrail
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Route className="size-3.5" />
              <span>Vệt xe đi ({trail.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTileKey((k) => (k === 'google' ? 'satellite' : 'google'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Layers className="size-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{tileKey === 'google' ? 'Vệ tinh' : 'Bản đồ'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFitTrigger((n) => n + 1)}
              disabled={allDevicesData.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <Crosshair className="size-3.5" />
              <span className="hidden sm:inline">Toàn đội xe</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                isFullscreen
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'bg-blue-600 text-white hover:bg-blue-700 shadow-2xs'
              }`}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="size-3.5" />
                  <span>Thu nhỏ (Esc)</span>
                </>
              ) : (
                <>
                  <Maximize2 className="size-3.5" />
                  <span>Toàn màn hình</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div
          className={
            isFullscreen
              ? 'relative flex-1 w-full bg-slate-100'
              : 'relative w-full h-[calc(100vh-11rem)] min-h-[560px] bg-slate-100'
          }
        >
          {/* Ngăn kéo Lập lộ trình an toàn A → B */}
          <RoutePlannerPanel
            planner={planner}
            vehicleLabel={currentCode}
            hasVehicleGps={hasValidCoord}
          />

          {/* Thẻ tóm tắt nhỏ khi thu gọn ngăn kéo */}
          {!planner.isOpen && planner.selectedRoute && (
            <div className="absolute top-3.5 right-3.5 z-[1000] rounded-xl bg-white/95 border border-slate-200 px-3.5 py-2.5 shadow-lg backdrop-blur-md max-w-xs flex items-center gap-2.5 animate-in">
              <div className="grid size-7 place-items-center rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200 shrink-0">
                <ShieldCheck className="size-3.5" />
              </div>
              <button
                type="button"
                onClick={() => planner.setIsOpen(true)}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <span className="text-xs font-bold text-slate-900 block truncate">
                  Lộ trình A → B ({planner.selectedRoute.safetyScore}/100)
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {planner.selectedRoute.distanceKm} km · ~{planner.selectedRoute.durationMin} phút · Bấm mở lại
                </span>
              </button>
              <button
                type="button"
                onClick={planner.clearPlanner}
                aria-label="Xóa lộ trình A đến B"
                className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}

          <MapContainer
            center={mapCenter}
            zoom={14}
            style={{ height: '100%', width: '100%' }}
            scrollWheelZoom={true}
            zoomControl={false}
          >
            <ZoomControl position="bottomright" />
            <TileLayer
              key={tileKey}
              attribution={activeTile.attribution}
              url={activeTile.url}
              {...(activeTile.subdomains ? { subdomains: activeTile.subdomains } : {})}
              maxZoom={activeTile.maxZoom}
            />
            <MapSyncController
              center={hasValidCoord ? mapCenter : null}
              focusKey={selectedDevice}
              isFullscreen={isFullscreen}
            />
            <FitAllMarkers allDevicesData={allDevicesData} trigger={fitTrigger} />

            {/* Lớp vẽ các tuyến đường an toàn A → B */}
            <RoutePlannerMapLayer
              origin={planner.origin}
              destination={planner.destination}
              routes={planner.routes}
              selectedRoute={planner.selectedRoute}
              priorityMode={planner.priorityMode}
              pickMode={planner.pickMode}
              fitSeq={planner.fitSeq}
              isPanelOpen={planner.isOpen}
              onMapPick={planner.handleMapPick}
              onSelectRoute={planner.selectRoute || planner.setSelectedRouteId}
              onDragOrigin={planner.handleDragOrigin}
              onDragDestination={planner.handleDragDestination}
            />

            {/* Vệt lộ trình lịch sử thực tế của xe */}
            {showTrail && trail.length > 1 && (
              <>
                <Polyline
                  positions={trail}
                  pathOptions={{ color: '#3b82f6', weight: 9, opacity: 0.18, lineCap: 'round', lineJoin: 'round' }}
                />
                <Polyline
                  positions={trail}
                  pathOptions={{ color: '#2563eb', weight: 3.5, opacity: 0.9, dashArray: '6 4', lineCap: 'round' }}
                />
              </>
            )}

            {allDevicesData.map(({ container, data: d }) => {
              const isSelected = container.deviceId === selectedDevice;
              const alertLevel = getVehicleAlertInfo(d).level;
              const status = alertLevel === 'unknown' ? 'ok' : alertLevel;
              const icon = createTruckIcon(status, isSelected);

              return (
                <Marker
                  key={container._id}
                  position={[d.latitude, d.longitude]}
                  icon={icon}
                  eventHandlers={{
                    click: (e) => {
                      if (planner.pickMode) {
                        L.DomEvent.stopPropagation(e);
                        planner.handleMapPick(d.latitude, d.longitude);
                        return;
                      }
                      setSelectedDevice(container.deviceId);
                    },
                  }}
                >
                  <Popup className="premium-popup">
                    <div className="min-w-[220px] p-1 font-sans">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm">{container.code}</span>
                        <span className="font-mono text-[10px] font-semibold text-blue-600">{container.deviceId}</span>
                      </div>
                      <div className="text-slate-500 text-xs mt-0.5">{container.name}</div>
                      <hr className="my-2 border-slate-200" />
                      <div className="space-y-1 text-xs text-slate-700">
                        {container.licensePlate && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Biển số</span>
                            <span className="font-semibold">{container.licensePlate}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-slate-400">Tài xế</span>
                          <span className="font-semibold">{container.assignedDriver?.name || 'Chưa gán'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Tốc độ</span>
                          <span className="font-mono font-bold text-blue-600">{d.speed?.toFixed(1) ?? '0.0'} km/h</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Tọa độ</span>
                          <span className="font-mono text-[11px]">
                            {d.latitude.toFixed(5)}, {d.longitude.toFixed(5)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      </div>
    </section>
  );
};

export default GPSTrackingPage;
