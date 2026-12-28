// src/components/layout/CommandPalette.jsx
// Thanh điều hướng nhanh Ctrl+K tối giản chuẩn SaaS — tìm trang, phương tiện đội xe & thao tác hệ thống
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Truck,
  ArrowRight,
  Sun,
  Moon,
  BookOpen,
  CornerDownLeft,
  X,
} from 'lucide-react';
import { filterCommandItems } from '@/lib/commandSearch';
import { queryKeys } from '@/lib/queryClient';
import { useTelemetryStore } from '@/stores/telemetryStore';
import { setPersistentValue } from '@/hooks/usePersistentState';
import { getVehicleAlertInfo } from '@/lib/thresholds';

const LEVEL_DOT = {
  danger: 'bg-rose-500',
  warning: 'bg-amber-500',
  ok: 'bg-emerald-500',
  unknown: 'bg-slate-400',
};

function CommandPaletteDialog({ navItems, userRole, theme, onToggleTheme, onClose }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const latestByDevice = useTelemetryStore((state) => state.latestByDevice);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const canViewFleet = userRole === 'Admin' || userRole === 'Guest';

  const allEntries = useMemo(() => {
    const entries = [];
    // Đọc danh sách xe từ TanStack Query cache (0 request thừa)
    const cachedContainers =
      queryClient.getQueryData(queryKeys.containers(canViewFleet ? 'fleet' : 'my')) || [];

    // 1. Phương tiện trong đội xe (chọn xe -> đồng bộ deviceId và mở Giám sát GPS / Tổng quan)
    for (const c of cachedContainers) {
      const telemetry = latestByDevice[c.deviceId] || null;
      const { level } = getVehicleAlertInfo(telemetry);
      const speedText = typeof telemetry?.speed === 'number' ? `${telemetry.speed.toFixed(0)} km/h` : null;
      const tempText =
        typeof telemetry?.temperatureIndoor === 'number'
          ? `${telemetry.temperatureIndoor.toFixed(1)}°C`
          : null;
      const liveSummary = [c.licensePlate, speedText, tempText].filter(Boolean).join(' · ');

      entries.push({
        id: `vehicle:${c._id}`,
        group: 'Phương tiện',
        label: `${c.code} — ${c.name || c.deviceId}`,
        subtitle: liveSummary || c.deviceId,
        keywords: [c.code, c.deviceId, c.licensePlate, c.assignedDriver?.name, 'xe', 'container'],
        icon: Truck,
        dot: LEVEL_DOT[level] || LEVEL_DOT.unknown,
        run: () => {
          if (c.deviceId) setPersistentValue('sensor:selectedDevice', c.deviceId);
          navigate({ to: '/gps-tracking' });
        },
      });
    }

    // 2. Các trang điều hướng theo đúng quyền hạn người dùng
    for (const item of navItems) {
      if (!item.to) continue;
      entries.push({
        id: `nav:${item.to}`,
        group: 'Điều hướng',
        label: item.label,
        subtitle: item.to,
        keywords: [item.label, item.to],
        icon: item.icon,
        run: () => navigate({ to: item.to }),
      });
    }

    // 3. Tiện ích hệ thống nhanh
    entries.push({
      id: 'action:theme',
      group: 'Tiện ích nhanh',
      label: theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối',
      subtitle: 'Thay đổi màu nền toàn hệ thống',
      keywords: ['dark', 'light', 'theme', 'sang', 'toi', 'giao dien'],
      icon: theme === 'dark' ? Sun : Moon,
      run: () => onToggleTheme(),
    });

    if (userRole === 'Admin') {
      entries.push({
        id: 'action:openapi',
        group: 'Tiện ích nhanh',
        label: 'Mở tài liệu API tương tác (Scalar OpenAPI 3.1)',
        subtitle: '/api/docs — Kiểm thử 21 REST endpoints',
        keywords: ['api', 'docs', 'openapi', 'scalar', 'swagger', 'tai lieu'],
        icon: BookOpen,
        run: () => window.open('/api/docs', '_blank', 'noopener,noreferrer'),
      });
    }

    return entries;
  }, [queryClient, canViewFleet, latestByDevice, navItems, theme, userRole, navigate, onToggleTheme]);

  const filtered = useMemo(() => filterCommandItems(allEntries, query), [allEntries, query]);
  const safeIdx = filtered.length ? Math.min(activeIdx, filtered.length - 1) : 0;

  const grouped = useMemo(() => {
    const map = new Map();
    filtered.forEach((item, flatIndex) => {
      if (!map.has(item.group)) map.set(item.group, []);
      map.get(item.group).push({ ...item, flatIndex });
    });
    return Array.from(map.entries());
  }, [filtered]);

  const executeEntry = (entry) => {
    if (!entry) return;
    onClose();
    entry.run();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length) setActiveIdx((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length) setActiveIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeEntry(filtered[safeIdx]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-4 pt-[12vh] backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tìm kiếm và điều hướng nhanh"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Thanh nhập từ khóa */}
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
          <Search className="size-4.5 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Tìm xe (EEE01...), trang giám sát hoặc thao tác..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveIdx(0);
                inputRef.current?.focus();
              }}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Xóa từ khóa"
            >
              <X className="size-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-400">
              ESC
            </kbd>
          )}
        </div>

        {/* Danh sách kết quả theo nhóm */}
        <div className="max-h-[55vh] overflow-y-auto scrollbar-thin p-2">
          {grouped.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-400">
              Không tìm thấy mục nào khớp với &ldquo;{query}&rdquo;.
            </div>
          ) : (
            grouped.map(([groupName, groupItems]) => (
              <div key={groupName} className="mb-2 last:mb-0">
                <div className="px-2.5 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {groupName}
                </div>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    const isSelected = item.flatIndex === safeIdx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIdx(item.flatIndex)}
                        onClick={() => executeEntry(item)}
                        className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-blue-700 dark:text-blue-300'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div
                          className={`grid size-8 shrink-0 place-items-center rounded-lg border ${
                            isSelected
                              ? 'border-blue-200 bg-white text-blue-600 dark:text-blue-400'
                              : 'border-slate-200 bg-slate-50 text-slate-500'
                          }`}
                        >
                          {Icon ? <Icon className="size-4" /> : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {item.dot && <span className={`size-2 shrink-0 rounded-full ${item.dot}`} />}
                            <span className="truncate text-sm font-semibold">{item.label}</span>
                          </div>
                          {item.subtitle && (
                            <div className="truncate text-[11px] text-slate-400 font-mono">
                              {item.subtitle}
                            </div>
                          )}
                        </div>
                        {isSelected && <ArrowRight className="size-3.5 shrink-0 text-blue-500" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Chân hộp thoại hướng dẫn phím tắt */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[10px]">↑↓</kbd>
              di chuyển
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[10px]">
                <CornerDownLeft className="inline size-2.5" />
              </kbd>
              chọn
            </span>
          </div>
          <span>{filtered.length} mục</span>
        </div>
      </div>
    </div>
  );
}

export default function CommandPalette({ open, ...props }) {
  if (!open) return null;
  return <CommandPaletteDialog {...props} />;
}
