// src/lib/gpsTrail.js
// Tiện ích xử lý vệt hành trình GPS: lọc điểm hợp lệ, gộp nhiễu đứng yên, tính km & tốc độ, lọc khung giờ
import { haversineKm } from './safeRouting';

const MIN_STEP_KM = 0.012; // ~12m — bỏ nhiễu GPS khi đứng chờ đèn đỏ
const MAX_STEP_SANITY_KM = 50; // tránh cộng nhầm quãng đường nếu gộp 2 phiên test khác ngày

export function isValidGpsCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

export function isUsableGpsRecord(r) {
  return Boolean(r && r.isValid !== false && isValidGpsCoord(r.latitude, r.longitude));
}

function toPoint(r) {
  const tsRaw = r.timestamp ? new Date(r.timestamp).getTime() : Date.now();
  const ts = Number.isFinite(tsRaw) ? tsRaw : Date.now();
  const sp = Number(r.speed);
  return {
    lat: r.latitude,
    lng: r.longitude,
    speed: Number.isFinite(sp) && sp >= 0 ? sp : 0,
    ts,
  };
}

export function buildTrailPoints(rows = [], maxPoints = 500) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const valid = rows
    .filter(isUsableGpsRecord)
    .map(toPoint)
    .sort((a, b) => a.ts - b.ts);

  const out = [];
  for (const pt of valid) {
    const prev = out[out.length - 1];
    if (!prev || haversineKm(prev.lat, prev.lng, pt.lat, pt.lng) >= MIN_STEP_KM) {
      out.push(pt);
    }
  }
  return out.slice(-maxPoints);
}

export function appendLiveTrailPoint(prevPoints = [], record, maxPoints = 500) {
  if (!isUsableGpsRecord(record)) return prevPoints;
  const pt = toPoint(record);
  const last = prevPoints[prevPoints.length - 1];
  if (last && haversineKm(last.lat, last.lng, pt.lat, pt.lng) < MIN_STEP_KM) {
    return prevPoints;
  }
  return [...prevPoints.slice(-(maxPoints - 1)), pt];
}

export function computeTrailStats(points = []) {
  if (!Array.isArray(points) || points.length === 0) {
    return {
      totalKm: 0,
      avgSpeedKmH: 0,
      maxSpeedKmH: 0,
      durationMin: 0,
      pointCount: 0,
      startPoint: null,
      endPoint: null,
    };
  }

  let totalKm = 0;
  let maxSpeed = 0;
  let movingSum = 0;
  let movingCount = 0;

  for (let i = 0; i < points.length; i++) {
    const cur = points[i];
    if (cur.speed > 0 && cur.speed < 200) {
      if (cur.speed > maxSpeed) maxSpeed = cur.speed;
      if (cur.speed > 1) {
        movingSum += cur.speed;
        movingCount += 1;
      }
    }
    if (i > 0) {
      const prev = points[i - 1];
      const stepKm = haversineKm(prev.lat, prev.lng, cur.lat, cur.lng);
      if (stepKm < MAX_STEP_SANITY_KM) totalKm += stepKm;
    }
  }

  const first = points[0];
  const last = points[points.length - 1];
  const durationMs = Math.max(0, last.ts - first.ts);
  const durationMin = Math.round(durationMs / 60000);
  const durationHrs = durationMs / 3600000;
  const avgSpeedKmH = movingCount > 0 ? movingSum / movingCount : durationHrs > 0 ? totalKm / durationHrs : 0;

  return {
    totalKm: Number(totalKm.toFixed(2)),
    avgSpeedKmH: Number(avgSpeedKmH.toFixed(1)),
    maxSpeedKmH: Number(maxSpeed.toFixed(1)),
    durationMin,
    pointCount: points.length,
    startPoint: first,
    endPoint: last,
  };
}

export function getTrailWindowFromIso(windowKey, nowMs = Date.now()) {
  if (windowKey === '30m') return new Date(nowMs - 30 * 60000).toISOString();
  if (windowKey === '1h') return new Date(nowMs - 60 * 60000).toISOString();
  if (windowKey === '3h') return new Date(nowMs - 3 * 60 * 60000).toISOString();
  if (windowKey === 'today') {
    const d = new Date(nowMs);
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }
  return null;
}
