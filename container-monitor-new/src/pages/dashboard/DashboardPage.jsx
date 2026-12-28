// src/pages/dashboard/DashboardPage.jsx
// Trung tâm điều hành tổng quan — Bản đồ toàn khung hình + Bảng chẩn đoán ngang + 8 thẻ đo lường
import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Truck,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  Activity,
  Thermometer,
  Droplets,
  CloudRain,
  Gauge,
  Flame,
  Wind,
  Sun,
  Compass,
  SlidersHorizontal,
  ArrowUpRight,
  LoaderCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import toast from 'react-hot-toast';
import { useThresholds, worse, fromDeviceAlert, getVehicleAlertInfo } from '../../lib/thresholds';
import {
  queryKeys,
  fetchContainers,
  fetchAllDevicesLatest,
  fetchDeviceLatest,
  fetchActiveTrips,
} from '../../lib/queryClient';
import { useTelemetryStore } from '../../stores/telemetryStore';
import CommandCenter from './components/CommandCenter';
import VehicleStrip from './components/VehicleStrip';
import { SensorCard } from './components/SensorWidgets';

const loadDashboardMap = () => import('./components/DashboardMap');
const DashboardMap = lazy(loadDashboardMap);

function formatTime(date) {
  return new Date(date || Date.now()).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function pctOf(val, max) {
  if (typeof val !== 'number' || !Number.isFinite(val) || max <= 0) return null;
  return Math.min(100, Math.max(0, (Math.abs(val) / max) * 100));
}

function KpiCard({ icon: Icon, tone = 'blue', label, value, unit, subtitle, footer, onClick }) {
  const tones = {
    blue: {
      icon: 'bg-blue-50 text-blue-600 dark:text-blue-400 border-blue-200/80',
      accent: 'bg-blue-500',
    },
    emerald: {
      icon: 'bg-emerald-50 text-emerald-600 dark:text-emerald-400 border-emerald-200/80',
      accent: 'bg-emerald-500',
    },
    amber: {
      icon: 'bg-amber-50 text-amber-600 dark:text-amber-400 border-amber-200/80',
      accent: 'bg-amber-500',
    },
    rose: {
      icon: 'bg-rose-50 text-rose-600 dark:text-rose-400 border-rose-200/80',
      accent: 'bg-rose-500',
    },
    indigo: {
      icon: 'bg-indigo-50 text-indigo-600 dark:text-indigo-400 border-indigo-200/80',
      accent: 'bg-indigo-500',
    },
  };
  const t = tones[tone] || tones.blue;
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden w-full text-left rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs transition-all duration-150 ${
        onClick ? 'hover:-translate-y-[1px] hover:border-slate-300 hover:shadow-sm cursor-pointer' : ''
      }`}
    >
      <div className={`absolute inset-y-3 left-0 w-[3px] rounded-r-full ${t.accent} opacity-75`} />
      <div className="pl-1.5 flex items-start gap-3.5">
        <div className={`grid size-10 shrink-0 place-items-center rounded-xl border ${t.icon}`}>
          {Icon ? <Icon className="size-4.5" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold text-slate-500 truncate">{label}</span>
            {onClick && (
              <ArrowUpRight className="size-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600" />
            )}
          </div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</span>
            {unit && <span className="text-xs font-semibold text-slate-400">{unit}</span>}
          </div>
          {subtitle && <div className="mt-1 truncate text-[11px] font-medium text-slate-500">{subtitle}</div>}
          {footer && <div className="mt-2.5">{footer}</div>}
        </div>
      </div>
    </Wrapper>
  );
}

const DashboardPage = () => {
  const { user, isAdmin, isGuest } = useAuth();
  const { connected } = useSocket();
  const { values: thresholdValues, statusOf, hint } = useThresholds();
  const navigate = useNavigate();

  const [selectedContainerId, setSelectedContainerId] = useState(null);
  const [flyTo, setFlyTo] = useState(null);
  const [routeCoords, setRouteCoords] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [userLocation, setUserLocation] = useState(null);

  const allDevicesRef = useRef([]);
  const adminOnly = isAdmin();
  const canViewFleet = adminOnly || isGuest();
  const scope = canViewFleet ? 'fleet' : 'my';
  const hasUser = Boolean(user?.role);

  // Tải trước chunk bản đồ ngay khi vào Dashboard để mở bản đồ nhanh hơn
  useEffect(() => {
    void loadDashboardMap();
  }, []);

  // TanStack Query: danh sách xe + trạng thái mới nhất + chuyến hàng đang chạy (chuyển trang 0ms)
  const containersQuery = useQuery({
    queryKey: queryKeys.containers(scope),
    queryFn: () => fetchContainers(canViewFleet),
    enabled: hasUser,
    staleTime: 30_000,
  });

  const containers = useMemo(() => containersQuery.data || [], [containersQuery.data]);

  const allLatestQuery = useQuery({
    queryKey: queryKeys.allDevicesLatest(),
    queryFn: fetchAllDevicesLatest,
    enabled: hasUser && canViewFleet,
    staleTime: 15_000,
  });

  const driverDeviceId = !canViewFleet ? containers[0]?.deviceId || '' : '';
  const driverLatestQuery = useQuery({
    queryKey: queryKeys.deviceLatest(driverDeviceId),
    queryFn: () => fetchDeviceLatest(driverDeviceId),
    enabled: hasUser && !canViewFleet && Boolean(driverDeviceId),
    staleTime: 15_000,
  });

  const tripsQuery = useQuery({
    queryKey: queryKeys.activeTrips(),
    queryFn: fetchActiveTrips,
    enabled: hasUser,
    staleTime: 20_000,
  });

  const activeTrips = useMemo(() => tripsQuery.data || [], [tripsQuery.data]);

  // Nạp dữ liệu REST vào Zustand telemetryStore mà không ghi đè gói Socket.IO mới hơn
  useEffect(() => {
    if (Array.isArray(allLatestQuery.data) && allLatestQuery.data.length > 0) {
      useTelemetryStore.getState().hydrateMany(allLatestQuery.data);
    }
  }, [allLatestQuery.data]);

  useEffect(() => {
    if (driverLatestQuery.data?.deviceId) {
      useTelemetryStore.getState().hydrateMany([driverLatestQuery.data]);
    }
  }, [driverLatestQuery.data]);

  // Luồng cảm biến thời gian thực toàn đội xe từ Zustand (1 listener duy nhất ở SocketContext)
  const latestByDevice = useTelemetryStore((state) => state.latestByDevice);

  const allDevicesData = useMemo(() => {
    const restFallback = new Map();
    if (Array.isArray(allLatestQuery.data)) {
      for (const d of allLatestQuery.data) {
        if (d?.deviceId) restFallback.set(d.deviceId, d);
      }
    } else if (driverLatestQuery.data?.deviceId) {
      restFallback.set(driverLatestQuery.data.deviceId, driverLatestQuery.data);
    }

    return containers.map((c) => ({
      container: c,
      data: latestByDevice[c.deviceId] || restFallback.get(c.deviceId) || null,
    }));
  }, [containers, latestByDevice, allLatestQuery.data, driverLatestQuery.data]);

  useEffect(() => {
    allDevicesRef.current = allDevicesData;
  }, [allDevicesData]);

  const selectedContainer = useMemo(() => {
    if (!containers.length) return null;
    if (selectedContainerId) {
      const matched = containers.find((c) => c._id === selectedContainerId);
      if (matched) return matched;
    }
    return containers[0];
  }, [containers, selectedContainerId]);

  const selectedDeviceForLatest = selectedContainer?.deviceId || '';
  const data = useMemo(() => {
    if (!selectedDeviceForLatest) return null;
    return allDevicesData.find((item) => item.container?.deviceId === selectedDeviceForLatest)?.data || null;
  }, [allDevicesData, selectedDeviceForLatest]);

  const lastUpdated = data?.timestamp ? formatTime(data.timestamp) : null;
  const loading = containersQuery.isLoading && containers.length === 0;

  const handleSelectContainer = useCallback((c) => {
    if (!c) return;
    setSelectedContainerId(c._id);
  }, []);

  const getUserLocation = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('GPS không hỗ trợ'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = [pos.coords.latitude, pos.coords.longitude];
          setUserLocation(loc);
          resolve(loc);
        },
        (err) => reject(err),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });

  const handleLocate = useCallback((container) => {
    if (!container) return;
    const d = allDevicesRef.current.find((v) => v.container?._id === container._id)?.data;
    if (d?.latitude && d?.longitude) {
      setSelectedContainerId(container._id);
      setFlyTo([d.latitude, d.longitude]);
      setRouteCoords(null);
      setRouteInfo(null);
    }
  }, []);

  const handleRoute = useCallback(
    async (container) => {
      if (!container) return;
      const d = allDevicesRef.current.find((v) => v.container?._id === container._id)?.data;
      if (!d?.latitude || !d?.longitude) return;
      try {
        let origin = userLocation;
        if (!origin) {
          try {
            origin = await getUserLocation();
          } catch {
            const firstGps = allDevicesRef.current.find(
              (item) => item.container?._id !== container._id && item.data?.latitude && item.data?.longitude
            )?.data;
            origin = firstGps ? [firstGps.latitude, firstGps.longitude] : [10.7769, 106.7009];
            toast('Chưa có GPS trình duyệt — đang định tuyến từ điểm tham chiếu', { icon: 'ℹ️' });
          }
        }
        setSelectedContainerId(container._id);
        const url = `https://router.project-osrm.org/route/v1/driving/${origin[1]},${origin[0]};${d.longitude},${d.latitude}?overview=full&geometries=geojson&steps=true`;
        const response = await fetch(url);
        const result = await response.json();
        if (result.routes && result.routes.length > 0) {
          const route = result.routes[0];
          const coords = route.geometry.coordinates.map((c) => [c[1], c[0]]);
          setRouteCoords(coords);
          setRouteInfo({
            distance: (route.distance / 1000).toFixed(1),
            duration: Math.ceil(route.duration / 60),
            container: container.code,
          });
          setFlyTo(null);
        } else {
          setRouteCoords([origin, [d.latitude, d.longitude]]);
          setRouteInfo({ distance: '—', duration: '—', container: container.code, fallback: true });
        }
      } catch {
        toast.error('Không tính được tuyến đường tới xe lúc này');
      }
    },
    [userLocation]
  );

  const handleChat = useCallback(
    (container) => {
      const driverId = container?.assignedDriver?._id || container?.assignedDriver;
      if (driverId) {
        navigate({ to: '/messages', search: { targetUserId: String(driverId) } });
        return;
      }
      navigate({ to: '/messages' });
    },
    [navigate]
  );

  const clearRoute = useCallback(() => {
    setRouteCoords(null);
    setRouteInfo(null);
  }, []);

  // Tổng hợp KPI đội xe
  const fleetStats = useMemo(() => {
    let activeCount = 0;
    let maintenanceCount = 0;
    for (const c of containers) {
      if (c.status === 'maintenance') maintenanceCount += 1;
      else if (c.status === 'active') activeCount += 1;
    }

    let reportingCount = 0;
    let dangerCount = 0;
    let warningCount = 0;
    let okCount = 0;

    for (const item of allDevicesData) {
      if (item.data) reportingCount += 1;
      const { level } = getVehicleAlertInfo(item.data, thresholdValues);
      if (level === 'danger') dangerCount += 1;
      else if (level === 'warning') warningCount += 1;
      else if (level === 'ok') okCount += 1;
    }

    return {
      activeCount,
      maintenanceCount,
      reportingCount,
      dangerCount,
      warningCount,
      okCount,
      alertVehicles: dangerCount + warningCount,
    };
  }, [containers, allDevicesData, thresholdValues]);

  // Trạng thái tổng thể của xe đang chọn
  const overall = useMemo(() => {
    const info = getVehicleAlertInfo(data);
    if (info.level === 'unknown') {
      return { level: 'unknown', status: 'Chờ dữ liệu', warnings: '' };
    }
    if (info.level === 'danger') {
      return { level: 'danger', status: 'Nguy hiểm', warnings: info.warnings.join(' · ') };
    }
    if (info.level === 'warning') {
      return { level: 'warning', status: 'Cảnh báo', warnings: info.warnings.join(' · ') };
    }
    return { level: 'ok', status: 'An toàn', warnings: '' };
  }, [data]);

  const lat = data?.latitude;
  const lng = data?.longitude;
  const mapCenter = useMemo(() => (lat && lng ? [lat, lng] : [10.7769, 106.7009]), [lat, lng]);

  const selectedDeviceId = selectedContainer?.deviceId;
  const activeSelectedTrip = useMemo(
    () => activeTrips.find((t) => t.deviceId === selectedDeviceId) || null,
    [activeTrips, selectedDeviceId]
  );

  return (
    <div className="space-y-5">
      {/* Thanh trạng thái nhẹ khi đang đồng bộ hoặc chưa gán xe — không che giao diện */}
      {loading ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-700 dark:text-blue-300">
          <LoaderCircle className="size-4 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
          <span>Đang đồng bộ danh sách phương tiện và dữ liệu cảm biến trực tuyến...</span>
        </div>
      ) : containers.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
          <Truck className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            {adminOnly
              ? 'Hệ thống chưa có container nào — bạn có thể tạo mới tại mục Container; toàn bộ giao diện giám sát vẫn hiển thị ở chế độ chờ.'
              : canViewFleet
              ? 'Hệ thống hiện chưa có phương tiện nào trên đội xe — giao diện giám sát trực tuyến đang ở chế độ chờ.'
              : 'Bạn chưa được phân công phương tiện — giao diện trung tâm điều hành đang hiển thị ở chế độ chờ.'}
          </span>
        </div>
      ) : null}

      {/* ── TẦNG 1: THANH KPI TỔNG QUAN GỌN (4 THẺ NGANG) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          icon={Truck}
          tone="blue"
          label={canViewFleet ? 'Tổng phương tiện giám sát' : 'Phương tiện phụ trách'}
          value={containers.length}
          unit="xe"
          subtitle={`${fleetStats.activeCount} hoạt động · ${fleetStats.maintenanceCount} bảo trì`}
          footer={
            containers.length > 0 && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all duration-500"
                  style={{ width: `${Math.round((fleetStats.activeCount / containers.length) * 100)}%` }}
                />
              </div>
            )
          }
          onClick={adminOnly ? () => navigate({ to: '/containers' }) : undefined}
        />

        <KpiCard
          icon={fleetStats.alertVehicles > 0 ? ShieldAlert : ShieldCheck}
          tone={fleetStats.dangerCount > 0 ? 'rose' : fleetStats.warningCount > 0 ? 'amber' : 'emerald'}
          label="Cảnh báo an toàn trực tiếp"
          value={fleetStats.alertVehicles}
          unit="xe chú ý"
          subtitle={
            fleetStats.alertVehicles > 0
              ? `${fleetStats.dangerCount} nguy hiểm · ${fleetStats.warningCount} cảnh báo`
              : `${fleetStats.okCount} xe trong ngưỡng an toàn`
          }
          footer={
            containers.length > 0 && (
              <div className="flex h-1 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100">
                {fleetStats.okCount > 0 && (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${(fleetStats.okCount / containers.length) * 100}%` }}
                  />
                )}
                {fleetStats.warningCount > 0 && (
                  <div
                    className="h-full bg-amber-500 transition-all duration-500"
                    style={{ width: `${(fleetStats.warningCount / containers.length) * 100}%` }}
                  />
                )}
                {fleetStats.dangerCount > 0 && (
                  <div
                    className="h-full bg-rose-500 transition-all duration-500"
                    style={{ width: `${(fleetStats.dangerCount / containers.length) * 100}%` }}
                  />
                )}
              </div>
            )
          }
          onClick={adminOnly ? () => navigate({ to: '/alerts' }) : undefined}
        />

        <KpiCard
          icon={Calendar}
          tone="indigo"
          label="Chuyến hàng đang vận hành"
          value={activeTrips.length}
          unit="chuyến"
          subtitle={
            activeSelectedTrip
              ? `Xe chọn: ${activeSelectedTrip.cargoName} (${activeSelectedTrip.tripCode})`
              : activeTrips.length > 0
              ? 'Đang vận chuyển hàng nguy hiểm trên tuyến'
              : 'Chưa có chuyến hàng nào đang xuất bến'
          }
          onClick={adminOnly ? () => navigate({ to: '/schedule' }) : undefined}
        />

        <KpiCard
          icon={Activity}
          tone={connected ? 'emerald' : 'amber'}
          label="Trạm thu thập Telemetry IoT"
          value={`${fleetStats.reportingCount}/${containers.length}`}
          unit="thiết bị"
          subtitle={
            lastUpdated
              ? `Gói tin gần nhất lúc ${lastUpdated}`
              : connected
              ? 'WebSocket trực tuyến · chờ gói tin mới'
              : 'Đang thử kết nối lại máy chủ...'
          }
          footer={
            containers.length > 0 && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  style={{ width: `${Math.round((fleetStats.reportingCount / containers.length) * 100)}%` }}
                />
              </div>
            )
          }
          onClick={() => navigate({ to: '/settings' })}
        />
      </div>

      {/* ── TẦNG 2: THANH LỌC & CHUYỂN NHANH ĐỘI XE (Admin & Khách xem trực tuyến) ── */}
      {canViewFleet && containers.length > 1 && (
        <VehicleStrip
          containers={containers}
          allDevicesData={allDevicesData}
          selectedContainer={selectedContainer}
          onSelect={handleSelectContainer}
          onLocate={handleLocate}
          onRoute={handleRoute}
        />
      )}

      {/* ── TẦNG 3: BẢN ĐỒ GIÁM SÁT TOÀN KHUNG HÌNH (100% CHIỀU NGANG + CHIỀU CAO MÀN HÌNH) ── */}
      <Suspense
        fallback={
          <div className="w-full h-[calc(100vh-10rem)] min-h-[580px] rounded-2xl border border-slate-200 bg-white flex items-center justify-center text-sm text-slate-400 animate-pulse shadow-2xs">
            Đang khởi tạo bản đồ điều hành toàn màn hình...
          </div>
        }
      >
        <DashboardMap
          containers={containers}
          mapCenter={mapCenter}
          flyTo={flyTo}
          routeCoords={routeCoords}
          routeInfo={routeInfo}
          clearRoute={clearRoute}
          userLocation={userLocation}
          allDevicesData={allDevicesData}
          selectedContainer={selectedContainer}
          setSelectedContainer={handleSelectContainer}
          handleLocate={handleLocate}
          handleRoute={handleRoute}
          handleChat={handleChat}
        />
      </Suspense>

      {/* ── TẦNG 4: BẢNG ĐIỀU HÀNH & CHẨN ĐOÁN AN TOÀN PHƯƠNG TIỆN (NGANG TOÀN CHIỀU RỘNG) ── */}
      <CommandCenter
        overall={overall}
        containers={containers}
        selectedContainer={selectedContainer}
        setSelectedContainer={handleSelectContainer}
        handleLocate={handleLocate}
        handleRoute={handleRoute}
        handleChat={handleChat}
        routeInfo={routeInfo}
        clearRoute={clearRoute}
        data={data}
        connected={connected}
        lastUpdated={lastUpdated}
        activeTrip={activeSelectedTrip}
        isStaff={adminOnly}
        onNavigate={(to) => navigate({ to })}
      />

      {/* ── TẦNG 5: BỘ 8 THẺ CHỈ SỐ ĐO LƯỜNG CHI TIẾT ── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Thông số đo lường chuyên sâu
            </h2>
            {selectedContainer?.code && (
              <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                {selectedContainer.code}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate({ to: '/settings' })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            <SlidersHorizontal className="size-3.5" />
            Tùy chỉnh ngưỡng cảnh báo
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SensorCard
            icon={Thermometer}
            label="Nhiệt độ trong thùng"
            value={typeof data?.temperatureIndoor === 'number' ? data.temperatureIndoor.toFixed(1) : null}
            unit="°C"
            status={statusOf('temperatureIndoor', data?.temperatureIndoor)}
            progress={pctOf(data?.temperatureIndoor, 60)}
            warnAt={pctOf(thresholdValues.temperatureIndoor?.warning, 60)}
            dangerAt={pctOf(thresholdValues.temperatureIndoor?.danger, 60)}
            subtitle={hint('temperatureIndoor')}
            onClick={() => navigate({ to: '/environment' })}
          />

          <SensorCard
            icon={Droplets}
            label="Độ ẩm không khí"
            value={typeof data?.humidity === 'number' ? data.humidity.toFixed(1) : null}
            unit="%"
            status={statusOf('humidity', data?.humidity)}
            progress={pctOf(data?.humidity, 100)}
            warnAt={pctOf(thresholdValues.humidity?.warning, 100)}
            dangerAt={pctOf(thresholdValues.humidity?.danger, 100)}
            subtitle={hint('humidity')}
            onClick={() => navigate({ to: '/environment' })}
          />

          <SensorCard
            icon={CloudRain}
            label="Điểm sương ngưng tụ"
            value={typeof data?.dewPoint === 'number' ? data.dewPoint.toFixed(1) : null}
            unit="°C"
            status={statusOf('dewPoint', data?.dewPoint)}
            progress={pctOf(data?.dewPoint, 45)}
            warnAt={pctOf(thresholdValues.dewPoint?.warning, 45)}
            dangerAt={pctOf(thresholdValues.dewPoint?.danger, 45)}
            subtitle={hint('dewPoint')}
            onClick={() => navigate({ to: '/environment' })}
          />

          <SensorCard
            icon={Gauge}
            label="Tốc độ hành trình"
            value={typeof data?.speed === 'number' ? data.speed.toFixed(1) : null}
            unit="km/h"
            status={statusOf('speed', data?.speed)}
            progress={pctOf(data?.speed, 120)}
            warnAt={pctOf(thresholdValues.speed?.warning, 120)}
            dangerAt={pctOf(thresholdValues.speed?.danger, 120)}
            subtitle={hint('speed')}
            onClick={() => navigate({ to: '/gps-tracking' })}
          />

          <SensorCard
            icon={Flame}
            label="Khí cháy LPG (MQ-2)"
            value={typeof data?.lpgGas === 'number' ? data.lpgGas.toFixed(0) : null}
            unit="ppm"
            status={
              data
                ? worse(fromDeviceAlert(data.mq2_alert), statusOf('lpgGas', data.lpgGas))
                : 'neutral'
            }
            progress={pctOf(data?.lpgGas, 1200)}
            warnAt={pctOf(thresholdValues.lpgGas?.warning, 1200)}
            dangerAt={pctOf(thresholdValues.lpgGas?.danger, 1200)}
            subtitle={hint('lpgGas')}
            onClick={() => navigate({ to: '/gas-monitor' })}
          />

          <SensorCard
            icon={Wind}
            label="Khí độc CO (MQ-7)"
            value={typeof data?.coGas === 'number' ? data.coGas.toFixed(0) : null}
            unit="ppm"
            status={
              data
                ? worse(fromDeviceAlert(data.mq7_danger), statusOf('coGas', data.coGas))
                : 'neutral'
            }
            progress={pctOf(data?.coGas, 150)}
            warnAt={pctOf(thresholdValues.coGas?.warning, 150)}
            dangerAt={pctOf(thresholdValues.coGas?.danger, 150)}
            subtitle={hint('coGas')}
            onClick={() => navigate({ to: '/gas-monitor' })}
          />

          <SensorCard
            icon={Sun}
            label="Ánh sáng & Báo cháy"
            value={
              !data
                ? null
                : data.flameDetected
                ? 'CÓ LỬA'
                : typeof data.lightIntensity === 'number'
                ? data.lightIntensity.toFixed(0)
                : '0'
            }
            unit={!data || data.flameDetected ? '' : 'lux'}
            status={
              !data
                ? 'neutral'
                : data.flameDetected
                ? 'danger'
                : data.lightLeakDetected
                ? 'warning'
                : statusOf('lightIntensity', data.lightIntensity)
            }
            progress={!data ? null : data.flameDetected ? 100 : pctOf(data.lightIntensity, 250)}
            warnAt={pctOf(thresholdValues.lightIntensity?.warning, 250)}
            dangerAt={pctOf(thresholdValues.lightIntensity?.danger, 250)}
            subtitle={
              data?.flameDetected
                ? 'Cảnh báo khẩn: phát hiện tia lửa!'
                : data?.lightLeakDetected
                ? 'Phát hiện ánh sáng lọt vào thùng!'
                : hint('lightIntensity')
            }
            onClick={() => navigate({ to: '/security' })}
          />

          <SensorCard
            icon={Compass}
            label="Độ nghiêng & Chấn động"
            value={
              !data
                ? null
                : data.shockDetected
                ? 'VA ĐẬP'
                : typeof data.tiltAngle === 'number'
                ? data.tiltAngle.toFixed(1)
                : '0.0'
            }
            unit={!data || data.shockDetected ? '' : '°'}
            status={
              !data
                ? 'neutral'
                : data.shockDetected
                ? 'danger'
                : statusOf('tiltAngle', data.tiltAngle)
            }
            progress={!data ? null : data.shockDetected ? 100 : pctOf(data.tiltAngle, 45)}
            warnAt={pctOf(thresholdValues.tiltAngle?.warning, 45)}
            dangerAt={pctOf(thresholdValues.tiltAngle?.danger, 45)}
            subtitle={
              data?.shockDetected
                ? 'Ghi nhận xung chấn động mạnh!'
                : data?.vibration
                ? 'Đang có rung lắc nhẹ trên đường'
                : hint('tiltAngle')
            }
            onClick={() => navigate({ to: '/motion' })}
          />
        </div>
      </section>
    </div>
  );
};

export default DashboardPage;
