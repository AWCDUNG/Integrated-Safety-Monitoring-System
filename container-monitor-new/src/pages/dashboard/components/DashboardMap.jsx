// src/pages/dashboard/components/DashboardMap.jsx
// Bản đồ điều hành toàn khung hình — tích hợp Định tuyến lộ trình an toàn (A → B) chấm điểm rủi ro hàng nguy hiểm
import React, { useState, useCallback, useEffect, useMemo, memo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  X,
  Maximize2,
  Minimize2,
  Crosshair,
  Map as MapIcon,
  Layers,
  Navigation,
  Check,
  AlertTriangle,
  AlertOctagon,
  Locate,
  Route,
  ShieldCheck,
} from 'lucide-react';
import { MapController, FitAllMarkers, EnhancedPopup } from './MapComponents';
import { createTruckIcon, userLocationIcon } from './mapIcons';
import { getVehicleAlertInfo, useThresholds } from '../../../lib/thresholds';
import { buildRouteHazardPoints } from '../../../lib/roadHazardMeta';
import useSafeRoutePlanner from '../../../hooks/useSafeRoutePlanner';
import useRoadHazards from '../../../hooks/useRoadHazards';
import RoutePlannerPanel from '../../../components/map/RoutePlannerPanel';
import RoutePlannerMapLayer from '../../../components/map/RoutePlannerMapLayer';
import RoadHazardsLayer from '../../../components/map/RoadHazardsLayer';
import ReportHazardModal from '../../../components/map/ReportHazardModal';

const TILES = {
  google: {
    id: 'google',
    name: 'Bản đồ đường phố',
    description: 'Chi tiết giao thông, tiếng Việt',
    url: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    subdomains: '0123',
    maxZoom: 20,
    attribution: '&copy; Google Maps',
  },
  satellite: {
    id: 'satellite',
    name: 'Ảnh vệ tinh (Esri)',
    description: 'Ảnh chụp địa hình độ phân giải cao',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution: '&copy; Esri, Maxar, Earthstar Geographics',
  },
};

const MapLegend = memo(({ hasPlannedRoute, hasRoadHazards }) => (
  <div className="absolute bottom-4 left-4 z-[1000] rounded-xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg px-3.5 py-2.5">
    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Chú giải bản đồ</div>
    <div className="space-y-1">
      <LegendItem color="#10b981" label="Xe an toàn / Tuyến khuyên chọn" />
      <LegendItem color="#f59e0b" label="Cảnh báo / Lưu ý cua gấp" />
      {hasRoadHazards && <LegendItem color="#ea580c" label="Sự cố đường bộ (Kẹt xe / Tai nạn)" />}
      <LegendItem color="#ef4444" label="Nguy hiểm" pulse />
      {hasPlannedRoute && <LegendItem color="#64748b" label="Tuyến phương án phụ" />}
      <LegendItem color="#3b82f6" label="Vị trí của bạn" isUser />
    </div>
  </div>
));
MapLegend.displayName = 'MapLegend';

function LegendItem({ color, label, pulse, isUser }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={pulse ? 'animate-pulse' : ''}
        style={{
          width: isUser ? 10 : 11,
          height: isUser ? 10 : 11,
          borderRadius: isUser ? '50%' : 3,
          background: color,
          border: isUser ? '2px solid white' : 'none',
          boxShadow: isUser ? `0 0 6px ${color}80` : `0 0 0 2px ${color}20`,
          display: 'inline-block',
          flexShrink: 0,
        }}
      />
      <span className="text-[11px] text-slate-600 font-medium">{label}</span>
    </div>
  );
}

function getVehicleStatus(d) {
  const { level } = getVehicleAlertInfo(d);
  return level === 'unknown' ? 'ok' : level;
}

