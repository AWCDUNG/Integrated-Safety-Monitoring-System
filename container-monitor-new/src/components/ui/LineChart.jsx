// src/components/ui/LineChart.jsx
// Biểu đồ dao động cảm biến nâng cấp bằng Apache ECharts 6 (Canvas 60fps, tree-shaken)
// Hỗ trợ crosshair mượt, zoom/kéo khung giờ (DataZoom) & tự thích ứng Light/Dark mode.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { LineChart as EChartsLine } from 'echarts/charts';
import { GridComponent, TooltipComponent, DataZoomComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { buildLineChartOption } from '@/lib/chartOption';

echarts.use([EChartsLine, GridComponent, TooltipComponent, DataZoomComponent, CanvasRenderer]);

function readIsDark() {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

const LineChart = ({ points = [], seriesKeys = [], metrics = {}, timeStr, clampMin = false }) => {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const [isDark, setIsDark] = useState(readIsDark);

  const hasEnoughPoints = useMemo(() => {
    if (points.length < 2) return false;
    return points.some((p) =>
      seriesKeys.some((k) => typeof p?.[k] === 'number' && Number.isFinite(p[k]))
    );
  }, [points, seriesKeys]);

  // Theo dõi bật/tắt Dark Mode ở <html class="dark">
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
    const obs = new MutationObserver(() => setIsDark(readIsDark()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Khởi tạo instance ECharts Canvas + ResizeObserver mượt khi thu gọn sidebar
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
    () => buildLineChartOption({ points, seriesKeys, metrics, timeStr, clampMin, isDark }),
    [points, seriesKeys, metrics, timeStr, clampMin, isDark]
  );

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance || instance.isDisposed()) return;
    instance.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option]);

  return (
    <div className="relative">
      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-2">
        <div
          ref={containerRef}
          className="w-full h-[265px] sm:h-[280px] select-none"
          aria-label="Biểu đồ biến thiên cảm biến thời gian thực"
        />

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

      {points.length >= 6 && (
        <div className="mt-1.5 flex items-center justify-end px-1 text-[11px] text-slate-400">
          <span>Kéo thanh trượt dưới hoặc giữ Shift + cuộn chuột để phóng to khung giờ</span>
        </div>
      )}
    </div>
  );
};

export default LineChart;
