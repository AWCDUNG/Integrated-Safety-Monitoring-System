// File: src/components/ui/LineChart.jsx
// Biểu đồ dao động cảm biến (Industrial SVG Oscilloscope) — gradient mượt, trục font-mono & hover crosshair
import { useState, useId } from 'react';

const LineChart = ({ points = [], seriesKeys = [], metrics = {}, timeStr, clampMin = false }) => {
  const [hoverIdx, setHoverIdx] = useState(null);
  const uid = useId().replace(/:/g, '');
  const W = 840;
  const H = 250;
  const P = { l: 52, r: 16, t: 16, b: 28 };
  const plotW = W - P.l - P.r;
  const plotH = H - P.t - P.b;

  const vals = points
    .flatMap((p) => seriesKeys.map((k) => p?.[k]))
    .filter((v) => typeof v === 'number' && Number.isFinite(v));

  const hasEnoughPoints = points.length >= 2 && vals.length > 0;

  let min = vals.length > 0 ? Math.min(...vals) : 0;
  let max = vals.length > 0 ? Math.max(...vals) : 100;
  if (min === max) {
    min = clampMin ? Math.max(0, min - 10) : min - 10;
    max = max + 10;
    if (min === max) max = min + 10;
  } else {
    const pad = (max - min) * 0.12;
    min = clampMin ? Math.max(0, min - pad) : min - pad;
    max += pad;
  }

  const x = (i) => (points.length > 1 ? P.l + (i / (points.length - 1)) * plotW : P.l + plotW / 2);
  const y = (v) => P.t + (1 - (v - min) / (max - min)) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => min + r * (max - min));
  const vGuides = [0, 0.25, 0.5, 0.75, 1].map((r) => P.l + r * plotW);

  const handleMove = (e) => {
    if (!points.length) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * W;
    const ratio = Math.max(0, Math.min(1, (svgX - P.l) / plotW));
    setHoverIdx(points.length > 1 ? Math.round(ratio * (points.length - 1)) : 0);
  };

  const safeHoverIdx = hoverIdx !== null && hoverIdx < points.length ? hoverIdx : null;
  const activePoint = safeHoverIdx !== null ? points[safeHoverIdx] : null;

  return (
    <div className="relative">
      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={`w-full h-auto select-none touch-pan-y ${points.length ? 'cursor-crosshair' : ''}`}
          onMouseMove={handleMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            {seriesKeys.map((k) => {
              const color = metrics[k]?.color || '#2563eb';
              return (
                <linearGradient key={k} id={`grad-${uid}-${k}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={color} stopOpacity="0.0" />
                </linearGradient>
              );
            })}
          </defs>

          {/* Lưới dọc phụ */}
          {vGuides.map((vx, i) => (
            <line
              key={`v-${i}`}
              x1={vx}
              x2={vx}
              y1={P.t}
              y2={H - P.b}
              stroke="#e2e8f0"
              strokeOpacity="0.6"
              strokeDasharray="2 4"
            />
          ))}

          {/* Lưới ngang & nhãn trục tung */}
          {ticks.map((tv, i) => (
            <g key={`h-${i}`}>
              <line x1={P.l} x2={W - P.r} y1={y(tv)} y2={y(tv)} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text
                x={P.l - 8}
                y={y(tv) + 3.5}
                textAnchor="end"
                fontSize="10.5"
                fontFamily="Space Mono, monospace"
                fill="#94a3b8"
              >
                {tv.toFixed(1)}
              </text>
            </g>
          ))}

          {/* Đường dữ liệu hoặc điểm đơn */}
          {seriesKeys.map((k, si) => {
            const color = metrics[k]?.color || '#2563eb';
            const indexed = points
              .map((p, idx) => ({ idx, val: p?.[k] }))
              .filter((item) => typeof item.val === 'number' && Number.isFinite(item.val));

            if (indexed.length === 1) {
              const single = indexed[0];
              return (
                <g key={k}>
                  <circle cx={x(single.idx)} cy={y(single.val)} r="8" fill={color} opacity="0.18" />
                  <circle
                    cx={x(single.idx)}
                    cy={y(single.val)}
                    r="4.5"
                    fill={color}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </g>
              );
            }

            if (indexed.length < 2) return null;

            const line = indexed.map((item, i) => `${i ? 'L' : 'M'}${x(item.idx)},${y(item.val)}`).join(' ');
            const area = `${line} L${x(indexed[indexed.length - 1].idx)},${H - P.b} L${x(indexed[0].idx)},${H - P.b} Z`;
            const lastItem = indexed[indexed.length - 1];

            return (
              <g key={k}>
                {seriesKeys.length === 1 && <path d={area} fill={`url(#grad-${uid}-${k})`} />}
                <path
                  d={line}
                  fill="none"
                  stroke={color}
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={si ? '6 4' : undefined}
                />
                <circle cx={x(lastItem.idx)} cy={y(lastItem.val)} r="4" fill={color} stroke="#ffffff" strokeWidth="1.5" />
              </g>
            );
          })}

          {/* Crosshair khi di chuột */}
          {activePoint && safeHoverIdx !== null && (
            <g>
              <line
                x1={x(safeHoverIdx)}
                x2={x(safeHoverIdx)}
                y1={P.t}
                y2={H - P.b}
                stroke="#64748b"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {seriesKeys.map((k) => {
                const val = activePoint[k];
                if (typeof val !== 'number' || !Number.isFinite(val)) return null;
                const color = metrics[k]?.color || '#2563eb';
                return (
                  <circle
                    key={k}
                    cx={x(safeHoverIdx)}
                    cy={y(val)}
                    r="5"
                    fill={color}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                );
              })}
            </g>
          )}

          {/* Nhãn thời gian trục hoành */}
          <text x={P.l} y={H - 7} fontSize="10.5" fontFamily="Space Mono, monospace" fill="#94a3b8">
            {points.length > 0 && timeStr ? timeStr(points[0].t) : '--:--:--'}
          </text>
          <text
            x={W - P.r}
            y={H - 7}
            fontSize="10.5"
            fontFamily="Space Mono, monospace"
            fill="#94a3b8"
            textAnchor="end"
          >
            {points.length > 1 && timeStr ? timeStr(points[points.length - 1].t) : '--:--:--'}
          </text>
        </svg>

        {!hasEnoughPoints && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-4">
            <span className="rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-slate-500 shadow-2xs backdrop-blur-xs">
              {points.length === 1
                ? 'Đã ghi nhận 1/2 mẫu — chờ mẫu kế tiếp để nối đường xu hướng'
                : 'Khung dao động ký sẵn sàng — đang chờ dữ liệu trực tuyến (0/2 mẫu)'}
            </span>
          </div>
        )}
      </div>

      {activePoint && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-1.5 text-xs text-slate-600">
          <span className="font-mono font-semibold text-slate-800">{timeStr ? timeStr(activePoint.t) : ''}</span>
          {seriesKeys.map((k) => {
            const val = activePoint[k];
            const m = metrics[k];
            if (typeof val !== 'number' || !Number.isFinite(val)) return null;
            return (
              <span key={k} className="inline-flex items-center gap-1.5 font-medium">
                <span className="size-2 rounded-full inline-block" style={{ backgroundColor: m?.color || '#64748b' }} />
                {m?.label || k}:{' '}
                <strong className="font-mono text-slate-900">
                  {val.toFixed(1)}
                  {m?.unit ? ` ${m.unit}` : ''}
                </strong>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LineChart;
