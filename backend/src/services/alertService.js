// File: src/services/alertService.js
// Tự động phát hiện vi phạm ngưỡng từ dữ liệu IoT, chống spam qua Redis cooldown 60s
const Alert = require('../models/alert');
const Container = require('../models/container');
const { redisGet, redisSet, isReady } = require('../config/redis');
const { recordAlertTriggered } = require('./metrics');

const COOLDOWN_SEC = 60;
const SEVERITY_RANK = { warning: 1, critical: 2 };

// Fallback cooldown khi Redis chưa kết nối
const memCooldown = new Map();

const numStr = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '--');

const RULES = [
  {
    type: 'flame',
    evaluate: (d) =>
      d.flameDetected || d.fireRisk === 'CAO'
        ? {
            severity: 'critical',
            value: typeof d.flameIntensity === 'number' ? d.flameIntensity : null,
            unit: '%',
            title: 'Phát hiện lửa / nguy cơ cháy',
            message: `Cảm biến lửa kích hoạt (cường độ ${numStr(d.flameIntensity, 0)}%, mức rủi ro ${d.fireRisk || 'CAO'}).`,
          }
        : null,
  },
  {
    type: 'shock',
    evaluate: (d) =>
      d.shockDetected
        ? {
            severity: 'critical',
            value: typeof d.tiltAngle === 'number' ? d.tiltAngle : null,
            unit: '°',
            title: 'Phát hiện va đập mạnh',
            message: `Cảm biến MPU6050 ghi nhận rung chấn/va đập (góc nghiêng ${numStr(d.tiltAngle)}°).`,
          }
        : null,
  },
  {
    type: 'gas_lpg',
    evaluate: (d) => {
      if (d.mq2_alert !== 'NGUY_HIEM' && d.mq2_alert !== 'CANH_BAO') return null;
      const ppm = typeof d.mq2_ppm === 'number' ? d.mq2_ppm : d.lpgGas;
      return {
        severity: d.mq2_alert === 'NGUY_HIEM' ? 'critical' : 'warning',
        value: typeof ppm === 'number' ? ppm : null,
        unit: 'ppm',
        title: d.mq2_alert === 'NGUY_HIEM' ? 'Rò rỉ khí LPG mức nguy hiểm' : 'Cảnh báo nồng độ khí LPG',
        message: `Cảm biến MQ-2 báo ${d.mq2_alert} (${numStr(ppm, 0)} ppm).`,
      };
    },
  },
  {
    type: 'gas_co',
    evaluate: (d) => {
      if (d.mq7_danger !== 'NGUY_HIEM' && d.mq7_danger !== 'CANH_BAO') return null;
      const ppm = typeof d.mq7_ppm === 'number' ? d.mq7_ppm : d.coGas;
      return {
        severity: d.mq7_danger === 'NGUY_HIEM' ? 'critical' : 'warning',
        value: typeof ppm === 'number' ? ppm : null,
        unit: 'ppm',
        title: d.mq7_danger === 'NGUY_HIEM' ? 'Khí độc CO mức nguy hiểm' : 'Cảnh báo nồng độ khí CO',
        message: `Cảm biến MQ-7 báo ${d.mq7_danger} (${numStr(ppm, 0)} ppm).`,
      };
    },
  },
  {
    type: 'light_leak',
    evaluate: (d) =>
      d.lightLeakDetected
        ? {
            severity: 'warning',
            value: typeof d.lightIntensity === 'number' ? d.lightIntensity : null,
            unit: '%',
            title: 'Phát hiện rò sáng (nghi mở cửa)',
            message: `Phát hiện ánh sáng lọt vào thùng hàng (cường độ ${numStr(d.lightIntensity, 0)}%).`,
          }
        : null,
  },
  {
    type: 'tilt',
    evaluate: (d) => {
      if (typeof d.tiltAngle !== 'number' || d.tiltAngle <= 15) return null;
      const critical = d.tiltAngle > 30;
      return {
        severity: critical ? 'critical' : 'warning',
        value: d.tiltAngle,
        unit: '°',
        title: critical ? 'Góc nghiêng nguy hiểm (nguy cơ lật xe)' : 'Xe nghiêng vượt ngưỡng an toàn',
        message: `Góc nghiêng hiện tại ${numStr(d.tiltAngle)}° (Roll ${numStr(d.roll)}°, Pitch ${numStr(d.pitch)}°).`,
      };
    },
  },
  {
    type: 'temperature',
    evaluate: (d) =>
      typeof d.temperatureIndoor === 'number' && d.temperatureIndoor > 40
        ? {
            severity: 'warning',
            value: d.temperatureIndoor,
            unit: '°C',
            title: 'Nhiệt độ trong container cao',
            message: `Nhiệt độ đo được ${numStr(d.temperatureIndoor)}°C vượt ngưỡng an toàn 40°C.`,
          }
        : null,
  },
  {
    type: 'speed',
    evaluate: (d) =>
      typeof d.speed === 'number' && d.speed > 80
        ? {
            severity: 'warning',
            value: d.speed,
            unit: 'km/h',
            title: 'Xe vượt tốc độ cho phép',
            message: `Tốc độ GPS ghi nhận ${numStr(d.speed)} km/h (vượt 80 km/h).`,
          }
        : null,
  },
];

