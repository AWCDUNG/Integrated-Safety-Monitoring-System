// src/pages/dashboard/components/CommandCenter.jsx
// Bảng điều hành & chẩn đoán an toàn phương tiện — bố cục ngang toàn chiều rộng
import React from 'react';
import {
  Truck,
  ShieldAlert,
  AlertTriangle,
  ShieldCheck,
  MessageCircle,
  Locate,
  Route,
  X,
  Cpu,
  Hash,
  User,
  Radio,
  ArrowUpRight,
  Package,
} from 'lucide-react';
import StatusBadge from '../../../components/ui/StatusBadge';
import { AlertPill, RealtimeIndicator } from './SensorWidgets';

const ACCENT_BY_LEVEL = {
  danger: {
    topBar: 'bg-rose-500',
    iconBox: 'bg-rose-50 text-rose-600 dark:text-rose-400 border-rose-200',
    pill: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200',
    dot: 'bg-rose-500 animate-ping',
    banner: 'bg-rose-50 border-rose-200 text-rose-700 dark:text-rose-300',
    Icon: ShieldAlert,
  },
  warning: {
    topBar: 'bg-amber-500',
    iconBox: 'bg-amber-50 text-amber-600 dark:text-amber-400 border-amber-200',
    pill: 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200',
    dot: 'bg-amber-500',
    banner: 'bg-amber-50 border-amber-200 text-amber-800 dark:text-amber-300',
    Icon: AlertTriangle,
  },
  ok: {
    topBar: 'bg-emerald-500',
    iconBox: 'bg-blue-50 text-blue-600 dark:text-blue-400 border-blue-200',
    pill: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200',
    dot: 'bg-emerald-500',
    banner: '',
    Icon: Truck,
  },
  unknown: {
    topBar: 'bg-slate-300',
    iconBox: 'bg-slate-100 text-slate-500 border-slate-200',
    pill: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    banner: '',
    Icon: Truck,
  },
};

