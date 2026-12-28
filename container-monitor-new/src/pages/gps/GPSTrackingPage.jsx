// src/pages/gps/GPSTrackingPage.jsx
// Theo dõi Hành trình & Định vị GPS — Tích hợp Định tuyến lộ trình an toàn (A → B), vệt hành trình & bản đồ toàn khung hình
import { useState, useEffect, useRef, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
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
  Play,
  Pause,
  Square,
  Download,
  LocateFixed,
  Clock,
  AlertOctagon,
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api, { getErrorMessage } from '../../services/api';
import toast from 'react-hot-toast';
import StatCard from '../../components/ui/StatCard';
import TelemetrySourceBadge from '../../components/ui/TelemetrySourceBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import {
  queryKeys,
  fetchContainers,
  fetchAllDevicesLatest,
  fetchDeviceLatest,
  fetchDeviceHistory,
} from '../../lib/queryClient';
import { useTelemetryStore } from '../../stores/telemetryStore';
import { FitAllMarkers } from '../dashboard/components/MapComponents';
import { createTruckIcon, routeOriginIcon, userLocationIcon } from '../dashboard/components/mapIcons';
import { getVehicleAlertInfo, useThresholds } from '../../lib/thresholds';
import { buildRouteHazardPoints } from '../../lib/roadHazardMeta';
import { downloadCsvFile } from '../../lib/csv';
import {
  isValidGpsCoord,
  buildTrailPoints,
  appendLiveTrailPoint,
  computeTrailStats,
  getTrailWindowFromIso,
} from '../../lib/gpsTrail';
import useSafeRoutePlanner from '../../hooks/useSafeRoutePlanner';
import useRoadHazards from '../../hooks/useRoadHazards';
import RoutePlannerPanel from '../../components/map/RoutePlannerPanel';
import RoutePlannerMapLayer from '../../components/map/RoutePlannerMapLayer';
import RoadHazardsLayer from '../../components/map/RoadHazardsLayer';
import ReportHazardModal from '../../components/map/ReportHazardModal';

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

const TRAIL_WINDOWS = [
  { key: '30m', label: '30 phút' },
  { key: '1h', label: '1 giờ' },
  { key: '3h', label: '3 giờ' },
  { key: 'today', label: 'Hôm nay' },
  { key: 'all', label: '500 mẫu' },
];

const MapSyncController = ({
  center,
  focusKey,
  isFullscreen,
  followActive,
  onUserDrag,
  trailPositions,
  fitTrailSeq,
}) => {
  const map = useMap();
  const lastFocusedKeyRef = useRef('');
  const lastPanCoordRef = useRef('');

  useMapEvents({
    dragstart() {
      onUserDrag?.();
    },
  });

  useEffect(() => {
    if (!center || !isValidGpsCoord(center[0], center[1])) return;
    const coordSig = `${center[0].toFixed(5)},${center[1].toFixed(5)}`;
    const firstForFocus = !lastFocusedKeyRef.current.startsWith(`${focusKey}:`);

    if (firstForFocus) {
      lastFocusedKeyRef.current = `${focusKey}:${coordSig}`;
      lastPanCoordRef.current = coordSig;
      map.setView(center, 15);
      return;
    }

    if (!followActive) {
      lastPanCoordRef.current = '';
      return;
    }

    if (lastPanCoordRef.current !== coordSig) {
      lastPanCoordRef.current = coordSig;
      map.panTo(center, { animate: true, duration: 0.65 });
    }
  }, [center, focusKey, followActive, map]);

  useEffect(() => {
    if (!fitTrailSeq || !trailPositions?.length) return;
    if (trailPositions.length === 1) {
      map.setView(trailPositions[0], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(trailPositions), {
      padding: [48, 48],
      maxZoom: 16,
      duration: 0.85,
    });
  }, [fitTrailSeq, trailPositions, map]);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 180);
    return () => clearTimeout(timer);
  }, [isFullscreen, map]);

  return null;
};

