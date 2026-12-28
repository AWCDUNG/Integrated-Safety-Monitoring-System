import { describe, expect, it } from 'vitest';
import { normalizeSearchText, filterCommandItems } from '../src/lib/commandSearch';
import { buildGaugeOption } from '../src/lib/gaugeOption';

describe('UI Polish — Command Palette & ECharts Telemetry Gauge', () => {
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

  it('buildGaugeOption sinh đúng dải ngưỡng thuận/nghịch và xử lý giá trị trống', () => {
    const normal = buildGaugeOption({
      value: 36.5,
      min: 0,
      max: 60,
      unit: '°C',
      warnAt: 35,
      dangerAt: 40,
      status: 'warning',
      isDark: false,
    });
    expect(normal.series).toHaveLength(2);
    expect(normal.series[1].progress.show).toBe(true);
    expect(normal.series[1].progress.itemStyle.color).toBe('#f59e0b');
    expect(normal.series[0].axisLine.lineStyle.color).toHaveLength(3);

    const inverse = buildGaugeOption({
      value: 1.5,
      min: 0,
      max: 15,
      unit: '°C',
      warnAt: 5,
      dangerAt: 2,
      inverse: true,
      status: 'danger',
      isDark: true,
    });
    expect(inverse.series[0].axisLine.lineStyle.color[0][0]).toBeCloseTo(2 / 15, 4);
    expect(inverse.series[1].progress.itemStyle.color).toBe('#ef4444');

    const empty = buildGaugeOption({ value: null, min: 0, max: 100, unit: '%' });
    expect(empty.series[1].progress.show).toBe(false);
    expect(empty.series[1].detail.formatter()).toContain('—');
  });
});
