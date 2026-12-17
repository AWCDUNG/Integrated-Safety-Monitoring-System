// src/components/ui/SensorPage.jsx
// Khung điều hành chuẩn cho các trang Giám sát — thẻ Header hợp nhất + luôn hiển thị 100% giao diện
import React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  LoaderCircle,
  Radio,
  Truck,
  SlidersHorizontal,
  Cpu,
  User,
  Hash,
} from 'lucide-react';
import { useSocket } from '@/contexts/SocketContext';
import TelemetrySourceBadge from './TelemetrySourceBadge';

export default function SensorPage({
  icon,
  title,
  description,
  actions,
  header,
  data,
  containers = [],
  selectedDevice,
  setSelectedDevice,
  loading,
  error,
  children,
}) {
  const navigate = useNavigate();
  const { connected } = useSocket();

  const currentContainer = containers.find((c) => c.deviceId === selectedDevice) || null;
  const lastTime = data?.timestamp
    ? new Date(data.timestamp).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  const renderIcon = () => {
    if (!icon) return null;
    if (React.isValidElement(icon)) return icon;
    const IconComp = icon;
    return <IconComp className="size-5" />;
  };

  return (
    <section className="space-y-5">
      {/* Thẻ Header điều hành hợp nhất */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {title ? (
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              {icon && (
                <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:text-blue-400">
                  {renderIcon()}
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-lg font-bold text-slate-900 tracking-tight">{title}</h1>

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
                    {lastTime ? (
                      <span className="font-mono">Mẫu lúc {lastTime}</span>
                    ) : connected ? (
                      'Trực tuyến · chờ mẫu'
                    ) : (
                      'Đang kết nối lại'
                    )}
                  </span>
                </div>

                {description && <p className="text-xs text-slate-500">{description}</p>}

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
          ) : (
            <div className="min-w-0 flex-1 [&>div]:mb-0">{header}</div>
          )}

          {/* Cụm chọn thiết bị & nút thao tác bên phải */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}

            <button
              type="button"
              onClick={() => navigate({ to: '/settings' })}
              title="Cấu hình ngưỡng cảnh báo"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="size-3.5 text-blue-600 dark:text-blue-400" />
              <span className="hidden sm:inline">Ngưỡng cảnh báo</span>
            </button>

            {containers.length > 0 ? (
              <select
                id="device-selector"
                aria-label="Chọn thiết bị giám sát"
                value={selectedDevice}
                onChange={(event) => setSelectedDevice(event.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
              >
                {containers.map((container) => (
                  <option key={container.deviceId} value={container.deviceId}>
                    {container.code} — {container.name || container.deviceId}
                  </option>
                ))}
              </select>
            ) : (
              <select
                id="device-selector"
                disabled
                value=""
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-400 cursor-not-allowed"
              >
                <option value="">Chưa có thiết bị được gán</option>
              </select>
            )}
          </div>
        </div>

        {/* Dải trạng thái mảnh ở chân Header khi chờ dữ liệu — không che mất giao diện */}
        {error ? (
          <div className="border-t border-rose-200 bg-rose-50 px-4 sm:px-5 py-2 flex items-center gap-2 text-xs font-medium text-rose-700 dark:text-rose-300">
            <AlertTriangle className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
        ) : loading ? (
          <div className="border-t border-blue-100 bg-blue-50/60 px-4 sm:px-5 py-2 flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-300">
            <LoaderCircle className="size-3.5 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
            <span>Đang đồng bộ mẫu cảm biến mới nhất từ máy chủ...</span>
          </div>
        ) : containers.length === 0 ? (
          <div className="border-t border-amber-200 bg-amber-50 px-4 sm:px-5 py-2 flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-300">
            <Truck className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Chưa có phương tiện nào được phân công — toàn bộ giao diện giám sát đang hiển thị ở chế độ chờ.</span>
          </div>
        ) : !data ? (
          <div className="border-t border-slate-100 bg-slate-50 px-4 sm:px-5 py-2 flex items-center gap-2 text-xs text-slate-600">
            <Radio className="size-3.5 shrink-0 animate-pulse text-blue-600 dark:text-blue-400" />
            <span>
              Đang chờ gói dữ liệu trực tuyến từ thiết bị{' '}
              <strong className="font-mono text-slate-800">{selectedDevice}</strong> — các chỉ số và biểu đồ bên dưới sẽ tự động cập nhật ngay khi bắt được tín hiệu.
            </span>
          </div>
        ) : null}
      </div>

      {/* Toàn bộ giao diện chức năng luôn được render */}
      {children}
    </section>
  );
}
