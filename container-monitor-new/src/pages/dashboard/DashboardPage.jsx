// src/pages/dashboard/DashboardPage.jsx
// Trung tâm điều hành tổng quan — Bản đồ toàn khung hình + Bảng chẩn đoán ngang + 8 thẻ đo lường
import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { useNavigate } from '@tanstack/react-router';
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
import api from '../../services/api';
import toast from 'react-hot-toast';
import { useThresholds, worse, fromDeviceAlert, getVehicleAlertInfo } from '../../lib/thresholds';
import CommandCenter from './components/CommandCenter';
import VehicleStrip from './components/VehicleStrip';
import { SensorCard } from './components/SensorWidgets';

const DashboardMap = lazy(() => import('./components/DashboardMap'));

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

function KpiCard({ icon: Icon, tone = 'blue', label, value, unit, subtitle, onClick }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600 dark:text-blue-400 border-blue-200',
    emerald: 'bg-emerald-50 text-emerald-600 dark:text-emerald-400 border-emerald-200',
    amber: 'bg-amber-50 text-amber-600 dark:text-amber-400 border-amber-200',
    rose: 'bg-rose-50 text-rose-600 dark:text-rose-400 border-rose-200',
    indigo: 'bg-indigo-50 text-indigo-600 dark:text-indigo-400 border-indigo-200',
  };
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group w-full text-left rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-all duration-150 ${
        onClick ? 'hover:border-slate-300 hover:shadow-sm cursor-pointer' : ''
      }`}
    >
      <div className="flex items-center gap-3.5">
        <div className={`grid size-11 shrink-0 place-items-center rounded-xl border ${tones[tone] || tones.blue}`}>
          {Icon ? <Icon className="size-5" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 truncate">{label}</span>
            {onClick && (
              <ArrowUpRight className="size-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600" />
            )}
          </div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</span>
            {unit && <span className="text-xs font-semibold text-slate-400">{unit}</span>}
          </div>
          {subtitle && <div className="mt-0.5 truncate text-[11px] font-medium text-slate-500">{subtitle}</div>}
        </div>
      </div>
    </Wrapper>
  );
}

const DashboardPage = () => {
  const { isAdmin, isGuest } = useAuth();
  const { socket, connected } = useSocket();
  const { values: thresholdValues, statusOf, hint } = useThresholds();
  const navigate = useNavigate();

  const [containers, setContainers] = useState([]);
  const [selectedContainer, setSelectedContainer] = useState(null);
  const [data, setData] = useState(null);
  const [allDevicesData, setAllDevicesData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [flyTo, setFlyTo] = useState(null);
  const [routeCoords, setRouteCoords] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [activeTrips, setActiveTrips] = useState([]);

  const selectedContainerRef = useRef(null);
  const allDevicesRef = useRef([]);
  const adminOnly = isAdmin();
  const canViewFleet = adminOnly || isGuest();

  useEffect(() => {
    selectedContainerRef.current = selectedContainer;
  }, [selectedContainer]);

  useEffect(() => {
    allDevicesRef.current = allDevicesData;
  }, [allDevicesData]);

  const handleSelectContainer = useCallback((c) => {
    if (!c) return;
    setSelectedContainer(c);
    selectedContainerRef.current = c;

    const cached = allDevicesRef.current.find((v) => v.container?._id === c._id)?.data;
    if (cached) {
      setData(cached);
      setLastUpdated(cached.timestamp ? formatTime(cached.timestamp) : null);
    } else {
      setData(null);
      setLastUpdated(null);
      if (c.deviceId) {
        api
          .get('/device-data/latest', { params: { deviceId: c.deviceId } })
          .then((res) => {
            if (selectedContainerRef.current?._id === c._id && res.data?.data) {
              setData(res.data.data);
              if (res.data.data.timestamp) setLastUpdated(formatTime(res.data.data.timestamp));
            }
          })
          .catch(() => {});
      }
    }
  }, []);

  // Load song song containers + telemetry mới nhất + lịch trình đang chạy
  useEffect(() => {
    let isMounted = true;
    const fleetAccess = isAdmin() || isGuest();

    const fetchInitialData = async () => {
      try {
        let list = [];
        let allData = [];

        if (fleetAccess) {
          const [containersRes, allDataRes, tripsRes] = await Promise.all([
            api.get('/containers'),
            api.get('/device-data/all').catch(() => ({ data: { data: [] } })),
            api.get('/schedules/active').catch(() => ({ data: { data: [] } })),
          ]);
          list = containersRes.data?.data || [];
          allData = allDataRes.data?.data || [];
          if (isMounted) setActiveTrips(tripsRes.data?.data || []);
        } else {
          const [myRes, tripsRes] = await Promise.all([
            api.get('/containers/my').catch(() => ({ data: { data: null } })),
            api.get('/schedules/active').catch(() => ({ data: { data: [] } })),
          ]);
          if (isMounted) setActiveTrips(tripsRes.data?.data || []);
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

        if (!isMounted) return;

        const results = list.map((c) => ({
          container: c,
          data: allData.find((d) => d.deviceId === c.deviceId) || null,
        }));

        setContainers(list);
        setAllDevicesData(results);
        allDevicesRef.current = results;

        if (list.length > 0) {
          const first = list[0];
          setSelectedContainer(first);
          selectedContainerRef.current = first;
          const firstData = allData.find((d) => d.deviceId === first.deviceId) || null;
          if (firstData) {
            setData(firstData);
            if (firstData.timestamp) setLastUpdated(formatTime(firstData.timestamp));
          }
        }
      } catch (err) {
        console.error('[Dashboard fetchInitialData]', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchInitialData();
    return () => {
      isMounted = false;
    };
  }, [isAdmin, isGuest]);

  // Real-time Socket.IO
  useEffect(() => {
    if (!socket) return;
    const handleNewData = (newRecord) => {
      const current = selectedContainerRef.current;
      if (current && newRecord.deviceId === current.deviceId) {
        setData(newRecord);
        setLastUpdated(formatTime(newRecord.timestamp));
      }
      setAllDevicesData((prev) => {
        const idx = prev.findIndex((item) => item.container?.deviceId === newRecord.deviceId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], data: newRecord };
          return updated;
        }
        const matchedContainer = containers.find((c) => c.deviceId === newRecord.deviceId);
        if (matchedContainer) {
          return [...prev, { container: matchedContainer, data: newRecord }];
        }
        return prev;
      });
    };
    const handleTripUpdate = () => {
      api
        .get('/schedules/active')
        .then((res) => setActiveTrips(res.data?.data || []))
        .catch(() => {});
    };
    socket.on('newDeviceData', handleNewData);
    socket.on('schedule:updated', handleTripUpdate);
    return () => {
      socket.off('newDeviceData', handleNewData);
      socket.off('schedule:updated', handleTripUpdate);
    };
  }, [socket, containers]);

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
      setSelectedContainer(container);
      selectedContainerRef.current = container;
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
        setSelectedContainer(container);
        selectedContainerRef.current = container;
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
