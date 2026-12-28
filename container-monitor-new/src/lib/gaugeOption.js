// src/lib/gaugeOption.js
// Hàm thuần tạo cấu hình Apache ECharts 6 cho đồng hồ đo công nghiệp bán nguyệt tối giản

const STATUS_COLOR = {
  ok: '#10b981',
  warning: '#f59e0b',
  danger: '#ef4444',
  neutral: '#94a3b8',
};

function clampRatio(val, min, max) {
  if (!Number.isFinite(val) || max <= min) return 0;
  return Math.min(1, Math.max(0, (val - min) / (max - min)));
}

export function buildGaugeOption({
  value = null,
  min = 0,
  max = 100,
  unit = '',
  decimals = 1,
  warnAt = null,
  dangerAt = null,
  status = 'neutral',
  isDark = false,
  inverse = false, // true khi giá trị THẤP mới nguy hiểm (ví dụ biên độ T - Td)
}) {
  const hasValue = typeof value === 'number' && Number.isFinite(value);
  const clamped = hasValue ? Math.min(max, Math.max(min, value)) : min;
  const activeColor = STATUS_COLOR[status] || STATUS_COLOR.neutral;

  const trackColor = isDark ? '#1c2638' : '#e8edf5';
  const valueColor = hasValue
    ? status === 'danger'
      ? '#ef4444'
      : status === 'warning'
      ? '#f59e0b'
      : isDark
      ? '#f8fafc'
      : '#0f172a'
    : isDark
    ? '#64748b'
    : '#94a3b8';
  const subColor = isDark ? '#94a3b8' : '#64748b';

  // Dải vạch tham chiếu ngưỡng mảnh ở vòng ngoài (nhẹ nhàng, không chói)
  const safeBand = isDark ? 'rgba(16, 185, 129, 0.35)' : 'rgba(16, 185, 129, 0.32)';
  const warnBand = isDark ? 'rgba(245, 158, 11, 0.45)' : 'rgba(245, 158, 11, 0.42)';
  const dangerBand = isDark ? 'rgba(239, 68, 68, 0.52)' : 'rgba(239, 68, 68, 0.48)';

  let thresholdBands = [[1, trackColor]];
  if (Number.isFinite(warnAt) && Number.isFinite(dangerAt) && max > min) {
    if (inverse) {
      const rDanger = clampRatio(dangerAt, min, max);
      const rWarn = Math.max(rDanger, clampRatio(warnAt, min, max));
      thresholdBands = [
        [rDanger, dangerBand],
        [rWarn, warnBand],
        [1, safeBand],
      ];
    } else {
      const rWarn = clampRatio(warnAt, min, max);
      const rDanger = Math.max(rWarn, clampRatio(dangerAt, min, max));
      thresholdBands = [
        [rWarn, safeBand],
        [rDanger, warnBand],
        [1, dangerBand],
      ];
    }
  }

  return {
    animationDuration: 450,
    animationEasingUpdate: 'cubicOut',
    series: [
      // Vòng tham chiếu ngưỡng mảnh ngoài cùng
      {
        type: 'gauge',
        startAngle: 205,
        endAngle: -25,
        min,
        max,
        radius: '96%',
        center: ['50%', '62%'],
        silent: true,
        axisLine: {
          roundCap: true,
          lineStyle: {
            width: 3,
            color: thresholdBands,
          },
        },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        detail: { show: false },
      },
      // Vòng tiến độ chính + số đọc trung tâm
      {
        type: 'gauge',
        startAngle: 205,
        endAngle: -25,
        min,
        max,
        radius: '86%',
        center: ['50%', '62%'],
        progress: {
          show: hasValue,
          roundCap: true,
          width: 10,
          itemStyle: { color: activeColor },
        },
        axisLine: {
          roundCap: true,
          lineStyle: {
            width: 10,
            color: [[1, trackColor]],
          },
        },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        title: { show: false },
        detail: {
          valueAnimation: hasValue,
          offsetCenter: [0, '-4%'],
          formatter: () => (hasValue ? `{val|${value.toFixed(decimals)}}\n{unit|${unit}}` : `{val|—}\n{unit|${unit}}`),
          rich: {
            val: {
              fontSize: 21,
              fontWeight: 700,
              fontFamily: '"Space Mono", ui-monospace, monospace',
              color: valueColor,
              lineHeight: 26,
            },
            unit: {
              fontSize: 11,
              fontWeight: 600,
              fontFamily: '"Manrope", system-ui, sans-serif',
              color: subColor,
              padding: [2, 0, 0, 0],
            },
          },
        },
        data: [{ value: clamped }],
      },
    ],
  };
}
