// File: src/services/sampleTelemetry.js
// Sinh dữ liệu mẫu trên RAM theo từng deviceId (0 byte ghi vào MongoDB) cho các xe chưa gắn phần cứng thật.

const SAMPLE_PROFILES = {
  EEE02: {
    route: 'Hà Nội → Hưng Yên',
    lat: 20.9605,
    lng: 105.7474,
    speed: 46,
    temperatureIndoor: 25.4,
    humidity: 54.0,
    lpgGas: 115,
    coGas: 11,
    flameIntensity: 1,
    lightIntensity: 4,
    roll: 1.2,
    pitch: -0.7,
    bearingDeg: 115,
  },
  EEE03: {
    route: 'TP.HCM → Long An',
    lat: 10.7626,
    lng: 106.6602,
    speed: 55,
    temperatureIndoor: 31.6,
    humidity: 61.5,
    lpgGas: 195,
    coGas: 19,
    flameIntensity: 2,
    lightIntensity: 7,
    roll: -2.1,
    pitch: 1.5,
    bearingDeg: 220,
  },
  EEE04: {
    route: 'TP.HCM → Bình Dương',
    lat: 10.8231,
    lng: 106.6297,
    speed: 34,
    temperatureIndoor: 33.2,
    humidity: 51.0,
    lpgGas: 245,
    coGas: 25,
    flameIntensity: 0,
    lightIntensity: 12,
    roll: 4.5,
    pitch: -3.1,
    bearingDeg: 15,
  },
  EEE05: {
    route: 'Hà Nam → Ninh Bình',
    lat: 20.5635,
    lng: 105.5635,
    speed: 58,
    temperatureIndoor: 23.8,
    humidity: 58.0,
    lpgGas: 92,
    coGas: 8,
    flameIntensity: 0,
    lightIntensity: 2,
    roll: -1.1,
    pitch: 0.9,
    bearingDeg: 175,
  },
  EEE06: {
    route: 'Vĩnh Phúc → Phú Thọ',
    lat: 21.8561,
    lng: 105.0609,
    speed: 0,
    temperatureIndoor: 28.4,
    humidity: 63.0,
    lpgGas: 160,
    coGas: 15,
    flameIntensity: 3,
    lightIntensity: 9,
    roll: 0.4,
    pitch: -0.3,
    bearingDeg: 0,
  },
};

const FALLBACK_HUBS = [
  { lat: 16.0544, lng: 108.2022 }, // Đà Nẵng
  { lat: 20.8449, lng: 106.6881 }, // Hải Phòng
  { lat: 10.0452, lng: 105.7469 }, // Cần Thơ
  { lat: 18.6796, lng: 105.6813 }, // Nghệ An
  { lat: 13.7820, lng: 109.2197 }, // Bình Định
];

const round = (n, decimals = 1) => Number(n.toFixed(decimals));
const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

const hashDeviceId = (deviceId) => {
  let h = 0;
  const s = String(deviceId || '');
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
};

// Điểm sương (Magnus approximation) nhất quán với DHT/nhiệt-ẩm
const calcDewPoint = (tempC, humPct) => {
  const a = 17.27;
  const b = 237.7;
  const rh = clamp(humPct, 5, 100);
  const alpha = (a * tempC) / (b + tempC) + Math.log(rh / 100);
  return round((b * alpha) / (a - alpha), 1);
};

const resolveProfile = (deviceId) => {
  if (SAMPLE_PROFILES[deviceId]) return SAMPLE_PROFILES[deviceId];
  const h = hashDeviceId(deviceId);
  const hub = FALLBACK_HUBS[h % FALLBACK_HUBS.length];
  return {
    lat: hub.lat + ((h % 13) - 6) * 0.015,
    lng: hub.lng + (((h >> 3) % 13) - 6) * 0.015,
    speed: 32 + (h % 24),
    temperatureIndoor: 24.5 + (h % 8),
    humidity: 50 + (h % 12),
    lpgGas: 100 + (h % 130),
    coGas: 9 + (h % 16),
    flameIntensity: h % 4,
    lightIntensity: 3 + (h % 10),
    roll: round((((h % 7) - 3) * 0.7), 1),
    pitch: round(((((h >> 2) % 5) - 2) * 0.6), 1),
    bearingDeg: (h * 47) % 360,
  };
};

