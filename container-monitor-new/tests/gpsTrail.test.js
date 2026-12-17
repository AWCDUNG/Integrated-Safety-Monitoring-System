import { describe, it, expect } from 'vitest';
import {
  isValidGpsCoord,
  buildTrailPoints,
  appendLiveTrailPoint,
  computeTrailStats,
  getTrailWindowFromIso,
} from '../src/lib/gpsTrail.js';

describe('gpsTrail.js — Xử lý vệt di chuyển & thống kê hành trình GPS', () => {
  it('Lọc tọa độ hợp lệ, bỏ qua gói tin mất sóng (isValid: false) hoặc (0,0)', () => {
    expect(isValidGpsCoord(0, 0)).toBe(false);
    expect(isValidGpsCoord(10.76, 106.66)).toBe(true);

    const rows = [
      { latitude: 0, longitude: 0, speed: 0, isValid: true, timestamp: '2026-12-18T01:00:00Z' },
      { latitude: 10.76, longitude: 106.66, speed: 30, isValid: false, timestamp: '2026-12-18T01:01:00Z' },
      { latitude: 10.76, longitude: 106.66, speed: 32, isValid: true, timestamp: '2026-12-18T01:02:00Z' },
      // Nhiễu đứng yên < 12m → bị gộp
      { latitude: 10.76002, longitude: 106.66002, speed: 0, isValid: true, timestamp: '2026-12-18T01:02:10Z' },
      // Di chuyển thật ~1.1km
      { latitude: 10.77, longitude: 106.66, speed: 42, isValid: true, timestamp: '2026-12-18T01:04:00Z' },
    ];

    const pts = buildTrailPoints(rows);
    expect(pts).toHaveLength(2);
    expect(pts[0].lat).toBe(10.76);
    expect(pts[1].lat).toBe(10.77);

    const stats = computeTrailStats(pts);
    expect(stats.totalKm).toBeGreaterThan(1.0);
    expect(stats.totalKm).toBeLessThan(1.3);
    expect(stats.maxSpeedKmH).toBe(42);
    expect(stats.avgSpeedKmH).toBe(37);
    expect(stats.durationMin).toBe(2);
    expect(stats.startPoint?.lat).toBe(10.76);
    expect(stats.endPoint?.lat).toBe(10.77);
  });

  it('appendLiveTrailPoint chỉ nối điểm mới khi di chuyển >= 12m và giữ nguyên khi đứng yên', () => {
    const p1 = { lat: 10.76, lng: 106.66, speed: 0, ts: 1000 };
    const unchanged = appendLiveTrailPoint([p1], {
      latitude: 10.76001,
      longitude: 106.66001,
      speed: 0,
      isValid: true,
      timestamp: 11000,
    });
    expect(unchanged).toHaveLength(1);

    const moved = appendLiveTrailPoint(unchanged, {
      latitude: 10.762,
      longitude: 106.662,
      speed: 36,
      isValid: true,
      timestamp: 21000,
    });
    expect(moved).toHaveLength(2);
    expect(moved[1].speed).toBe(36);
  });

  it('getTrailWindowFromIso tính đúng mốc thời gian bộ lọc chuyến đi', () => {
    const now = new Date('2026-12-18T10:30:00.000Z').getTime();
    expect(getTrailWindowFromIso('30m', now)).toBe('2026-12-18T10:00:00.000Z');
    expect(getTrailWindowFromIso('1h', now)).toBe('2026-12-18T09:30:00.000Z');
    expect(getTrailWindowFromIso('all', now)).toBeNull();
  });
});
