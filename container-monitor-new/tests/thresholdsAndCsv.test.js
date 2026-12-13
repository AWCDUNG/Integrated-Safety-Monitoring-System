import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  METRICS,
  DEFAULTS,
  loadThresholds,
  saveThresholds,
  resetThresholds,
  worse,
  fromDeviceAlert,
  getVehicleAlertInfo,
} from '../src/lib/thresholds.js';
import { downloadCsvFile } from '../src/lib/csv.js';

describe('thresholds.js — Ngưỡng cảnh báo & đánh giá trạng thái xe', () => {
  const storage = new Map();
  const dispatchedEvents = [];

  beforeEach(() => {
    storage.clear();
    dispatchedEvents.length = 0;

    vi.stubGlobal('localStorage', {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    });
    vi.stubGlobal('window', {
      dispatchEvent: (ev) => dispatchedEvents.push(ev?.type || 'unknown'),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('DEFAULTS khớp toàn bộ 11 chỉ số METRICS và fallback an toàn khi JSON localStorage hỏng', () => {
    expect(METRICS).toHaveLength(11);
    expect(loadThresholds()).toEqual(DEFAULTS);

    storage.set('sensor-thresholds', '{invalid-json');
    expect(loadThresholds()).toEqual(DEFAULTS);
  });

  it('saveThresholds & resetThresholds lưu đúng vào localStorage và phát event đồng bộ', () => {
    const custom = { ...DEFAULTS, temperatureIndoor: { warning: 32, danger: 38, enabled: true } };
    saveThresholds(custom);
    expect(loadThresholds().temperatureIndoor.warning).toBe(32);
    expect(dispatchedEvents).toContain('sensor-thresholds-change');

    resetThresholds();
    expect(loadThresholds().temperatureIndoor.warning).toBe(DEFAULTS.temperatureIndoor.warning);
  });

  it('fromDeviceAlert & worse so sánh đúng mức độ nghiêm trọng', () => {
    expect(fromDeviceAlert('NGUY_HIEM')).toBe('danger');
    expect(fromDeviceAlert('CANH_BAO')).toBe('warning');
    expect(fromDeviceAlert('BINH_THUONG')).toBe('ok');

    expect(worse('ok', 'warning')).toBe('warning');
    expect(worse('warning', 'danger')).toBe('danger');
    expect(worse('danger', 'ok')).toBe('danger');
  });

  it('getVehicleAlertInfo phân loại chính xác unknown / ok / warning / danger', () => {
    expect(getVehicleAlertInfo(null)).toEqual({ level: 'unknown', warnings: [] });

    expect(
      getVehicleAlertInfo({
        temperatureIndoor: 26,
        speed: 45,
        tiltAngle: 2,
        mq2_alert: 'BINH_THUONG',
        mq7_danger: 'AN_TOAN',
      })
    ).toEqual({ level: 'ok', warnings: [] });

    const warningRes = getVehicleAlertInfo({
      mq2_alert: 'CANH_BAO',
      lightLeakDetected: true,
      speed: 88,
      temperatureIndoor: 42,
    });
    expect(warningRes.level).toBe('warning');
    expect(warningRes.warnings).toContain('Cảnh báo LPG');
    expect(warningRes.warnings).toContain('Rò sáng (Mở cửa)');
    expect(warningRes.warnings).toContain('Quá tốc độ');
    expect(warningRes.warnings).toContain('Nhiệt độ cao');

    const dangerRes = getVehicleAlertInfo({
      flameDetected: true,
      shockDetected: true,
      mq7_danger: 'NGUY_HIEM',
      tiltAngle: 35,
    });
    expect(dangerRes.level).toBe('danger');
    expect(dangerRes.warnings).toEqual(
      expect.arrayContaining(['Phát hiện Lửa', 'Va đập mạnh', 'Khí CO (Nguy hiểm)', 'Lật xe'])
    );
  });
});

describe('csv.js — Xuất CSV chuẩn UTF-8 BOM cho Excel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Thêm UTF-8 BOM (\\uFEFF) và giải phóng Blob URL sau khi click tải xuống', () => {
    let capturedParts = null;
    let revokedUrl = null;
    const fakeAnchor = { href: '', download: '', click: vi.fn(), remove: vi.fn() };

    class FakeBlob {
      constructor(parts, opts) {
        capturedParts = parts;
        this.type = opts?.type;
      }
    }

    vi.stubGlobal('Blob', FakeBlob);
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:mock-url',
      revokeObjectURL: (u) => { revokedUrl = u; },
    });
    vi.stubGlobal('document', {
      createElement: () => fakeAnchor,
      body: { appendChild: vi.fn() },
    });

    downloadCsvFile('bao-cao.csv', ['Mã xe,Nhiệt độ', 'CONT-01,28']);
    expect(capturedParts[0].startsWith('\uFEFF')).toBe(true);
    expect(capturedParts[0]).toContain('Mã xe,Nhiệt độ\r\nCONT-01,28');
    expect(fakeAnchor.download).toBe('bao-cao.csv');
    expect(fakeAnchor.click).toHaveBeenCalledTimes(1);
    expect(fakeAnchor.remove).toHaveBeenCalledTimes(1);
    expect(revokedUrl).toBe('blob:mock-url');
  });
});