const GPSTrackingPage = () => {
  const { user, isAdmin, isGuest } = useAuth();
  const { socket, connected } = useSocket();
  const { statusOf, hint, values: thresholdValues } = useThresholds();
  const [manualDevice, setManualDevice] = useState('');
  const [liveTrailExtra, setLiveTrailExtra] = useState({ key: '', points: [] });
  const [trailWindow, setTrailWindow] = useState('3h');
  const [showTrail, setShowTrail] = useState(true);
  const [followVehicle, setFollowVehicle] = useState(true);
  const [fitTrailSeq, setFitTrailSeq] = useState(0);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayPaused, setReplayPaused] = useState(false);
  const [replayIdx, setReplayIdx] = useState(0);
  const [replaySpeed, setReplaySpeed] = useState(3);
  const [tileKey, setTileKey] = useState('google');
  const [fitTrigger, setFitTrigger] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reportPickMode, setReportPickMode] = useState(false);
  const [pendingReportCoord, setPendingReportCoord] = useState(null);
  const roadHazardsCtrl = useRoadHazards();

  const canViewFleet = isAdmin() || isGuest();
  const scope = canViewFleet ? 'fleet' : 'my';
  const hasUser = Boolean(user?.role);

  const containersQuery = useQuery({
    queryKey: queryKeys.containers(scope),
    queryFn: () => fetchContainers(canViewFleet),
    enabled: hasUser,
    staleTime: 30_000,
  });

  const containers = useMemo(() => containersQuery.data || [], [containersQuery.data]);

  const selectedDevice = useMemo(() => {
    if (manualDevice && containers.some((c) => c.deviceId === manualDevice)) {
      return manualDevice;
    }
    return containers[0]?.deviceId || '';
  }, [manualDevice, containers]);

  const setSelectedDevice = (nextDevice) => {
    setManualDevice(nextDevice || '');
    setIsReplaying(false);
    setReplayPaused(false);
    setReplayIdx(0);
  };

  const allLatestQuery = useQuery({
    queryKey: queryKeys.allDevicesLatest(),
    queryFn: fetchAllDevicesLatest,
    enabled: hasUser && canViewFleet,
    staleTime: 15_000,
  });

  const singleLatestQuery = useQuery({
    queryKey: queryKeys.deviceLatest(selectedDevice),
    queryFn: () => fetchDeviceLatest(selectedDevice),
    enabled: hasUser && !canViewFleet && Boolean(selectedDevice),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (Array.isArray(allLatestQuery.data) && allLatestQuery.data.length > 0) {
      useTelemetryStore.getState().hydrateMany(allLatestQuery.data);
    }
  }, [allLatestQuery.data]);

  useEffect(() => {
    if (singleLatestQuery.data?.deviceId) {
      useTelemetryStore.getState().hydrateMany([singleLatestQuery.data]);
    }
  }, [singleLatestQuery.data]);

  const latestByDevice = useTelemetryStore((state) => state.latestByDevice);

  const allDevicesData = useMemo(() => {
    const restFallback = new Map();
    if (Array.isArray(allLatestQuery.data)) {
      for (const d of allLatestQuery.data) {
        if (d?.deviceId) restFallback.set(d.deviceId, d);
      }
    } else if (singleLatestQuery.data?.deviceId) {
      restFallback.set(singleLatestQuery.data.deviceId, singleLatestQuery.data);
    }

    return containers
      .map((c) => ({
        container: c,
        data: latestByDevice[c.deviceId] || restFallback.get(c.deviceId) || null,
      }))
      .filter((r) => isValidGpsCoord(r.data?.latitude, r.data?.longitude));
  }, [containers, latestByDevice, allLatestQuery.data, singleLatestQuery.data]);

  const data = useMemo(() => {
    if (!selectedDevice) return null;
    if (latestByDevice[selectedDevice]) return latestByDevice[selectedDevice];
    const fromAll = Array.isArray(allLatestQuery.data)
      ? allLatestQuery.data.find((d) => d.deviceId === selectedDevice)
      : null;
    return fromAll || singleLatestQuery.data || null;
  }, [selectedDevice, latestByDevice, allLatestQuery.data, singleLatestQuery.data]);

  const loading = containersQuery.isLoading && containers.length === 0;

  // Tải vệt hành trình tối ưu chỉ lấy các trường GPS (fields='gps' giảm ~75% dung lượng JSON)
  const trailFromIso = useMemo(() => getTrailWindowFromIso(trailWindow), [trailWindow]);
  const trailKey = `${selectedDevice}:${trailWindow}`;
  const historyQuery = useQuery({
    queryKey: queryKeys.deviceHistory(selectedDevice, {
      limit: 500,
      from: trailFromIso || '',
      fields: 'gps',
    }),
    queryFn: () =>
      fetchDeviceHistory(selectedDevice, {
        limit: 500,
        from: trailFromIso || undefined,
        fields: 'gps',
      }),
    enabled: Boolean(selectedDevice && selectedDevice !== 'undefined'),
    staleTime: 25_000,
  });

  const baseTrail = useMemo(
    () => buildTrailPoints(historyQuery.data || [], 500),
    [historyQuery.data]
  );

  const trail = useMemo(() => {
    if (liveTrailExtra.key !== trailKey || liveTrailExtra.points.length === 0) {
      return baseTrail;
    }
    let merged = baseTrail;
    for (const pt of liveTrailExtra.points) {
      merged = appendLiveTrailPoint(merged, pt, 500);
    }
    return merged;
  }, [baseTrail, liveTrailExtra, trailKey]);

  const selectedDeviceRef = useRef('');
  useEffect(() => {
    selectedDeviceRef.current = selectedDevice;
  }, [selectedDevice]);

  const currentContainer = containers.find((c) => c.deviceId === selectedDevice) || null;
  const lat = data?.latitude;
  const lng = data?.longitude;
  const hasValidCoord = isValidGpsCoord(lat, lng);
  const currentCode = currentContainer?.code;

  const trailStats = useMemo(() => computeTrailStats(trail), [trail]);
  const trailPositions = useMemo(() => trail.map((p) => [p.lat, p.lng]), [trail]);
  const replayPoint = isReplaying && trail[replayIdx] ? trail[replayIdx] : null;
  const replayPositions = useMemo(
    () => (isReplaying ? trail.slice(0, replayIdx + 1).map((p) => [p.lat, p.lng]) : []),
    [isReplaying, trail, replayIdx]
  );

  const vehicleCoord = useMemo(
    () => (hasValidCoord ? { lat, lng, label: currentCode || selectedDevice } : null),
    [hasValidCoord, lat, lng, currentCode, selectedDevice]
  );

  const hazardPoints = useMemo(
    () =>
      buildRouteHazardPoints({
        allDevicesData,
        excludeDeviceId: selectedDevice,
        thresholdValues,
        roadHazards: roadHazardsCtrl.hazards,
      }),
    [allDevicesData, selectedDevice, thresholdValues, roadHazardsCtrl.hazards]
  );

  const planner = useSafeRoutePlanner({
    vehicleCoord,
    hazardPoints,
  });

  const effectiveReportPickMode = reportPickMode && !planner.pickMode;

  useEffect(() => {
    if (!planner.pickMode) return;
    queueMicrotask(() => setReportPickMode(false));
  }, [planner.pickMode]);

  useEffect(() => {
    if (!isFullscreen && !effectiveReportPickMode) return;
    if (planner.pickMode || pendingReportCoord) return;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (effectiveReportPickMode) {
        setReportPickMode(false);
        return;
      }
      if (isFullscreen) setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen, planner.pickMode, effectiveReportPickMode, pendingReportCoord]);

  // Vòng lặp Phát lại (Replay) hành trình đã đi
  useEffect(() => {
    if (!isReplaying || replayPaused || trail.length < 2) return;
    const stepMs = replaySpeed === 8 ? 80 : replaySpeed === 3 ? 200 : 600;
    const timer = setInterval(() => {
      setReplayIdx((cur) => {
        if (cur >= trail.length - 1) {
          setReplayPaused(true);
          return cur;
        }
        return cur + 1;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [isReplaying, replayPaused, replaySpeed, trail.length]);

  // Nối điểm GPS mới từ Socket.IO trực tiếp vào vệt hành trình đang hiển thị
  useEffect(() => {
    if (!socket) return;
    const handleNewData = (newRecord) => {
      if (!newRecord?.deviceId) return;
      if (newRecord.deviceId !== selectedDeviceRef.current) return;
      if (!isValidGpsCoord(newRecord.latitude, newRecord.longitude)) return;

      setLiveTrailExtra((prev) => {
        const list = prev.key === trailKey ? prev.points : [];
        return { key: trailKey, points: [...list, newRecord].slice(-250) };
      });
    };

    socket.on('newDeviceData', handleNewData);
    return () => {
      socket.off('newDeviceData', handleNewData);
    };
  }, [socket, trailKey]);

  const mapCenter = useMemo(
    () => (isValidGpsCoord(lat, lng) ? [lat, lng] : [10.7769, 106.7009]),
    [lat, lng]
  );

  const startReplay = () => {
    if (trail.length < 2) return;
    setShowTrail(true);
    setFollowVehicle(false);
    setReplayIdx(0);
    setReplayPaused(false);
    setIsReplaying(true);
    setFitTrailSeq((s) => s + 1);
  };

  const stopReplay = () => {
    setIsReplaying(false);
    setReplayPaused(false);
    setReplayIdx(0);
  };

  const handleExportTrailCsv = () => {
    if (!trail.length) return;
    const header = 'Thoi gian,Vi do (Lat),Kinh do (Lng),Toc do (km/h)';
    const lines = trail.map((p) => {
      const t = new Date(p.ts).toLocaleString('vi-VN');
      return `"${t}",${p.lat.toFixed(6)},${p.lng.toFixed(6)},${p.speed.toFixed(1)}`;
    });
    downloadCsvFile(`hanh-trinh-${selectedDevice || 'device'}-${Date.now()}.csv`, [header, ...lines]);
  };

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
          footerLabel="Hành trình đã đi"
          footerRight={
            <span className="font-mono text-[11px] font-bold text-slate-700">
              {trailStats.pointCount > 1 ? `${trailStats.totalKm} km · ${trail.length} điểm` : `${trail.length} điểm`}
            </span>
          }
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

            {roadHazardsCtrl.canReport ? (
              <button
                type="button"
                onClick={() => {
                  const next = !effectiveReportPickMode;
                  if (next) {
                    planner.setPickMode(null);
                    setFollowVehicle(false);
                  }
                  setReportPickMode(next);
                }}
                title="Chấm điểm kẹt xe, tai nạn, ngập nước hoặc cấm tải lên bản đồ"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  effectiveReportPickMode
                    ? 'border-orange-600 bg-orange-600 text-white shadow-2xs animate-pulse'
                    : 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100'
                }`}
              >
                <AlertOctagon className="size-3.5" />
                <span className="hidden sm:inline">
                  {effectiveReportPickMode ? 'Đang chọn điểm...' : 'Báo sự cố đường'}
                </span>
                {roadHazardsCtrl.hazards.length > 0 && (
                  <span
                    className={`rounded px-1.5 py-0.2 font-mono text-[10px] ${
                      effectiveReportPickMode ? 'bg-white/25 text-white' : 'bg-orange-600 text-white'
                    }`}
                  >
                    {roadHazardsCtrl.hazards.length}
                  </span>
                )}
              </button>
            ) : (
              roadHazardsCtrl.hazards.length > 0 && (
                <span
                  title="Số điểm sự cố giao thông đang được ghi nhận trên bản đồ"
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-700"
                >
                  <AlertOctagon className="size-3.5" />
                  <span>{roadHazardsCtrl.hazards.length} sự cố</span>
                </span>
              )
            )}

            <button
              type="button"
              onClick={() => {
                setFollowVehicle((f) => {
                  const next = !f;
                  if (next) stopReplay();
                  return next;
                });
              }}
              title="Bản đồ tự động bám theo tọa độ mới của xe khi đang chạy"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                followVehicle && !isReplaying
                  ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <LocateFixed className="size-3.5" />
              <span>Bám theo xe</span>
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
              onClick={isReplaying ? stopReplay : startReplay}
              disabled={trail.length < 2}
              title="Phát lại hành trình thực tế xe đã di chuyển từ A → B"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isReplaying
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isReplaying ? <Square className="size-3" /> : <Play className="size-3.5 text-emerald-600" />}
              <span>{isReplaying ? 'Dừng phát' : 'Phát lại'}</span>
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
              onClick={() => {
                setFollowVehicle(false);
                setFitTrigger((n) => n + 1);
              }}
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

        {/* Dải thống kê hành trình thực tế A → B + Bộ lọc khung giờ + Điều khiển Phát lại (Replay) */}
        <div className="px-4 sm:px-5 py-2 border-b border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-0.5">
              <Clock className="size-3.5" />
              Hành trình:
            </span>
            {TRAIL_WINDOWS.map((w) => (
              <button
                key={w.key}
                type="button"
                onClick={() => {
                  setTrailWindow(w.key);
                  setIsReplaying(false);
                  setReplayPaused(false);
                  setReplayIdx(0);
                }}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                  trailWindow === w.key
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {w.label}
              </button>
            ))}
            {trail.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  setFollowVehicle(false);
                  setShowTrail(true);
                  setFitTrailSeq((s) => s + 1);
                }}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
              >
                Trọn tuyến
              </button>
            )}
            {trail.length > 0 && (
              <button
                type="button"
                onClick={handleExportTrailCsv}
                title="Xuất dữ liệu hành trình GPS ra CSV (Excel)"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Download className="size-3" />
                <span>CSV</span>
              </button>
            )}
          </div>

          {isReplaying ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold text-emerald-700">
                Phát lại {replayIdx + 1}/{trail.length}
                {replayPoint ? ` · ${new Date(replayPoint.ts).toLocaleTimeString('vi-VN')} · ${replayPoint.speed.toFixed(1)} km/h` : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (replayPaused && replayIdx >= trail.length - 1) setReplayIdx(0);
                  setReplayPaused((p) => !p);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
              >
                {replayPaused ? <Play className="size-3" /> : <Pause className="size-3" />}
                <span>{replayPaused ? 'Tiếp tục' : 'Tạm dừng'}</span>
              </button>
              {[1, 3, 8].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setReplaySpeed(sp)}
                  className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${
                    replaySpeed === sp
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {sp}x
                </button>
              ))}
              <button
                type="button"
                onClick={stopReplay}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span>
                Quãng đường: <strong className="font-mono text-slate-900">{trailStats.totalKm} km</strong>
              </span>
              <span>
                TB / Max:{' '}
                <strong className="font-mono text-slate-900">
                  {trailStats.avgSpeedKmH} / {trailStats.maxSpeedKmH} km/h
                </strong>
              </span>
              <span>
                Thời gian: <strong className="font-mono text-slate-900">{trailStats.durationMin} phút</strong>
              </span>
            </div>
          )}
        </div>

        <div
          className={
            isFullscreen
              ? 'relative flex-1 w-full bg-slate-100'
              : 'relative w-full h-[calc(100vh-11rem)] min-h-[560px] bg-slate-100'
          }
        >
          {/* Nhắc thao tác khi đang bật chế độ chấm báo sự cố */}
          {effectiveReportPickMode && (
            <div className="pointer-events-auto absolute top-3.5 left-1/2 -translate-x-1/2 z-[1050] flex items-center gap-2 rounded-full border border-orange-300 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-orange-800 shadow-lg backdrop-blur-md">
              <AlertOctagon className="size-3.5 text-orange-600 shrink-0" />
              <span>Chạm vào vị trí sự cố trên bản đồ</span>
              <button
                type="button"
                onClick={() => setReportPickMode(false)}
                className="rounded-full bg-orange-100 hover:bg-orange-200 px-2 py-0.5 text-[10px] font-bold text-orange-800 cursor-pointer"
              >
                Hủy
              </button>
            </div>
          )}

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
              followActive={followVehicle && !isReplaying && !planner.isOpen && !planner.pickMode && !effectiveReportPickMode}
              onUserDrag={() => setFollowVehicle(false)}
              trailPositions={trailPositions}
              fitTrailSeq={fitTrailSeq}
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

            {/* Lớp sự cố giao thông trực tuyến (Mức 2) & chọn tọa độ báo kẹt xe / tai nạn */}
            <RoadHazardsLayer
              hazards={roadHazardsCtrl.hazards}
              reportPickMode={effectiveReportPickMode}
              onPickLocation={(lat, lng) => {
                setReportPickMode(false);
                setPendingReportCoord({ lat, lng });
              }}
              canResolveHazard={roadHazardsCtrl.canResolveHazard}
              onResolveHazard={roadHazardsCtrl.resolveHazard}
            />

            {/* Vệt lộ trình lịch sử thực tế của xe */}
            {showTrail && trailPositions.length > 1 && (
              <>
                <Polyline
                  positions={trailPositions}
                  pathOptions={{ color: '#3b82f6', weight: 9, opacity: 0.16, lineCap: 'round', lineJoin: 'round' }}
                />
                <Polyline
                  positions={trailPositions}
                  pathOptions={{ color: '#2563eb', weight: 3.5, opacity: 0.9, dashArray: '6 4', lineCap: 'round' }}
                />
              </>
            )}

            {/* Ghim Điểm xuất phát (A) của vệt hành trình thực tế */}
            {showTrail && trail.length >= 2 && (
              <Marker position={[trail[0].lat, trail[0].lng]} icon={routeOriginIcon}>
                <Popup className="premium-popup">
                  <div className="text-xs font-sans min-w-[180px]">
                    <div className="font-bold text-emerald-700">Điểm xuất phát thực tế (A)</div>
                    <div className="text-slate-600 mt-0.5">
                      Lúc {new Date(trail[0].ts).toLocaleTimeString('vi-VN')}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 mt-1">
                      {trail[0].lat.toFixed(5)}, {trail[0].lng.toFixed(5)}
                    </div>
                  </div>
                </Popup>
              </Marker>
            )}

            {/* Lớp Phát lại hành trình (Replay) */}
            {isReplaying && replayPositions.length > 1 && (
              <Polyline
                positions={replayPositions}
                pathOptions={{ color: '#10b981', weight: 4.5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }}
              />
            )}
            {replayPoint && (
              <Marker position={[replayPoint.lat, replayPoint.lng]} icon={userLocationIcon}>
                <Popup className="premium-popup">
                  <div className="text-xs font-sans">
                    <div className="font-bold text-blue-600">Đang phát lại hành trình</div>
                    <div className="font-mono text-[11px] text-slate-700 mt-0.5">
                      {new Date(replayPoint.ts).toLocaleTimeString('vi-VN')} · {replayPoint.speed.toFixed(1)} km/h
                    </div>
                  </div>
                </Popup>
              </Marker>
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
                      if (effectiveReportPickMode) {
                        L.DomEvent.stopPropagation(e);
                        setReportPickMode(false);
                        setPendingReportCoord({ lat: d.latitude, lng: d.longitude });
                        return;
                      }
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

      <ReportHazardModal
        coord={pendingReportCoord}
        onClose={() => setPendingReportCoord(null)}
        onSubmit={roadHazardsCtrl.createHazard}
      />
    </section>
  );
};

export default GPSTrackingPage;