const buildSamplePoint = (deviceId, atMs) => {
  const profile = resolveProfile(deviceId);
  const seed = hashDeviceId(deviceId);
  const tMin = atMs / 60000;
  const wave = Math.sin(tMin * 0.35 + seed * 0.4);
  const waveSlow = Math.cos(tMin * 0.18 + seed * 0.7);

  // Giữ toàn bộ thông số mẫu trong vùng an toàn (không kích hoạt cảnh báo giả trộn với EEE01)
  const temperatureIndoor = round(clamp(profile.temperatureIndoor + wave * 0.6, 20, 34.4), 1);
  const humidity = round(clamp(profile.humidity + waveSlow * 1.8, 40, 64.2), 1);
  const dewPoint = calcDewPoint(temperatureIndoor, humidity);

  const lpg = round(clamp(profile.lpgGas + wave * 8, 50, 275), 0);
  const co = round(clamp(profile.coGas + waveSlow * 2, 4, 30), 0);

  const speed = profile.speed > 0
    ? round(clamp(profile.speed + wave * 4, 18, 58), 1)
    : 0;

  // Khi xe đang chạy, tạo cung di chuyển nhẹ theo hướng tuyến để lịch sử GPS có quỹ đạo mượt
  let lat = profile.lat;
  let lng = profile.lng;
  if (profile.speed > 0) {
    const rad = (profile.bearingDeg * Math.PI) / 180;
    const progress = (tMin % 24) - 12; // dao động tuyến tính/sin nhẹ ±0.012° (~1.3 km)
    const offset = progress * 0.0009 + waveSlow * 0.0004;
    lat = round(profile.lat + Math.cos(rad) * offset, 6);
    lng = round(profile.lng + Math.sin(rad) * offset, 6);
  }

  const roll = round(profile.roll + wave * 0.4, 2);
  const pitch = round(profile.pitch + waveSlow * 0.3, 2);
  const tiltAngle = round(Math.sqrt(roll * roll + pitch * pitch), 2);

  return {
    deviceId,
    isSimulated: true,
    source: 'sample',
    temperatureIndoor,
    humidity,
    dewPoint,
    lpgGas: lpg,
    mq2_ppm: lpg,
    mq2_alert: 'BINH_THUONG',
    coGas: co,
    mq7_ppm: co,
    mq7_danger: 'AN_TOAN',
    flameIntensity: profile.flameIntensity,
    flameDetected: false,
    fireRisk: 'THAP',
    lightIntensity: profile.lightIntensity,
    lightLeakDetected: false,
    roll,
    pitch,
    tiltAngle,
    shockDetected: false,
    vibration: false,
    motionStatus: 'ON_DINH',
    latitude: lat,
    longitude: lng,
    speed,
    isValid: true,
    timestamp: new Date(atMs),
  };
};

const getHardwareDeviceIds = () => {
  const raw = process.env.HARDWARE_DEVICE_IDS || 'EEE01';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
};

const isHardwareDevice = (deviceId) => getHardwareDeviceIds().has(deviceId);

const isSampleFallbackEnabled = () => process.env.DISABLE_SAMPLE_TELEMETRY !== 'true';

const buildSampleLatest = (deviceId, nowMs = Date.now()) => buildSamplePoint(deviceId, nowMs);

// Trả về danh sách sắp xếp timestamp giảm dần (giống MongoDB .sort({ timestamp: -1 }))
const buildSampleHistory = (deviceId, limit = 24, nowMs = Date.now()) => {
  const count = clamp(Number(limit) || 24, 1, 24);
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push(buildSamplePoint(deviceId, nowMs - i * 60000));
  }
  return rows;
};

module.exports = {
  SAMPLE_PROFILES,
  getHardwareDeviceIds,
  isHardwareDevice,
  isSampleFallbackEnabled,
  buildSampleLatest,
  buildSampleHistory,
};
