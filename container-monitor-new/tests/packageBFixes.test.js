import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { toLocalDateInput } from '../src/lib/date.js';
import { getVehicleAlertInfo, DEFAULTS, saveThresholds } from '../src/lib/thresholds.js';
import { onResetPersistentState, resetPersistentState, usePersistentState } from '../src/hooks/usePersistentState.js';
import { isSampleTelemetry } from '../src/lib/telemetry.js';

describe('Package B Fixes — Date TZ, Dynamic Thresholds & State Reset Hooks', () => {
  const storage = new Map();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    });
    vi.stubGlobal('window', {
      dispatchEvent: () => {},
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('toLocalDateInput định dạng đúng ngày theo múi giờ địa phương và xử lý đầu vào rỗng', () => {
    expect(toLocalDateInput('')).toBe('');
    expect(toLocalDateInput(null)).toBe('');
    expect(toLocalDateInput('invalid-date')).toBe('');

    const d = new Date(2026, 11, 17, 1, 30, 0); // 17/12/2026 01:30 giờ local
    expect(toLocalDateInput(d)).toBe('2026-12-17');
  });

  it('getVehicleAlertInfo đọc ngưỡng tùy chỉnh từ SettingsPage (localStorage)', () => {
    const sample = { temperatureIndoor: 33, speed: 55, lpgGas: 120, coGas: 10, tiltAngle: 5 };
    // Với ngưỡng mặc định (>40°C), 33°C là ok
    expect(getVehicleAlertInfo(sample).level).toBe('ok');

    // Khi Admin hạ ngưỡng nhiệt độ danger xuống 30°C
    saveThresholds({
      ...DEFAULTS,
      temperatureIndoor: { warning: 28, danger: 30, enabled: true },
    });
    const customRes = getVehicleAlertInfo(sample);
    expect(customRes.level).toBe('warning');
    expect(customRes.warnings).toContain('Nhiệt độ cao');
  });

  it('resetPersistentState gọi hook dọn sạch cache phụ thuộc như hydratedDevices', () => {
    const spy = vi.fn();
    const unsub = onResetPersistentState(spy);
    resetPersistentState();
    expect(spy).toHaveBeenCalledTimes(1);
    unsub();
    expect(typeof usePersistentState).toBe('function');
  });

  it('isSampleTelemetry phân biệt đúng dữ liệu mẫu trên RAM với dữ liệu mạch thật', () => {
    expect(isSampleTelemetry(null)).toBe(false);
    expect(isSampleTelemetry({ deviceId: 'EEE01', source: 'direct', isSimulated: false })).toBe(false);
    expect(isSampleTelemetry({ deviceId: 'EEE02', isSimulated: true, source: 'sample' })).toBe(true);
    expect(isSampleTelemetry({ deviceId: 'EEE03', source: 'sample' })).toBe(true);
  });
});
