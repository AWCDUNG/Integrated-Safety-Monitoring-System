// src/components/ui/TelemetryGauge.jsx
// Đồng hồ đo bán nguyệt Apache ECharts 6 (Canvas, tree-shaken, tự đồng bộ Dark/Light Mode)
import { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { GaugeChart } from 'echarts/charts';
import { CanvasRenderer } from 'echarts/renderers';
import { buildGaugeOption } from '@/lib/gaugeOption';

echarts.use([GaugeChart, CanvasRenderer]);

function readIsDark() {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export default function TelemetryGauge({
  value = null,
  min = 0,
  max = 100,
  unit = '',
  decimals = 1,
  warnAt = null,
  dangerAt = null,
  status = 'neutral',
  inverse = false,
  height = 136,
  ariaLabel = 'Đồng hồ đo cảm biến',
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const [isDark, setIsDark] = useState(readIsDark);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
    const obs = new MutationObserver(() => setIsDark(readIsDark()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const instance = echarts.init(el, undefined, { renderer: 'canvas' });
    chartRef.current = instance;

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (!instance.isDisposed()) instance.resize();
      });
      ro.observe(el);
    }

    return () => {
      ro?.disconnect();
      if (!instance.isDisposed()) instance.dispose();
      chartRef.current = null;
    };
  }, []);

  const option = useMemo(
    () =>
      buildGaugeOption({
        value,
        min,
        max,
        unit,
        decimals,
        warnAt,
        dangerAt,
        status,
        isDark,
        inverse,
      }),
    [value, min, max, unit, decimals, warnAt, dangerAt, status, isDark, inverse]
  );

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance || instance.isDisposed()) return;
    instance.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="w-full select-none"
      aria-label={ariaLabel}
    />
  );
}