async function shouldCreateAlert(deviceId, type, severity) {
  const key = `alert:cd:${deviceId}:${type}`;
  const now = Date.now();
  let prevSeverity = null;

  if (isReady()) {
    prevSeverity = await redisGet(key);
  } else {
    const entry = memCooldown.get(key);
    if (entry && entry.expiresAt > now) prevSeverity = entry.severity;
  }

  // Bỏ qua nếu đang trong thời gian cooldown cùng mức hoặc thấp hơn mức đã báo
  if (prevSeverity && (SEVERITY_RANK[prevSeverity] || 0) >= (SEVERITY_RANK[severity] || 0)) {
    return false;
  }

  if (isReady()) {
    await redisSet(key, severity, COOLDOWN_SEC);
  }
  memCooldown.set(key, { severity, expiresAt: now + COOLDOWN_SEC * 1000 });
  return true;
}

async function evaluateAndRecordAlerts(payloads, io) {
  if (!Array.isArray(payloads) || payloads.length === 0) return [];

  const pending = [];
  for (const d of payloads) {
    if (!d?.deviceId) continue;
    for (const rule of RULES) {
      const hit = rule.evaluate(d);
      if (!hit) continue;
      if (await shouldCreateAlert(d.deviceId, rule.type, hit.severity)) {
        pending.push({
          deviceId: d.deviceId,
          type: rule.type,
          ...hit,
          location: {
            lat: typeof d.latitude === 'number' && d.latitude !== 0 ? d.latitude : null,
            lng: typeof d.longitude === 'number' && d.longitude !== 0 ? d.longitude : null,
          },
        });
      }
    }
  }

  if (pending.length === 0) return [];

  const deviceIds = [...new Set(pending.map((a) => a.deviceId))];
  const containers = await Container.find({ deviceId: { $in: deviceIds } })
    .select('_id code deviceId')
    .lean();
  const byDev = new Map(containers.map((c) => [c.deviceId, c]));

  const docsToSave = pending.map((item) => {
    const c = byDev.get(item.deviceId);
    return {
      ...item,
      container: c?._id || null,
      containerCode: c?.code || item.deviceId,
    };
  });

  const saved = await Alert.insertMany(docsToSave, { ordered: false });

  if (Array.isArray(saved)) {
    for (const alertDoc of saved) {
      const plain = typeof alertDoc.toObject === 'function' ? alertDoc.toObject() : alertDoc;
      recordAlertTriggered(plain.type, plain.severity);
      if (io) {
        io.to('devices:all').to(`device:${plain.deviceId}`).emit('alert:new', plain);
      }
    }
  }

  return saved;
}

module.exports = { evaluateAndRecordAlerts, RULES };
