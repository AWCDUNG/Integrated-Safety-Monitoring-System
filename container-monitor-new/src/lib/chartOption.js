// src/lib/chartOption.js
// Pure builder cho Apache ECharts 6 — tách riêng để unit test dễ dàng và giữ Fast Refresh sạch cảnh báo.
import { graphic } from 'echarts/core';

export function buildLineChartOption({
  points = [],
  seriesKeys = [],
  metrics = {},
  timeStr,
  clampMin = false,
  isDark = false,
}) {
  const vals = points
    .flatMap((p) => seriesKeys.map((k) => p?.[k]))
    .filter((v) => typeof v === 'number' && Number.isFinite(v));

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

  const labels = points.map((p) => (timeStr ? timeStr(p.t) : String(p.t ?? '')));
  const enableZoom = points.length >= 6;

  const axisText = isDark ? '#94a3b8' : '#64748b';
  const splitLine = isDark ? 'rgba(148,163,184,0.16)' : '#e2e8f0';
  const tooltipBg = isDark ? 'rgba(15,23,42,0.96)' : 'rgba(255,255,255,0.97)';
  const tooltipBorder = isDark ? '#334155' : '#cbd5e1';
  const tooltipText = isDark ? '#f8fafc' : '#0f172a';

  const series = seriesKeys.map((k, idx) => {
    const m = metrics[k] || {};
    const color = m.color || '#2563eb';
    const data = points.map((p) => {
      const v = p?.[k];
      return typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(2)) : null;
    });

    return {
      name: m.label || k,
      type: 'line',
      data,
      smooth: 0.24,
      showSymbol: points.length <= 2,
      symbol: 'circle',
      symbolSize: 6,
      connectNulls: true,
      lineStyle: {
        width: 2.25,
        color,
        type: idx > 0 ? 'dashed' : 'solid',
      },
      itemStyle: {
        color,
        borderColor: isDark ? '#0f172a' : '#ffffff',
        borderWidth: 1.5,
      },
      areaStyle:
        seriesKeys.length === 1
          ? {
              color: new graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: `${color}38` },
                { offset: 1, color: `${color}00` },
              ]),
            }
          : undefined,
    };
  });

  return {
    animationDuration: 280,
    animationDurationUpdate: 200,
    grid: {
      left: 52,
      right: 18,
      top: 18,
      bottom: enableZoom ? 54 : 30,
      containLabel: false,
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: tooltipBg,
      borderColor: tooltipBorder,
      borderWidth: 1,
      textStyle: {
        color: tooltipText,
        fontSize: 12,
        fontFamily: 'Manrope, system-ui, sans-serif',
      },
      axisPointer: {
        type: 'line',
        lineStyle: { color: axisText, width: 1, type: 'dashed' },
      },
      formatter: (items) => {
        if (!Array.isArray(items) || items.length === 0) return '';
        const header = `<div style="font-family:'Space Mono',monospace;font-weight:700;margin-bottom:4px;font-size:11px;opacity:0.8">${items[0].axisValue}</div>`;
        const rows = items
          .map((item) => {
            const key = seriesKeys[item.seriesIndex];
            const unit = metrics[key]?.unit ? ` ${metrics[key].unit}` : '';
            const valStr = typeof item.value === 'number' ? item.value.toFixed(1) : '—';
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:2px;">
              <span style="display:inline-flex;align-items:center;gap:6px;">
                <span style="display:inline-block;width:8px;height:8px;border-radius:999px;background:${item.color}"></span>
                ${item.seriesName}
              </span>
              <strong style="font-family:'Space Mono',monospace;">${valStr}${unit}</strong>
            </div>`;
          })
          .join('');
        return header + rows;
      },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      axisLine: { lineStyle: { color: splitLine } },
      axisTick: { show: false },
      axisLabel: {
        color: axisText,
        fontSize: 10.5,
        fontFamily: 'Space Mono, monospace',
        hideOverlap: true,
      },
    },
    yAxis: {
      type: 'value',
      min: Number(min.toFixed(2)),
      max: Number(max.toFixed(2)),
      splitNumber: 4,
      splitLine: { lineStyle: { color: splitLine, type: 'dashed' } },
      axisLabel: {
        color: axisText,
        fontSize: 10.5,
        fontFamily: 'Space Mono, monospace',
        formatter: (v) => Number(v).toFixed(1),
      },
    },
    dataZoom: enableZoom
      ? [
          {
            type: 'inside',
            start: 0,
            end: 100,
            zoomOnMouseWheel: 'shift',
            moveOnMouseMove: true,
          },
          {
            type: 'slider',
            height: 18,
            bottom: 6,
            borderColor: splitLine,
            backgroundColor: isDark ? 'rgba(30,41,59,0.5)' : '#f8fafc',
            fillerColor: isDark ? 'rgba(59,130,246,0.22)' : 'rgba(37,99,235,0.14)',
            handleStyle: { color: '#2563eb', borderColor: '#2563eb' },
            textStyle: { color: axisText, fontSize: 10, fontFamily: 'Space Mono, monospace' },
          },
        ]
      : [],
    series,
  };
}
