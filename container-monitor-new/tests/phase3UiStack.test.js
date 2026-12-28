import { describe, it, expect } from 'vitest';
import { constructTable } from '@tanstack/react-table';
import { reactReactivity } from '../node_modules/@tanstack/react-table/dist/reactivity.js';
import { buildLineChartOption } from '../src/lib/chartOption.js';
import { DATA_TABLE_FEATURES } from '../src/lib/tableFeatures.js';

describe('Phase 3 UI Stack — Apache ECharts 6 & TanStack Table v9', () => {
  it('buildLineChartOption cấu hình đúng gradient đơn tuyến, nét đứt đa tuyến và tự bật dataZoom khi >= 6 mẫu', () => {
    const metrics = {
      temp: { label: 'Nhiệt độ', unit: '°C', color: '#ef4444' },
      dew: { label: 'Điểm sương', unit: '°C', color: '#0d9488' },
    };
    const shortPts = [
      { t: 1000, temp: 26, dew: 18 },
      { t: 2000, temp: 28, dew: 19 },
    ];

    const optShort = buildLineChartOption({
      points: shortPts,
      seriesKeys: ['temp'],
      metrics,
      timeStr: (t) => `t${t}`,
      clampMin: true,
      isDark: false,
    });
    expect(optShort.series).toHaveLength(1);
    expect(optShort.series[0].areaStyle).toBeDefined();
    expect(optShort.dataZoom).toHaveLength(0);
    expect(optShort.yAxis.min).toBeGreaterThanOrEqual(0);

    const longPts = Array.from({ length: 8 }, (_, i) => ({
      t: (i + 1) * 1000,
      temp: 25 + i,
      dew: 17 + i * 0.5,
    }));
    const optMulti = buildLineChartOption({
      points: longPts,
      seriesKeys: ['temp', 'dew'],
      metrics,
      timeStr: (t) => `t${t}`,
      isDark: true,
    });
    expect(optMulti.series).toHaveLength(2);
    expect(optMulti.series[0].areaStyle).toBeUndefined();
    expect(optMulti.series[1].lineStyle.type).toBe('dashed');
    expect(optMulti.dataZoom).toHaveLength(2);
    expect(optMulti.tooltip.backgroundColor).toContain('15,23,42');
  });

  it('DATA_TABLE_FEATURES (TanStack Table v9) sắp xếp cột và phân trang chính xác', () => {
    const rowsData = [
      { _id: '3', code: 'EEE03', status: 'maintenance' },
      { _id: '1', code: 'EEE01', status: 'active' },
      { _id: '4', code: 'EEE04', status: 'active' },
      { _id: '2', code: 'EEE02', status: 'inactive' },
    ];

    const table = constructTable({
      features: {
        coreReactivityFeature: reactReactivity(),
        ...DATA_TABLE_FEATURES,
      },
      data: rowsData,
      columns: [
        { accessorKey: 'code', header: 'Mã xe' },
        { accessorKey: 'status', header: 'Trạng thái' },
      ],
      initialState: {
        sorting: [{ id: 'code', desc: false }],
        pagination: { pageIndex: 0, pageSize: 2 },
      },
    });

    expect(table.getPageCount()).toBe(2);
    expect(table.getRowModel().rows.map((r) => r.original.code)).toEqual(['EEE01', 'EEE02']);

    table.nextPage();
    expect(table.getRowModel().rows.map((r) => r.original.code)).toEqual(['EEE03', 'EEE04']);
  });
});
