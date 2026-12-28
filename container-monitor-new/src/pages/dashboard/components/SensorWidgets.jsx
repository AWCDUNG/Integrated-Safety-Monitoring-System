// src/pages/dashboard/components/SensorWidgets.jsx
// Bộ widget đo lường chuẩn công nghiệp — vector icons, tabular-nums, thanh ngưỡng & link chi tiết
import React from 'react';
import { ArrowUpRight, CheckCircle2, AlertTriangle, ShieldAlert, Radio } from 'lucide-react';

const STATUS_CFG = {
  danger: {
    card: 'bg-white border-rose-300 ring-1 ring-rose-500/20 shadow-xs',
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
    iconWrap: 'bg-rose-50 text-rose-600 dark:text-rose-400 border-rose-200/80',
    badge: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200/80',
    badgeText: 'Nguy hiểm',
    val: 'text-rose-600 dark:text-rose-400',
  },
  warning: {
    card: 'bg-white border-amber-300 ring-1 ring-amber-500/15 shadow-xs',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    iconWrap: 'bg-amber-50 text-amber-600 dark:text-amber-400 border-amber-200/80',
    badge: 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200/80',
    badgeText: 'Cảnh báo',
    val: 'text-amber-600 dark:text-amber-400',
  },
  ok: {
    card: 'bg-white border-slate-200/90 hover:border-slate-300 hover:-translate-y-[1px] shadow-2xs hover:shadow-sm',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    iconWrap: 'bg-blue-50 text-blue-600 dark:text-blue-400 border-blue-200/80',
    badge: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80',
    badgeText: 'Ổn định',
    val: 'text-slate-900',
  },
  neutral: {
    card: 'bg-white border-slate-200/90 hover:border-slate-300 hover:-translate-y-[1px] shadow-2xs hover:shadow-sm',
    bar: 'bg-slate-300',
    dot: 'bg-slate-400',
    iconWrap: 'bg-slate-100 text-slate-600 border-slate-200/80',
    badge: 'bg-slate-100 text-slate-600 border-slate-200/80',
    badgeText: 'Chờ mẫu',
    val: 'text-slate-900',
  },
};

export const SensorCard = ({
  icon: Icon,
  label,
  value,
  unit,
  status = 'ok',
  subtitle,
  progress, // 0..100 optional
  warnAt = null, // 0..100 optional threshold tick
  dangerAt = null, // 0..100 optional threshold tick
  onClick,
}) => {
  const cfg = STATUS_CFG[status] || STATUS_CFG.ok;
  const pct = typeof progress === 'number' && Number.isFinite(progress)
    ? Math.min(100, Math.max(0, progress))
    : null;

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative w-full text-left rounded-2xl border p-4 transition-all duration-150 ${cfg.card} ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className={`grid size-9 shrink-0 place-items-center rounded-xl border ${cfg.iconWrap}`}>
          {Icon ? <Icon className="size-4.5" /> : null}
        </div>

        <div className="flex items-center gap-1.5">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.badge}`}>
            <span className={`size-1.5 rounded-full ${cfg.dot}`} />
            {cfg.badgeText}
          </span>
          {onClick && (
            <ArrowUpRight className="size-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600" />
          )}
        </div>
      </div>

      <div className="mt-3">
        <div className="text-xs font-semibold text-slate-500 truncate">{label}</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${cfg.val}`}>
            {value !== null && value !== undefined ? value : '—'}
          </span>
          {unit && <span className="text-xs font-semibold text-slate-400">{unit}</span>}
        </div>
      </div>

      {pct !== null && (
        <div className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${cfg.bar}`}
            style={{ width: `${pct}%` }}
          />
          {typeof warnAt === 'number' && warnAt > 0 && warnAt < 100 && (
            <span
              aria-hidden="true"
              className="absolute inset-y-0 w-[1.5px] bg-amber-500/70"
              style={{ left: `${warnAt}%` }}
            />
          )}
          {typeof dangerAt === 'number' && dangerAt > 0 && dangerAt < 100 && (
            <span
              aria-hidden="true"
              className="absolute inset-y-0 w-[1.5px] bg-rose-500/75"
              style={{ left: `${dangerAt}%` }}
            />
          )}
        </div>
      )}

      {subtitle && (
        <div className="mt-2 truncate text-[11px] font-medium text-slate-400">
          {subtitle}
        </div>
      )}
    </Wrapper>
  );
};

export const AlertPill = ({ label, detail, status = 'ok', onClick }) => {
  const styles = {
    ok: {
      wrap: 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200',
      Icon: CheckCircle2,
      iconCls: 'text-emerald-600 dark:text-emerald-400',
    },
    warning: {
      wrap: 'bg-amber-50 text-amber-800 dark:text-amber-300 border-amber-200',
      Icon: AlertTriangle,
      iconCls: 'text-amber-600 dark:text-amber-400',
    },
    danger: {
      wrap: 'bg-rose-50 text-rose-800 dark:text-rose-300 border-rose-300',
      Icon: ShieldAlert,
      iconCls: 'text-rose-600 dark:text-rose-400',
    },
    neutral: {
      wrap: 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200',
      Icon: Radio,
      iconCls: 'text-slate-400',
    },
  };
  const s = styles[status] || styles.ok;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${s.wrap} ${
        onClick ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold truncate">{label}</div>
        {detail && <div className="text-[10px] opacity-75 truncate font-mono">{detail}</div>}
      </div>
      <s.Icon className={`size-4 shrink-0 ${s.iconCls}`} />
    </button>
  );
};

export const MiniGauge = ({ label, value, max = 100, unit = '', thresholds = [50, 80] }) => {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : null;
  let statusColor = numeric === null ? 'bg-slate-300' : 'bg-emerald-500';
  let textColor = numeric === null ? 'text-slate-400' : 'text-slate-800';
  if (numeric !== null) {
    if (numeric >= thresholds[1]) {
      statusColor = 'bg-rose-500';
      textColor = 'text-rose-600';
    } else if (numeric >= thresholds[0]) {
      statusColor = 'bg-amber-500';
      textColor = 'text-amber-600';
    }
  }
  const percent = numeric === null ? 0 : Math.min(Math.max((numeric / max) * 100, 0), 100);

  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-600 font-medium">{label}</span>
        <span className={`font-mono font-bold tabular-nums ${textColor}`}>
          {numeric !== null ? `${numeric.toFixed(1)} ${unit}`.trim() : '—'}
        </span>
      </div>
      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full ${statusColor} rounded-full transition-all duration-500 ease-out`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
};

export const RealtimeIndicator = ({ connected, lastUpdated }) => (
  <div className="inline-flex items-center gap-1.5 text-xs font-medium">
    <span className="relative flex h-2 w-2">
      {connected && (
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
      )}
      <span className={`relative inline-flex rounded-full h-2 w-2 ${connected ? 'bg-emerald-500' : 'bg-rose-500'}`} />
    </span>
    <span className={connected ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>
      {connected ? 'Trực tuyến' : 'Mất kết nối'}
    </span>
    {lastUpdated && <span className="font-mono text-[11px] text-slate-400">· {lastUpdated}</span>}
  </div>
);