// Cô lập re-render từng marker xe trên bản đồ Leaflet: chỉ xe có gói tin mới hoặc đổi trạng thái chọn mới cập nhật
const VehicleMarkerItem = memo(
  ({
    container: c,
    data: d,
    isSelected,
    effectiveReportPickMode,
    plannerPickMode,
    onPickReport,
    onMapPick,
    onSelectContainer,
    onRoute,
    onChat,
  }) => {
    const status = getVehicleStatus(d);
    const icon = createTruckIcon(status, isSelected);

    return (
      <>
        {status === 'danger' && (
          <Circle
            center={[d.latitude, d.longitude]}
            radius={200}
            pathOptions={{
              color: '#ef4444',
              fillColor: '#ef4444',
              fillOpacity: 0.12,
              weight: 1.5,
              dashArray: '4, 4',
            }}
          />
        )}

        <Marker
          position={[d.latitude, d.longitude]}
          icon={icon}
          eventHandlers={{
            click: (e) => {
              if (effectiveReportPickMode) {
                L.DomEvent.stopPropagation(e);
                onPickReport(d.latitude, d.longitude);
                return;
              }
              if (plannerPickMode) {
                L.DomEvent.stopPropagation(e);
                onMapPick(d.latitude, d.longitude);
                return;
              }
              onSelectContainer(c);
            },
          }}
        >
          <Popup className="premium-popup">
            <EnhancedPopup container={c} data={d} onRoute={onRoute} onChat={onChat} />
          </Popup>
        </Marker>
      </>
    );
  },
  (prev, next) =>
    prev.container?._id === next.container?._id &&
    prev.isSelected === next.isSelected &&
    prev.effectiveReportPickMode === next.effectiveReportPickMode &&
    prev.plannerPickMode === next.plannerPickMode &&
    prev.data === next.data
);
VehicleMarkerItem.displayName = 'VehicleMarkerItem';