export default function CommandCenter({
  overall,
  containers,
  selectedContainer,
  setSelectedContainer,
  handleLocate,
  handleRoute,
  handleChat,
  routeInfo,
  clearRoute,
  data,
  connected,
  lastUpdated,
  activeTrip,
  isStaff,
  onNavigate,
}) {
  const level = overall?.level || 'unknown';
  const cfg = ACCENT_BY_LEVEL[level] || ACCENT_BY_LEVEL.unknown;
  const HeaderIcon = cfg.Icon;

  const hasData = Boolean(data);

  const lpgStatus = !hasData
    ? 'neutral'
    : data?.mq2_alert === 'NGUY_HIEM' || (typeof data?.lpgGas === 'number' && data.lpgGas >= 1000)
    ? 'danger'
    : data?.mq2_alert === 'CANH_BAO' || (typeof data?.lpgGas === 'number' && data.lpgGas >= 300)
    ? 'warning'
    : 'ok';

  const coStatus = !hasData
    ? 'neutral'
    : data?.mq7_danger === 'NGUY_HIEM' || (typeof data?.coGas === 'number' && data.coGas >= 100)
    ? 'danger'
    : data?.mq7_danger === 'CANH_BAO' || (typeof data?.coGas === 'number' && data.coGas >= 35)
    ? 'warning'
    : 'ok';

  const tiltStatus = !hasData
    ? 'neutral'
    : typeof data?.tiltAngle === 'number' && data.tiltAngle > 30
    ? 'danger'
    : typeof data?.tiltAngle === 'number' && data.tiltAngle > 15
    ? 'warning'
    : 'ok';

  const motionBadgeValue = !hasData
    ? 'Chờ mẫu'
    : data?.shockDetected
    ? 'VA_DAP'
    : data?.vibration
    ? 'RUNG_NHE'
    : data?.speed > 1
    ? data?.motionStatus === 'Di chuyen'
      ? 'Di chuyển'
      : data?.motionStatus || 'Di chuyển'
    : 'Đang dừng';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
      {/* Thanh màu trạng thái trên đỉnh */}
      <div className={`h-1 w-full ${cfg.topBar}`} />

      {/* HÀNG 1: Định danh xe + Tác vụ nhanh + Trạng thái trực tuyến */}
      <div className="p-5 border-b border-slate-100 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className={`grid size-11 shrink-0 place-items-center rounded-xl border ${cfg.iconBox}`}>
              <HeaderIcon className="size-5" />
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                {containers.length > 1 ? (
                  <select
                    value={selectedContainer?._id || ''}
                    onChange={(e) => {
                      const c = containers.find((item) => item._id === e.target.value);
                      if (c) {
                        setSelectedContainer(c);
                        handleLocate(c);
                      }
                    }}
                    aria-label="Chọn phương tiện giám sát"
                    className="max-w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {containers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <h2 className="text-base font-bold text-slate-900 truncate">
                    {selectedContainer?.code} — {selectedContainer?.name || 'Container'}
                  </h2>
                )}

                <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${cfg.pill}`}>
                  <span className="relative flex size-2">
                    {level === 'danger' && (
                      <span className="absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75 animate-ping" />
                    )}
                    <span className={`relative inline-flex size-2 rounded-full ${level === 'danger' ? 'bg-rose-500' : cfg.dot}`} />
                  </span>
                  {overall?.status || 'Chờ dữ liệu'}
                </span>

                <RealtimeIndicator connected={connected} lastUpdated={lastUpdated} />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge value={selectedContainer?.status} />

                {selectedContainer?.deviceId && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    <Cpu className="size-3" />
                    {selectedContainer.deviceId}
                  </span>
                )}

                {selectedContainer?.licensePlate && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    <Hash className="size-3 text-slate-400" />
                    {selectedContainer.licensePlate}
                  </span>
                )}

                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  <User className="size-3 text-slate-400" />
                  {selectedContainer?.assignedDriver?.name || 'Chưa gán tài xế'}
                </span>
              </div>
            </div>
          </div>

          {/* Cụm nút tác vụ điều hành */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleLocate(selectedContainer)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 shadow-2xs transition-colors cursor-pointer"
            >
              <Locate className="size-3.5" />
              Định vị trên bản đồ
            </button>
            <button
              type="button"
              onClick={() => handleRoute(selectedContainer)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Route className="size-3.5 text-blue-600 dark:text-blue-400" />
              Chỉ đường
            </button>
            <button
              type="button"
              onClick={() => handleChat(selectedContainer)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <MessageCircle className="size-3.5 text-indigo-600 dark:text-indigo-400" />
              Nhắn tài xế
            </button>
            {routeInfo && (
              <button
                type="button"
                onClick={clearRoute}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <X className="size-3.5" />
                Xóa tuyến
              </button>
            )}
          </div>
        </div>

        {/* Dải thông tin chuyến hàng hoặc cảnh báo khẩn */}
        {((level === 'danger' || level === 'warning') && overall?.warnings) || activeTrip ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 pt-1">
            {(level === 'danger' || level === 'warning') && overall?.warnings && (
              <div className={`rounded-xl border px-3.5 py-2 text-xs font-semibold flex items-center gap-2 ${cfg.banner}`}>
                <AlertTriangle className="size-4 shrink-0" />
                <span className="truncate">{overall.warnings}</span>
              </div>
            )}

            {activeTrip && (
              <div
                role={isStaff ? 'button' : undefined}
                tabIndex={isStaff ? 0 : undefined}
                onClick={isStaff ? () => onNavigate?.('/schedule') : undefined}
                onKeyDown={
                  isStaff
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') onNavigate?.('/schedule');
                      }
                    : undefined
                }
                className={`flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-left transition-colors ${
                  isStaff ? 'hover:border-indigo-300 cursor-pointer' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Package className="size-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                      {activeTrip.cargoName} · <span className="font-mono">{activeTrip.tripCode}</span>
                    </span>
                    <span className="ml-2 text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                      ({activeTrip.origin?.address || 'Điểm đi'} → {activeTrip.destination?.address || 'Điểm đến'})
                    </span>
                  </div>
                </div>
                {isStaff && <ArrowUpRight className="size-3.5 shrink-0 text-indigo-500" />}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* HÀNG 2: Lưới ngang — Ma trận chẩn đoán 6 kênh (8 cột) + Khung GPS & Động học (4 cột) LUÔN HIỂN THỊ */}
      <div className="p-5 space-y-3">
        {!hasData && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
            <Radio className="size-3.5 text-blue-600 dark:text-blue-400 animate-pulse shrink-0" />
            <span>
              Đang chờ gói dữ liệu đầu tiên từ thiết bị{' '}
              <strong className="font-mono text-slate-800">{selectedContainer?.deviceId || 'ESP32'}</strong> — các kênh bên dưới sẽ tự động đổi trạng thái ngay khi nhận mẫu.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-8 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <ShieldCheck className="size-3.5 text-blue-600 dark:text-blue-400" />
                Ma trận chẩn đoán an toàn 6 kênh
              </span>
              <span className="text-[11px] text-slate-400">Nhấn vào kênh để mở trang giám sát riêng</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <AlertPill
                label="Khí cháy LPG"
                detail={!hasData ? 'Chờ mẫu' : typeof data.lpgGas === 'number' ? `${data.lpgGas.toFixed(0)} ppm` : 'Ổn định'}
                status={lpgStatus}
                onClick={() => onNavigate?.('/gas-monitor')}
              />
              <AlertPill
                label="Khí độc CO"
                detail={!hasData ? 'Chờ mẫu' : typeof data.coGas === 'number' ? `${data.coGas.toFixed(0)} ppm` : 'Ổn định'}
                status={coStatus}
                onClick={() => onNavigate?.('/gas-monitor')}
              />
              <AlertPill
                label="Cảm biến lửa"
                detail={!hasData ? 'Chờ mẫu' : data.flameDetected ? 'Phát hiện lửa!' : 'Không có lửa'}
                status={!hasData ? 'neutral' : data.flameDetected ? 'danger' : 'ok'}
                onClick={() => onNavigate?.('/security')}
              />
              <AlertPill
                label="Niêm phong cửa"
                detail={
                  !hasData
                    ? 'Chờ mẫu'
                    : data.lightLeakDetected
                    ? 'Rò sáng (Mở cửa)'
                    : typeof data.lightIntensity === 'number'
                    ? `${data.lightIntensity.toFixed(0)} lux`
                    : 'Kín sáng'
                }
                status={!hasData ? 'neutral' : data.lightLeakDetected ? 'warning' : 'ok'}
                onClick={() => onNavigate?.('/security')}
              />
              <AlertPill
                label="Chấn động thùng"
                detail={
                  !hasData
                    ? 'Chờ mẫu'
                    : data.shockDetected
                    ? 'Va đập mạnh!'
                    : data.vibration
                    ? 'Rung lắc nhẹ'
                    : 'Êm ổn định'
                }
                status={!hasData ? 'neutral' : data.shockDetected ? 'danger' : data.vibration ? 'warning' : 'ok'}
                onClick={() => onNavigate?.('/motion')}
              />
              <AlertPill
                label="Góc nghiêng"
                detail={!hasData ? 'Chờ mẫu' : typeof data.tiltAngle === 'number' ? `${data.tiltAngle.toFixed(1)}°` : '0.0°'}
                status={tiltStatus}
                onClick={() => onNavigate?.('/motion')}
              />
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 grid grid-cols-2 gap-x-4 gap-y-3 text-xs content-center">
            <div>
              <div className="text-[11px] text-slate-500">Tọa độ GPS</div>
              <button
                type="button"
                onClick={() => onNavigate?.('/gps-tracking')}
                className="mt-0.5 font-mono text-xs font-semibold text-slate-800 hover:text-blue-600 transition-colors cursor-pointer text-left"
              >
                {data?.latitude && data?.longitude
                  ? `${data.latitude.toFixed(5)}, ${data.longitude.toFixed(5)}`
                  : 'Chưa khóa tọa độ'}
              </button>
            </div>

            <div>
              <div className="text-[11px] text-slate-500">Tín hiệu vệ tinh</div>
              <div className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <span
                  className={`size-2 rounded-full ${
                    !hasData ? 'bg-slate-300' : data.isValid ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {!hasData ? 'Chờ tín hiệu' : data.isValid ? 'Khóa GPS chuẩn' : 'Tín hiệu yếu'}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500">Trạng thái vận hành</div>
              <div className="mt-0.5">
                <StatusBadge value={motionBadgeValue} />
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500">Roll / Pitch</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-800 tabular-nums">
                {typeof data?.roll === 'number' ? `${data.roll.toFixed(1)}°` : '—'} /{' '}
                {typeof data?.pitch === 'number' ? `${data.pitch.toFixed(1)}°` : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
