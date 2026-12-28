// src/components/ui/ReportTrendChart.jsx
// Biểu đồ xu hướng Báo cáo bằng Apache ECharts 6 (Bar + Line, Canvas, Dark/Light tự động)
import { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { buildReportTrendOption } from '@/lib/reportChartOption';

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

function readIsDark() {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export default function ReportTrendChart({ series = [] }) {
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
    if (!el || !series.length) return undefined;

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
  }, [series.length]);

  const option = useMemo(() => buildReportTrendOption(series, isDark), [series, isDark]);

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance || instance.isDisposed() || !series.length) return;
    instance.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option, series.length]);

  if (!series || series.length === 0) {
    return (
      <div className="py-14 text-center text-sm text-slate-400">
        Chưa có dữ liệu trong khoảng thời gian này
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-60 w-full select-none"
      aria-label="Biểu đồ diễn biến cảnh báo và chuyến hàng theo ngày"
    />
  );
}
