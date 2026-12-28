// src/lib/reportChartOption.js
// Hàm thuần tạo cấu hình Apache ECharts 6 Stacked Bar + Line cho trang Báo cáo vận hành

export function buildReportTrendOption(series = [], isDark = false) {
  const dates = series.map((d) => String(d.date || '').slice(5));
  const criticalData = series.map((d) => Number(d.critical || 0));
  const warningData = series.map((d) => Math.max(0, Number(d.alerts || 0) - Number(d.critical || 0)));
  const tripsData = series.map((d) => Number(d.trips || 0));

  const gridLine = isDark ? 'rgba(148, 163, 184, 0.14)' : '#e2e8f0';
  const labelColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipBg = isDark ? 'rgba(17, 24, 39, 0.96)' : 'rgba(255, 255, 255, 0.97)';
  const tooltipBorder = isDark ? '#334155' : '#e2e8f0';
  const tooltipText = isDark ? '#f8fafc' : '#0f172a';

  return {
    animationDuration: 360,
    grid: {
      top: 18,
      right: 16,
      bottom: 28,
      left: 36,
      containLabel: false,
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'shadow',
        shadowStyle: {
          color: isDark ? 'rgba(59, 130, 246, 0.08)' : 'rgba(37, 99, 235, 0.06)',
        },
      },
      backgroundColor: tooltipBg,
      borderColor: tooltipBorder,
      borderWidth: 1,
      textStyle: {
        color: tooltipText,
        fontSize: 12,
        fontFamily: '"Manrope", system-ui, sans-serif',
      },
      formatter: (params) => {
        if (!Array.isArray(params) || !params.length) return '';
        const idx = params[0].dataIndex;
        const fullDate = series[idx]?.date || params[0].axisValue;
        const lines = params.map(
          (p) =>
            `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:3px;">
              <span style="display:inline-flex;align-items:center;gap:6px;">
                <span style="width:8px;height:8px;border-radius:99px;background:${p.color};display:inline-block;"></span>
                ${p.seriesName}
              </span>
              <strong style="font-family:'Space Mono',monospace;">${p.value}</strong>
            </div>`
        );
        return `<div style="font-weight:700;margin-bottom:4px;font-family:'Space Mono',monospace;font-size:11px;">${fullDate}</div>${lines.join('')}`;
      },
    },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: gridLine } },
      axisTick: { show: false },
      axisLabel: {
        color: labelColor,
        fontSize: 10.5,
        fontFamily: '"Space Mono", monospace',
      },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: gridLine, type: 'dashed' } },
      axisLabel: {
        color: labelColor,
        fontSize: 10.5,
        fontFamily: '"Space Mono", monospace',
      },
    },
    series: [
      {
        name: 'Nguy hiểm',
        type: 'bar',
        stack: 'alerts',
        barMaxWidth: 22,
        itemStyle: { color: '#ef4444', borderRadius: [0, 0, 3, 3] },
        data: criticalData,
      },
      {
        name: 'Cảnh báo',
        type: 'bar',
        stack: 'alerts',
        barMaxWidth: 22,
        itemStyle: { color: '#f59e0b', borderRadius: [4, 4, 0, 0] },
        data: warningData,
      },
      {
        name: 'Chuyến xe',
        type: 'line',
        smooth: 0.25,
        symbol: 'circle',
        symbolSize: 6,
        itemStyle: { color: '#2563eb', borderColor: isDark ? '#111827' : '#ffffff', borderWidth: 1.5 },
        lineStyle: { width: 2, color: '#2563eb' },
        data: tripsData,
      },
    ],
  };
}
