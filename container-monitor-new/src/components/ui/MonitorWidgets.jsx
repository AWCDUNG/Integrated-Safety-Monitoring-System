// src/components/ui/MonitorWidgets.jsx
// Bộ thành phần chuẩn hóa cho 4 trang Giám sát: Khung biểu đồ phân đoạn, Thanh sự kiện, Bảng thống kê phiên & Nhật ký
import React from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import LineChart from './LineChart';

/**
 * Nút bật/tắt còi báo động âm thanh đặt trên Header của trang Giám sát
 */
export function AlarmToggleButton({ alarmOn, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
        alarmOn
          ? 'border-blue-600 bg-blue-600 text-white shadow-2xs hover:bg-blue-700'
          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
      }`}
    >
      {alarmOn ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5 text-slate-400" />}
      <span>Còi báo động: {alarmOn ? 'Bật' : 'Tắt'}</span>
    </button>
  );
}

/**
 * Dải tổng hợp trạng thái an toàn ở đầu trang Giám sát
 */
export function SafetyBanner({ icon: Icon, status = 'neutral', title, subtitle, badges }) {
  const styles = {
    ok: {
      wrap: 'border-slate-200 bg-white',
      bar: 'bg-emerald-500',
      iconBox: 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:text-emerald-400',
      titleCls: 'text-emerald-700 dark:text-emerald-400',
    },
    warning: {
      wrap: 'border-amber-300 bg-amber-50/50',
      bar: 'bg-amber-500',
      iconBox: 'border-amber-200 bg-amber-50 text-amber-600 dark:text-amber-400',
      titleCls: 'text-amber-700 dark:text-amber-300',
    },
    danger: {
      wrap: 'border-rose-300 bg-rose-50/50 ring-2 ring-rose-500/15',
      bar: 'bg-rose-500',
      iconBox: 'border-rose-200 bg-rose-50 text-rose-600 dark:text-rose-400',
      titleCls: 'text-rose-700 dark:text-rose-300',
    },
    neutral: {
      wrap: 'border-slate-200 bg-white',
      bar: 'bg-slate-300',
      iconBox: 'border-slate-200 bg-slate-100 text-slate-500',
      titleCls: 'text-slate-800',
    },
  };
  const s = styles[status] || styles.neutral;

  return (
    <div className={`rounded-2xl border shadow-2xs overflow-hidden ${s.wrap}`}>
      <div className={`h-1 w-full ${s.bar}`} />
      <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          {Icon && (
            <div className={`grid size-10 shrink-0 place-items-center rounded-xl border ${s.iconBox}`}>
              <Icon className="size-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className={`text-sm font-bold ${s.titleCls}`}>{title}</div>
            {subtitle && <div className="mt-0.5 text-xs text-slate-500">{subtitle}</div>}
          </div>
        </div>
        {badges && <div className="flex flex-wrap items-center gap-2 shrink-0">{badges}</div>}
      </div>
    </div>
  );
}

/**
 * Thẻ biểu đồ phân đoạn hiện đại (Segmented Tabs + Toolbar + LineChart + Legend + Extra Timelines)
 */
export function ChartCard({
  title = 'Biểu đồ biến thiên thời gian thực',
  tabs = [],
  activeTabId,
  onTabChange,
  points = [],
  maxPoints = 120,
  seriesKeys = [],
  metrics = {},
  timeStr,
  clampMin = false,
  paused = false,
  onTogglePause,
  onExportCsv,
  onClear,
  children,
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 mr-1">
            <Activity className="size-4 text-blue-600 dark:text-blue-400" />
            <span>{title}</span>
          </div>

          {/* Segmented Control Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            {tabs.map((t) => {
              const active = t.id === activeTabId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onTabChange(t.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
            {points.length}/{maxPoints} mẫu
          </span>

          {paused && (
            <span className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              Đang tạm dừng
            </span>
          )}

          <button
            type="button"
            onClick={onTogglePause}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              paused
                ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
            {paused ? 'Tiếp tục' : 'Tạm dừng'}
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={!points.length}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <Download className="size-3.5 text-slate-500" />
            Xuất CSV
          </button>

          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            Làm mới
          </button>
        </div>
      </div>

      <LineChart points={points} seriesKeys={seriesKeys} metrics={metrics} timeStr={timeStr} clampMin={clampMin} />

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 px-1">
        {seriesKeys.map((k, idx) => {
          const m = metrics[k];
          if (!m) return null;
          return (
            <span key={k} className="inline-flex items-center gap-1.5 font-medium">
              <span
                className="h-1 w-4 rounded-full inline-block"
                style={{
                  backgroundColor: m.color,
                  borderStyle: idx > 0 ? 'dashed' : 'solid',
                }}
              />
              <span className="text-slate-700 font-semibold">{m.label}</span>
              {m.unit && <span className="text-slate-400">({m.unit})</span>}
            </span>
          );
        })}
      </div>

      {children}
    </div>
  );
}

/**
 * Thanh thời gian đánh dấu sự kiện bật/tắt (Lửa, Rò sáng, Va đập, Rung)
 */
export function EventStripTimeline({ points = [], field, color, label }) {
  const W = 760;
  const H = 18;
  const n = points.length;
  const w = n > 0 ? W / n : 0;
  const activeCount = points.filter((p) => Boolean(p?.[field])).length;

  return (
    <div className="flex items-center gap-3">
      <div className="w-32 shrink-0 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-600 truncate">{label}</span>
        <span className="font-mono text-[10px] font-bold text-slate-400">{activeCount}</span>
      </div>
      <div className="flex-1 overflow-hidden rounded-md border border-slate-200/80 bg-slate-100">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-4 block" preserveAspectRatio="none">
          {points.map((p, i) =>
            p?.[field] ? <rect key={i} x={i * w} y="0" width={Math.max(w, 2.5)} height={H} fill={color} /> : null
          )}
        </svg>
      </div>
    </div>
  );
}

/**
 * Thẻ bảng thống kê phiên (Min / Trung bình / Max) chuẩn công nghiệp
 */
export function SessionStatsCard({ title = 'Thống kê phiên theo dõi', rows = [], sampleCount = 0 }) {
  const fmtVal = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '—');

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
            <BarChart3 className="size-4 text-blue-600 dark:text-blue-400" />
            <span>{title}</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">{sampleCount} mẫu tích lũy</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="pb-2.5">Kênh đo</th>
                <th className="pb-2.5 text-right">Thấp nhất</th>
                <th className="pb-2.5 text-right">Trung bình</th>
                <th className="pb-2.5 text-right">Cao nhất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ key, label, unit, color, icon: RowIcon, stat, decimals = 1 }) => (
                <tr key={key} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: color || '#3b82f6' }} />
                      {RowIcon && <RowIcon className="size-3.5 text-slate-400 shrink-0" />}
                      <span className="font-semibold text-slate-800">{label}</span>
                      {unit && <span className="text-[10px] text-slate-400">({unit})</span>}
                    </div>
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {fmtVal(stat?.min, decimals)}
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold text-slate-700 tabular-nums">
                    {fmtVal(stat?.avg, decimals)}
                  </td>
                  <td className="py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                    {fmtVal(stat?.max, decimals)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/**
 * Thẻ nhật ký biến động trạng thái / sự cố trong phiên
 */
export function EventLogCard({
  title = 'Nhật ký biến động trạng thái',
  events = [],
  timeStr,
  emptyText = 'Chưa ghi nhận biến động vượt ngưỡng nào trong phiên này.',
}) {
  const rankBadge = (rank) => {
    if (rank === 2) return 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200';
    if (rank === 1) return 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200';
    return 'bg-slate-50 text-slate-700 border-slate-200';
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
          <Clock className="size-4 text-indigo-600 dark:text-indigo-400" />
          <span>{title}</span>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
          {events.length} sự kiện
        </span>
      </div>

      {events.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-8 px-4 text-center">
          <CheckCircle2 className="size-6 text-emerald-500 mb-2" />
          <p className="text-xs font-medium text-slate-500">{emptyText}</p>
        </div>
      ) : (
        <ul className="space-y-2 max-h-52 overflow-y-auto pr-1 scrollbar-thin">
          {events.map((e, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
            >
              <span className={`rounded-md border px-2 py-0.5 font-medium ${rankBadge(e.rank)}`}>{e.text}</span>
              <span className="font-mono text-[11px] text-slate-400 shrink-0">
                {timeStr ? timeStr(e.t) : new Date(e.t).toLocaleTimeString('vi-VN')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