const DashboardMap = memo(function DashboardMap({
  containers = [],
  mapCenter,
  flyTo,
  routeCoords,
  routeInfo,
  clearRoute,
  userLocation,
  allDevicesData,
  selectedContainer,
  setSelectedContainer,
  handleLocate,
  handleRoute,
  handleChat,
}) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showLegend, setShowLegend] = useState(true);
  const [fitAllTrigger, setFitAllTrigger] = useState(0);
  const [activeTile, setActiveTile] = useState('google');
  const [showTileMenu, setShowTileMenu] = useState(false);
  const [reportPickMode, setReportPickMode] = useState(false);
  const [pendingReportCoord, setPendingReportCoord] = useState(null);
  const { values: thresholdValues } = useThresholds();
  const roadHazardsCtrl = useRoadHazards();

  // Tọa độ xe đang chọn & danh sách điểm sự cố (xe cảnh báo + sự cố đường Mức 2) để chấm điểm lộ trình an toàn
  const selectedId = selectedContainer?._id;
  const selectedCode = selectedContainer?.code;

  const selectedVehicleCoord = useMemo(() => {
    const found = allDevicesData.find(
      ({ container: c }) => c && (c._id === selectedId || c.code === selectedCode)
    );
    if (found?.data?.latitude && found?.data?.longitude) {
      return {
        lat: found.data.latitude,
        lng: found.data.longitude,
        label: selectedCode || found.container?.code,
      };
    }
    return null;
  }, [allDevicesData, selectedId, selectedCode]);

  const hazardPoints = useMemo(
    () =>
      buildRouteHazardPoints({
        allDevicesData,
        excludeContainerId: selectedId,
        thresholdValues,
        roadHazards: roadHazardsCtrl.hazards,
      }),
    [allDevicesData, selectedId, thresholdValues, roadHazardsCtrl.hazards]
  );

  const planner = useSafeRoutePlanner({
    vehicleCoord: selectedVehicleCoord,
    hazardPoints,
  });

  const effectiveReportPickMode = reportPickMode && !planner.pickMode;

  useEffect(() => {
    if (!planner.pickMode) return;
    queueMicrotask(() => setReportPickMode(false));
  }, [planner.pickMode]);

  const handlePickMarkerReport = useCallback((lat, lng) => {
    setReportPickMode(false);
    setPendingReportCoord({ lat, lng });
  }, []);

  const toggleFullscreen = useCallback(() => setIsFullscreen((prev) => !prev), []);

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

  const currentTile = TILES[activeTile] || TILES.google;

  const statusCounts = useMemo(
    () =>
      allDevicesData.reduce(
        (acc, { data: d }) => {
          if (d?.latitude && d?.longitude) acc.gps += 1;
          const s = getVehicleStatus(d);
          acc[s] = (acc[s] || 0) + 1;
          return acc;
        },
        { gps: 0 }
      ),
    [allDevicesData]
  );

  return (
    <section
      className={
        isFullscreen
          ? 'fixed inset-0 z-[9999] h-screen w-screen bg-white flex flex-col'
          : 'w-full rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden flex flex-col'
      }
    >
      {/* Thanh điều khiển bản đồ trên cùng */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 dark:text-blue-400 border border-blue-200">
              <MapIcon className="size-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Bản đồ giám sát & Định tuyến an toàn</h2>
              <p className="text-[11px] text-slate-500">
                Đang định vị{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {statusCounts.gps}/{allDevicesData.length}
                </span>{' '}
                phương tiện · bấm <strong>Lập lộ trình A → B</strong> để tìm tuyến ít nguy hiểm
              </p>
            </div>
          </div>

          {/* Chọn nhanh xe ngay trên thanh bản đồ */}
          {containers.length > 1 && (
            <div className="flex items-center gap-1.5 sm:border-l sm:border-slate-200 sm:pl-3">
              <select
                value={selectedContainer?._id || ''}
                onChange={(e) => {
                  const c = containers.find((item) => item._id === e.target.value);
                  if (c) {
                    setSelectedContainer(c);
                    handleLocate?.(c);
                  }
                }}
                aria-label="Chọn xe trên bản đồ"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                {containers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Cụm trạng thái + nút Lập lộ trình an toàn + Toàn màn hình */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-semibold mr-1">
            {statusCounts.ok > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                {statusCounts.ok} An toàn
              </span>
            )}
            {statusCounts.warning > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:text-amber-300">
                <span className="size-1.5 rounded-full bg-amber-500" />
                {statusCounts.warning} Cảnh báo
              </span>
            )}
            {statusCounts.danger > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-rose-700 dark:text-rose-300 animate-pulse">
                <span className="size-1.5 rounded-full bg-rose-500" />
                {statusCounts.danger} Nguy hiểm
              </span>
            )}
          </div>

          {/* Nút bật/tắt bảng Định tuyến an toàn A → B */}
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
                if (next) planner.setPickMode(null);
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
              <span className="hidden md:inline">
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

          {selectedContainer && handleLocate && (
            <button
              type="button"
              onClick={() => handleLocate(selectedContainer)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Tâm bản đồ vào xe đang chọn"
            >
              <Locate className="size-3.5 text-blue-600 dark:text-blue-400" />
              <span className="hidden sm:inline">Định vị xe</span>
            </button>
          )}

          {selectedContainer && handleRoute && (
            <button
              type="button"
              onClick={() => handleRoute(selectedContainer)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Vẽ đường từ vị trí của bạn tới xe đang chọn"
            >
              <Route className="size-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="hidden sm:inline">Tới xe</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setFitAllTrigger((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Thu phóng vừa toàn bộ đội xe"
          >
            <Crosshair className="size-3.5 text-slate-600" />
            <span className="hidden sm:inline">Toàn đội xe</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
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

      {/* Vùng bản đồ rộng toàn màn hình */}
      <div
        className={
          isFullscreen
            ? 'relative flex-1 w-full bg-slate-100'
            : 'relative w-full h-[calc(100vh-10rem)] min-h-[580px] bg-slate-100'
        }
      >
        {/* ── Floating Layer & Legend Controls (top-left) ── */}
        <div className="absolute top-3.5 left-3.5 z-[1000] flex flex-col gap-1.5">
          <div className="relative">
            <ToolbarButton
              icon={<Layers className="size-4" />}
              onClick={() => setShowTileMenu((s) => !s)}
              tooltip="Đổi lớp bản đồ (Đường phố / Vệ tinh)"
              active={showTileMenu}
            />
            {showTileMenu && (
              <div className="absolute left-11 top-0 w-56 rounded-xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl p-1.5 space-y-1 animate-in">
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Lớp bản đồ nền
                </div>
                {Object.entries(TILES).map(([key, t]) => {
                  const isSelected = activeTile === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setActiveTile(key);
                        setShowTileMenu(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 dark:text-blue-300 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div>{t.name}</div>
                        <div className="text-[10px] text-slate-400 font-normal">{t.description}</div>
                      </div>
                      {isSelected && <Check className="size-3.5 text-blue-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <ToolbarButton
            icon={<MapIcon className="size-4" />}
            onClick={() => setShowLegend((s) => !s)}
            tooltip={showLegend ? 'Ẩn bảng chú giải' : 'Hiện bảng chú giải'}
            active={showLegend}
          />
        </div>

        {/* ── Bảng nổi Định tuyến lộ trình an toàn A → B ── */}
        <RoutePlannerPanel
          planner={planner}
          vehicleLabel={selectedContainer?.code}
          hasVehicleGps={Boolean(selectedVehicleCoord)}
        />

        {/* Thẻ tóm tắt nhỏ gọn góc phải khi đã chọn lộ trình A→B nhưng thu gọn bảng */}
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

        {/* ── Route Info Banner (khi bấm nút Tới xe nhanh) ── */}
        {routeInfo && !planner.isOpen && (
          <div className="absolute top-20 right-3.5 z-[1000] rounded-xl bg-white/95 border border-slate-200 px-3.5 py-2.5 shadow-lg backdrop-blur-md max-w-xs animate-in">
            <div className="flex items-center gap-2.5">
              <div className="grid size-7 place-items-center rounded-lg bg-blue-50 text-blue-600 border border-blue-200 shrink-0">
                <Navigation className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-slate-900 block truncate">
                  Tuyến đến {routeInfo.container}
                </span>
                {!routeInfo.fallback && (
                  <span className="font-mono text-[11px] text-slate-500">
                    {routeInfo.distance} km · ~{routeInfo.duration} phút
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={clearRoute}
                aria-label="Xóa tuyến đường"
                className="text-slate-400 hover:text-rose-600 transition-colors p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
            {routeInfo.fallback && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-medium text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                <AlertTriangle className="size-3 shrink-0" />
                Không tính được lộ trình — hiển thị đường chim bay
              </div>
            )}
          </div>
        )}

        {/* ── Nhắc thao tác khi đang bật chế độ chấm báo sự cố ── */}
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

        {/* ── Legend ── */}
        {showLegend && (
          <MapLegend
            hasPlannedRoute={planner.routes.length > 1}
            hasRoadHazards={roadHazardsCtrl.hazards.length > 0}
          />
        )}

        {/* ── Leaflet Map ── */}
        <MapContainer
          center={mapCenter}
          zoom={14}
          style={{ height: '100%', width: '100%' }}
          scrollWheelZoom={true}
          zoomControl={false}
        >
          <ZoomControl position="bottomright" />

          <TileLayer
            key={activeTile}
            url={currentTile.url}
            attribution={currentTile.attribution}
            subdomains={currentTile.subdomains || 'abc'}
            maxZoom={currentTile.maxZoom || 19}
          />

          <MapController flyTo={flyTo} routeCoords={routeCoords} isFullscreen={isFullscreen} />
          <FitAllMarkers allDevicesData={allDevicesData} trigger={fitAllTrigger} />

          {/* Lớp vẽ Lộ trình an toàn A → B (tuyến chính, tuyến phụ, ghim A/B kéo thả & điểm cua gấp) */}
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

          {/* Tuyến đường nhanh từ vị trí người điều hành tới xe */}
          {routeCoords && (
            <>
              <Polyline
                positions={routeCoords}
                pathOptions={{
                  color: '#3b82f6',
                  weight: 10,
                  opacity: 0.18,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
              <Polyline
                positions={routeCoords}
                pathOptions={{
                  color: '#2563eb',
                  weight: 4,
                  opacity: 0.95,
                  dashArray: routeInfo?.fallback ? '10, 8' : undefined,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
            </>
          )}

          {userLocation && (
            <>
              <Circle
                center={userLocation}
                radius={100}
                pathOptions={{ color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.08, weight: 1, opacity: 0.3 }}
              />
              <Marker position={userLocation} icon={userLocationIcon}>
                <Popup className="premium-popup">
                  <div className="text-center py-1">
                    <span className="text-xs font-bold text-blue-600 block">Vị trí hiện tại của bạn</span>
                    <span className="text-[10px] text-slate-400">Đang định vị trực tiếp</span>
                  </div>
                </Popup>
              </Marker>
            </>
          )}

          {allDevicesData.map(({ container: c, data: d }) => {
            if (!c || !d?.latitude || !d?.longitude) return null;
            const isSelected =
              selectedContainer?._id === c._id ||
              selectedContainer?.code === c.code;

            return (
              <VehicleMarkerItem
                key={c._id || c.code || c.id}
                container={c}
                data={d}
                isSelected={isSelected}
                effectiveReportPickMode={effectiveReportPickMode}
                plannerPickMode={planner.pickMode}
                onPickReport={handlePickMarkerReport}
                onMapPick={planner.handleMapPick}
                onSelectContainer={setSelectedContainer}
                onRoute={handleRoute}
                onChat={handleChat}
              />
            );
          })}
        </MapContainer>
      </div>

      <ReportHazardModal
        coord={pendingReportCoord}
        onClose={() => setPendingReportCoord(null)}
        onSubmit={roadHazardsCtrl.createHazard}
      />
    </section>
  );
});

export default DashboardMap;

function ToolbarButton({ icon, onClick, tooltip, active }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={tooltip}
      aria-label={tooltip}
      className={`size-9 rounded-xl flex items-center justify-center shadow-md border transition-all duration-200 cursor-pointer ${
        active
          ? 'bg-blue-600 text-white border-blue-700 hover:bg-blue-700'
          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900 hover:shadow-lg'
      }`}
    >
      {icon}
    </button>
  );
}
