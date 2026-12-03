// src/components/ui/Trend.jsx
// Chỉ báo biến thiên giữa mẫu hiện tại và mẫu liền trước — font-mono tabular-nums
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

const Trend = ({ cur, prev, unit = '', upIsBad = false }) => {
  if (cur == null || prev == null || Number.isNaN(Number(cur)) || Number.isNaN(Number(prev))) {
    return <span className="font-mono text-[11px] font-medium text-slate-400">Chưa đủ mẫu</span>;
  }

  const d = Number(cur) - Number(prev);
  if (Math.abs(d) < 0.05) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-500">
        <Minus className="size-3" /> 0.0{unit ? ` ${unit}` : ''}
      </span>
    );
  }

  const up = d > 0;
  const Icon = up ? TrendingUp : TrendingDown;
  const colorClass = upIsBad
    ? up
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-emerald-600 dark:text-emerald-400'
    : up
    ? 'text-blue-600 dark:text-blue-400'
    : 'text-amber-600 dark:text-amber-400';

  return (
    <span className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold tabular-nums ${colorClass}`}>
      <Icon className="size-3" />
      {up ? '+' : ''}
      {d.toFixed(1)}
      {unit ? ` ${unit}` : ''}
    </span>
  );
};

export default Trend;
