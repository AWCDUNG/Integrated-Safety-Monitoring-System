// src/components/ui/SummaryCard.jsx
// Thẻ KPI thống nhất cho toàn bộ các trang Quản trị & Báo cáo (vạch nhấn mảnh, tabular-nums, tiết chế)
import React from 'react';

const TONES = {
  blue: {
    accent: 'bg-blue-500',
    icon: 'border-blue-200/80 bg-blue-50 text-blue-600 dark:text-blue-400',
    value: 'text-slate-900',
  },
  emerald: {
    accent: 'bg-emerald-500',
    icon: 'border-emerald-200/80 bg-emerald-50 text-emerald-600 dark:text-emerald-400',
    value: 'text-emerald-700 dark:text-emerald-400',
  },
  amber: {
    accent: 'bg-amber-500',
    icon: 'border-amber-200/80 bg-amber-50 text-amber-600 dark:text-amber-400',
    value: 'text-amber-700 dark:text-amber-400',
  },
  rose: {
    accent: 'bg-rose-500',
    icon: 'border-rose-200/80 bg-rose-50 text-rose-600 dark:text-rose-400',
    value: 'text-rose-700 dark:text-rose-400',
  },
  indigo: {
    accent: 'bg-indigo-500',
    icon: 'border-indigo-200/80 bg-indigo-50 text-indigo-600 dark:text-indigo-400',
    value: 'text-slate-900',
  },
  purple: {
    accent: 'bg-purple-500',
    icon: 'border-purple-200/80 bg-purple-50 text-purple-600 dark:text-purple-400',
    value: 'text-slate-900',
  },
  slate: {
    accent: 'bg-slate-400',
    icon: 'border-slate-200/80 bg-slate-100 text-slate-600',
    value: 'text-slate-900',
  },
};

export default function SummaryCard({
  icon: Icon,
  tone = 'blue',
  label,
  value,
  unit,
  subtitle,
  active = false,
  onClick,
}) {
  const t = TONES[tone] || TONES.blue;
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`relative overflow-hidden w-full text-left rounded-2xl border bg-white p-4 shadow-2xs transition-all duration-150 ${
        active
          ? 'border-blue-500 ring-2 ring-blue-500/15'
          : 'border-slate-200/90'
      } ${onClick ? 'hover:-translate-y-[1px] hover:border-slate-300 hover:shadow-sm cursor-pointer' : ''}`}
    >
      <div className={`absolute inset-y-3 left-0 w-[3px] rounded-r-full ${t.accent} opacity-75`} />
      <div className="pl-1.5 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] font-semibold text-slate-500 truncate">{label}</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${t.value}`}>
              {value ?? '—'}
            </span>
            {unit && <span className="text-xs font-semibold text-slate-400">{unit}</span>}
          </div>
          {subtitle && (
            <div className="mt-1 truncate text-[11px] font-medium text-slate-400">{subtitle}</div>
          )}
        </div>
        {Icon && (
          <div className={`grid size-9.5 shrink-0 place-items-center rounded-xl border ${t.icon}`}>
            <Icon className="size-4.5" />
          </div>
        )}
      </div>
    </Wrapper>
  );
}
