// src/components/ui/StatCard.jsx
// Thẻ chỉ số đo lường chuẩn công nghiệp — chấm trạng thái, tabular-nums, vạch chia ngưỡng & chân thẻ đồng bộ
import React from 'react';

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
    card: 'bg-white border-slate-200/90 hover:border-slate-300 shadow-2xs hover:shadow-sm',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    iconWrap: 'bg-blue-50 text-blue-600 dark:text-blue-400 border-blue-200/80',
    badge: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80',
    badgeText: 'Ổn định',
    val: 'text-slate-900',
  },
  neutral: {
    card: 'bg-white border-slate-200/90 hover:border-slate-300 shadow-2xs hover:shadow-sm',
    bar: 'bg-slate-300',
    dot: 'bg-slate-400',
    iconWrap: 'bg-slate-100 text-slate-600 border-slate-200/80',
    badge: 'bg-slate-100 text-slate-600 border-slate-200/80',
    badgeText: 'Chờ mẫu',
    val: 'text-slate-900',
  },
};

const StatCard = ({
  icon,
  label,
  value,
  unit,
  status = 'neutral',
  subtitle,
  progress,
  warnAt = null,
  dangerAt = null,
  footerLabel,
  footerRight,
}) => {
  const cfg = STATUS_CFG[status] || STATUS_CFG.neutral;
  const pct =
    typeof progress === 'number' && Number.isFinite(progress)
      ? Math.min(100, Math.max(0, progress))
      : null;

  const renderIcon = () => {
    if (!icon) return null;
    if (React.isValidElement(icon) || typeof icon === 'string' || typeof icon === 'number') {
      return icon;
    }
    const IconComp = icon;
    return <IconComp className="size-4.5" />;
  };

  return (
    <div className={`rounded-2xl border p-4 flex flex-col justify-between transition-all duration-150 ${cfg.card}`}>
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className={`grid size-9 shrink-0 place-items-center rounded-xl border ${cfg.iconWrap}`}>
            {renderIcon()}
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.badge}`}>
            <span className={`size-1.5 rounded-full ${cfg.dot}`} />
            {cfg.badgeText}
          </span>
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

        {subtitle && <div className="mt-2 truncate text-[11px] font-medium text-slate-400">{subtitle}</div>}
      </div>

      {(footerLabel || footerRight) && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-400 truncate">{footerLabel}</span>
          <div className="shrink-0">{footerRight}</div>
        </div>
      )}
    </div>
  );
};

export default StatCard;
