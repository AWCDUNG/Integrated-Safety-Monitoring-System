import { describe, expect, it } from 'vitest';
import { normalizeSearchText, filterCommandItems } from '../src/lib/commandSearch';
import { buildReportTrendOption } from '../src/lib/reportChartOption';

describe('UI Polish — Command Palette & Reports ECharts BI Chart', () => {
  it('normalizeSearchText & filterCommandItems tìm chính xác tiếng Việt có/không dấu', () => {
    expect(normalizeSearchText('Độ ẩm & Môi trường')).toBe('do am moi truong');

    const items = [
      { id: '1', label: 'Môi trường', group: 'Điều hướng', keywords: ['/environment'] },
      { id: '2', label: 'Khí gas', group: 'Điều hướng', keywords: ['LPG', 'CO'] },
      { id: '3', label: 'EEE01 — Container Hóa Chất', group: 'Phương tiện', subtitle: '30A-11536' },
    ];

    expect(filterCommandItems(items, 'moi truong').map((i) => i.id)).toEqual(['1']);
    expect(filterCommandItems(items, 'eee01 30a').map((i) => i.id)).toEqual(['3']);
    expect(filterCommandItems(items, 'lpg').map((i) => i.id)).toEqual(['2']);
  });

  it('buildReportTrendOption tách đúng cột Nguy hiểm/Cảnh báo và đường Chuyến xe', () => {
    const opt = buildReportTrendOption(
      [
        { date: '2026-12-27', alerts: 5, critical: 2, trips: 3 },
        { date: '2026-12-28', alerts: 1, critical: 1, trips: 4 },
      ],
      true
    );
    expect(opt.xAxis.data).toEqual(['12-27', '12-28']);
    expect(opt.series.map((s) => s.name)).toEqual(['Nguy hiểm', 'Cảnh báo', 'Chuyến xe']);
    expect(opt.series[0].data).toEqual([2, 1]);
    expect(opt.series[1].data).toEqual([3, 0]);
    expect(opt.series[2].data).toEqual([3, 4]);
  });
});
