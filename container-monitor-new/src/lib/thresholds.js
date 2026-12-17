// Ngưỡng cảnh báo cho từng chỉ số — lưu trên trình duyệt (không đổi API máy chủ)
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'sensor-thresholds';
const EVENT = 'sensor-thresholds-change';

export const METRICS = [
  { key: 'temperatureIndoor', label: 'Nhiệt độ trong', unit: '°C', group: 'Môi trường', warning: 35, danger: 40 },
  { key: 'humidity', label: 'Độ ẩm', unit: '%', group: 'Môi trường', warning: 65, danger: 80 },
  { key: 'dewPoint', label: 'Điểm sương', unit: '°C', group: 'Môi trường', warning: 24, danger: 28 },
  { key: 'lpgGas', label: 'LPG Gas', unit: 'ppm', group: 'Khí gas', warning: 300, danger: 1000 },
  { key: 'mq2_ppm', label: 'MQ2 PPM', unit: 'ppm', group: 'Khí gas', warning: 300, danger: 1000 },
  { key: 'coGas', label: 'CO Gas', unit: 'ppm', group: 'Khí gas', warning: 35, danger: 100 },
  { key: 'mq7_ppm', label: 'MQ7 PPM', unit: 'ppm', group: 'Khí gas', warning: 35, danger: 100 },
  { key: 'speed', label: 'Tốc độ', unit: 'km/h', group: 'Chuyển động', warning: 60, danger: 80 },
  { key: 'tiltAngle', label: 'Góc nghiêng', unit: '°', group: 'Chuyển động', warning: 15, danger: 30 },
  { key: 'flameIntensity', label: 'Cường độ lửa', unit: '', group: 'An ninh', warning: 30, danger: 60 },
  { key: 'lightIntensity', label: 'Cường độ sáng', unit: '', group: 'An ninh', warning: 50, danger: 200 },
];

export const DEFAULTS = Object.fromEntries(METRICS.map((m) => [m.key, { warning: m.warning, danger: m.danger, enabled: true }]));

export function loadThresholds() {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return Object.fromEntries(METRICS.map((m) => [m.key, { ...DEFAULTS[m.key], ...(saved[m.key] || {}) }]));
  } catch {
    return DEFAULTS;
  }
}

export function saveThresholds(values) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  window.dispatchEvent(new Event(EVENT));
}

export function resetThresholds() {
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(EVENT));
}

export function useThresholds() {
  const [values, setValues] = useState(() => loadThresholds());
  useEffect(() => {
    const sync = () => setValues(loadThresholds());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Trả về 'ok' | 'warning' | 'danger' | 'neutral' theo ngưỡng
  const statusOf = (key, value) => {
    const t = values[key];
    if (value === null || value === undefined || Number.isNaN(Number(value))) return 'neutral';
    if (!t || !t.enabled) return 'neutral';
    if (Number(value) >= Number(t.danger)) return 'danger';
    if (Number(value) >= Number(t.warning)) return 'warning';
    return 'ok';
  };

  const hint = (key) => {
    const t = values[key];
    const m = METRICS.find((x) => x.key === key);
    if (!t || !t.enabled) return 'Chưa bật ngưỡng';
    return `Ngưỡng: ⚠ ${t.warning} · ⛔ ${t.danger}${m?.unit ? ' ' + m.unit : ''}`;
  };

  return { values, statusOf, hint };
}

// Chọn mức nghiêm trọng hơn giữa hai trạng thái
const RANK = { neutral: 0, ok: 1, warning: 2, danger: 3 };
export const worse = (a, b) => (RANK[a] >= RANK[b] ? a : b);
export const fromDeviceAlert = (v) => (v === 'NGUY_HIEM' ? 'danger' : v === 'CANH_BAO' ? 'warning' : 'ok');

// Hàm đánh giá tổng hợp thống nhất cho DashboardPage, DashboardMap, VehicleStrip và CommandCenter
export function getVehicleAlertInfo(data, thresholds = loadThresholds()) {
  if (!data) return { level: 'unknown', warnings: [] };
  const t = thresholds || DEFAULTS;

  const isEnabled = (key) => t[key]?.enabled !== false;
  const valNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  const lpgVal = valNum(data.mq2_ppm) ?? valNum(data.lpgGas);
  const coVal = valNum(data.mq7_ppm) ?? valNum(data.coGas);
  const tiltWarn = t.tiltAngle?.warning ?? 15;
  const tiltCrit = t.tiltAngle?.danger ?? 30;
  const lpgWarn = isEnabled('lpgGas') ? (t.lpgGas?.warning ?? 300) : Infinity;
  const lpgCrit = isEnabled('lpgGas') ? (t.lpgGas?.danger ?? 1000) : Infinity;
  const coWarn = isEnabled('coGas') ? (t.coGas?.warning ?? 35) : Infinity;
  const coCrit = isEnabled('coGas') ? (t.coGas?.danger ?? 100) : Infinity;
  const speedLimit = isEnabled('speed') ? (t.speed?.danger ?? 80) : Infinity;
  const tempLimit = isEnabled('temperatureIndoor') ? (t.temperatureIndoor?.danger ?? 40) : Infinity;

  const dangers = [];
  if (data.flameDetected || data.fireRisk === 'CAO') dangers.push('Phát hiện Lửa');
  if (data.shockDetected) dangers.push('Va đập mạnh');
  if (data.mq2_alert === 'NGUY_HIEM' || (lpgVal !== null && lpgVal >= lpgCrit)) dangers.push('Rò rỉ LPG (Nguy hiểm)');
  if (data.mq7_danger === 'NGUY_HIEM' || (coVal !== null && coVal >= coCrit)) dangers.push('Khí CO (Nguy hiểm)');
  if (isEnabled('tiltAngle') && typeof data.tiltAngle === 'number' && data.tiltAngle > tiltCrit) dangers.push('Lật xe');
  if (dangers.length > 0) return { level: 'danger', warnings: dangers };

  const warnings = [];
  if (data.mq2_alert === 'CANH_BAO' || (lpgVal !== null && lpgVal >= lpgWarn)) warnings.push('Cảnh báo LPG');
  if (data.mq7_danger === 'CANH_BAO' || (coVal !== null && coVal >= coWarn)) warnings.push('Cảnh báo CO');
  if (data.lightLeakDetected) warnings.push('Rò sáng (Mở cửa)');
  if (data.vibration) warnings.push('Rung lắc');
  if (isEnabled('tiltAngle') && typeof data.tiltAngle === 'number' && data.tiltAngle > tiltWarn) warnings.push('Nghiêng xe');
  if (typeof data.speed === 'number' && data.speed > speedLimit) warnings.push('Quá tốc độ');
  if (typeof data.temperatureIndoor === 'number' && data.temperatureIndoor > tempLimit) warnings.push('Nhiệt độ cao');
  if (warnings.length > 0) return { level: 'warning', warnings };

  return { level: 'ok', warnings: [] };
}
