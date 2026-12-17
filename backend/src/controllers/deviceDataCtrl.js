// ★ Redis: latest:{deviceId} (TTL 30s) | containers:active_ids (TTL 60s)
// ★ Socket rooms: devices:all (Admin/Guest) | device:<deviceId> (Driver của xe đó)
const DeviceData = require('../models/deviceData');
const Container = require('../models/container');
const { redisGet, redisSet, redisMGet } = require('../config/redis');
const { evaluateAndRecordAlerts } = require('../services/alertService');
const { recordTelemetryIngest } = require('../services/metrics');
const { toInt } = require('../utils/validate');
const { createModuleLogger, createServerError } = require('../utils/logger');

const log = createModuleLogger('deviceDataCtrl');

const TTL_LATEST = 30;
const TTL_CONTAINER_IDS = 60;
const MULTIPLEX_ID = process.env.MULTIPLEX_DEVICE_ID || 'EEE01';

const DEVICE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const isDeviceId = (v) => typeof v === 'string' && DEVICE_ID_RE.test(v);

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });
const serverError = createServerError('deviceDataCtrl');

// Gửi tới Admin/Guest + Driver của xe đó (mỗi socket nhận đúng 1 lần)
const emitDevice = (io, payload) => {
  if (!io) return;
  io.to('devices:all').to(`device:${payload.deviceId}`).emit('newDeviceData', payload);
};

const NUM_FIELDS = [
  'temperatureIndoor', 'humidity', 'dewPoint',
  'lpgGas', 'mq2_ppm', 'coGas', 'mq7_ppm',
  'flameIntensity', 'lightIntensity',
  'roll', 'pitch', 'tiltAngle',
  'latitude', 'longitude', 'speed'
];
const BOOL_FIELDS = ['flameDetected', 'lightLeakDetected', 'shockDetected', 'vibration', 'isValid'];
const STR_FIELDS = ['mq2_alert', 'mq7_danger', 'fireRisk', 'motionStatus'];
const NULLABLE_NUM_FIELDS = new Set(['temperatureIndoor', 'humidity', 'dewPoint']);

// Chuẩn hóa phòng hờ nếu firmware cũ gửi chuỗi chưa đồng bộ
const ENUM_NORMALIZE = {
  mq2_alert: {
    THAP: 'BINH_THUONG',
    'TRUNG BINH': 'CANH_BAO',
    CAO: 'NGUY_HIEM',
    'NGUY HIEM!': 'NGUY_HIEM',
  },
  mq7_danger: {
    'AN TOAN': 'AN_TOAN',
    'CANH BAO (>8h)': 'CANH_BAO',
    'NGUY HIEM (>1h)': 'NGUY_HIEM',
    'RAT NGUY HIEM': 'NGUY_HIEM',
    'SO TAN NGAY!': 'NGUY_HIEM',
  },
  fireRisk: {
    'An toan': 'THAP',
    'PHAT HIEN LUA': 'CAO',
  },
  motionStatus: {
    'VA DAP!': 'VA_DAP',
    'Quay manh': 'RUNG_NHE',
    'Rung lac': 'RUNG_NHE',
    'On dinh': 'ON_DINH',
  },
};

function sanitize(body) {
  const out = {};
  for (const k of NUM_FIELDS) {
    if (body[k] === undefined || body[k] === '') continue;
    if (body[k] === null) {
      if (NULLABLE_NUM_FIELDS.has(k)) out[k] = null;
      continue;
    }
    const n = Number(body[k]);
    if (Number.isFinite(n)) out[k] = n;
  }
  for (const k of BOOL_FIELDS) {
    if (body[k] === undefined) continue;
    out[k] = body[k] === true || body[k] === 'true' || body[k] === 1;
  }
  for (const k of STR_FIELDS) {
    if (typeof body[k] !== 'string') continue;
    const raw = body[k].trim().slice(0, 32);
    out[k] = (ENUM_NORMALIZE[k] && ENUM_NORMALIZE[k][raw]) || raw;
  }
  return out;
}

async function canAccessDevice(req, deviceId) {
  const role = req.user.roleName;
  if (role === 'Admin' || role === 'Guest') return true;
  if (role === 'Driver') {
    return !!(await Container.exists({ assignedDriver: req.user.id, deviceId }));
  }
  return false;
}

async function getActiveContainerDeviceIds() {
  const cacheKey = 'containers:active_ids';
  const cached = await redisGet(cacheKey);
  if (Array.isArray(cached)) return cached;

  const containers = await Container.find({ status: 'active' }).select('deviceId').lean();
  const ids = containers.map(c => c.deviceId).filter(Boolean);
  await redisSet(cacheKey, ids, TTL_CONTAINER_IDS);
  return ids;
}

async function getAllContainerDeviceIds() {
  const cacheKey = 'containers:all_ids';
  const cached = await redisGet(cacheKey);
  if (Array.isArray(cached)) return cached;

  const containers = await Container.find().select('deviceId').lean();
  const ids = containers.map(c => c.deviceId).filter(Boolean);
  await redisSet(cacheKey, ids, TTL_CONTAINER_IDS);
  return ids;
}

// ==========================================
// 1. THIẾT BỊ GỬI DỮ LIỆU (POST)
// ==========================================
exports.postDeviceData = async (req, res) => {
  try {
    const { deviceId } = req.body || {};
    if (!isDeviceId(deviceId)) return fail(res, 400, 'Thiếu hoặc sai định dạng deviceId!');

    const io = req.app.get('io');
    const base = { ...sanitize(req.body), timestamp: new Date() };

    // ----- Multiplex: nhân bản dữ liệu mạch thật cho mọi xe active (demo) -----
    if (deviceId === MULTIPLEX_ID) {
      const deviceIds = await getActiveContainerDeviceIds();
      const payloads = deviceIds.map(dId => ({ ...base, deviceId: dId }));

      recordTelemetryIngest(deviceId, 'multiplex');
      payloads.forEach(p => emitDevice(io, p));
      await Promise.allSettled(payloads.map(p => redisSet(`latest:${p.deviceId}`, p, TTL_LATEST)));

      if (payloads.length) {
        await DeviceData.insertMany(payloads, { ordered: false });
        evaluateAndRecordAlerts(payloads, io).catch(err => {
          log.error({ err: err.message, deviceId }, 'alert_service_bg_error');
        });
      }

      return res.status(201).json({
        status: 'success',
        message: `Đã phát real-time và lưu dữ liệu từ ${MULTIPLEX_ID} cho ${payloads.length} xe`
      });
    }

    // ----- Thiết bị thường -----
    const payload = { ...base, deviceId };
    recordTelemetryIngest(deviceId, 'direct');
    emitDevice(io, payload);
    await redisSet(`latest:${deviceId}`, payload, TTL_LATEST);

    await DeviceData.create(payload);
    evaluateAndRecordAlerts([payload], io).catch(err => {
      log.error({ err: err.message, deviceId }, 'alert_service_bg_error');
    });

    res.status(201).json({
      status: 'success',
      message: `Đã phát real-time và lưu dữ liệu từ ${deviceId}`
    });
  } catch (error) {
    serverError(res, 'post', error);
  }
};

// ==========================================
// 2. DỮ LIỆU MỚI NHẤT CỦA 1 THIẾT BỊ
// ==========================================
exports.getLatestData = async (req, res) => {
  try {
    const { deviceId } = req.query;
    if (!isDeviceId(deviceId)) return fail(res, 400, 'Thiếu deviceId hợp lệ!');
    if (!(await canAccessDevice(req, deviceId))) {
      return fail(res, 403, 'Bạn không có quyền xem thiết bị này!');
    }

    const cacheKey = `latest:${deviceId}`;
    const cached = await redisGet(cacheKey);
    if (cached && cached._empty) {
      return res.json({ status: 'success', data: null, message: `Chưa có dữ liệu từ ${deviceId}`, _cache: 'HIT' });
    }
    if (cached) return res.json({ status: 'success', data: cached, _cache: 'HIT' });

    const latest = await DeviceData.findOne({ deviceId }).sort({ timestamp: -1 }).lean();
    if (!latest) {
      await redisSet(cacheKey, { _empty: true }, TTL_LATEST);
      return res.json({ status: 'success', data: null, message: `Chưa có dữ liệu từ ${deviceId}` });
    }

    await redisSet(cacheKey, latest, TTL_LATEST);
    res.json({ status: 'success', data: latest, _cache: 'MISS' });
  } catch (error) {
    serverError(res, 'latest', error);
  }
};

// ==========================================
// 3. LỊCH SỬ DỮ LIỆU
// ==========================================
exports.getHistoryData = async (req, res) => {
  try {
    const { deviceId } = req.query;
    if (!isDeviceId(deviceId)) return fail(res, 400, 'Thiếu deviceId hợp lệ!');
    if (!(await canAccessDevice(req, deviceId))) {
      return fail(res, 403, 'Bạn không có quyền xem thiết bị này!');
    }

    const limit = toInt(req.query.limit, 50, 1, 500);
    const history = await DeviceData.find({ deviceId }).sort({ timestamp: -1 }).limit(limit).lean();

    res.json({ status: 'success', count: history.length, data: history });
  } catch (error) {
    serverError(res, 'history', error);
  }
};

// ==========================================
// 4. MỚI NHẤT CỦA TẤT CẢ THIẾT BỊ (Admin/Guest — chặn ở route)
// ==========================================
exports.getAllDevicesLatest = async (req, res) => {
  try {
    const deviceIds = await getAllContainerDeviceIds();
    if (!deviceIds.length) return res.json({ status: 'success', count: 0, data: [] });

    const cachedItems = await redisMGet(deviceIds.map(dId => `latest:${dId}`));

    const result = [];
    const missingIds = [];
    deviceIds.forEach((dId, idx) => {
      const hit = cachedItems && cachedItems[idx];
      if (hit && hit._empty) return;
      if (hit) result.push(hit);
      else missingIds.push(dId);
    });

    if (missingIds.length) {
      // Gộp N truy vấn findOne thành 1 truy vấn aggregate duy nhất trên index { deviceId: 1, timestamp: -1 }
      const aggRows = await DeviceData.aggregate([
        { $match: { deviceId: { $in: missingIds } } },
        { $sort: { deviceId: 1, timestamp: -1 } },
        { $group: { _id: '$deviceId', doc: { $first: '$$ROOT' } } },
      ]);
      const foundSet = new Set();
      aggRows.forEach((row) => {
        if (!row?.doc) return;
        foundSet.add(row._id);
        result.push(row.doc);
        redisSet(`latest:${row._id}`, row.doc, TTL_LATEST).catch(() => {});
      });
      missingIds.forEach((dId) => {
        if (!foundSet.has(dId)) {
          redisSet(`latest:${dId}`, { _empty: true }, TTL_LATEST).catch(() => {});
        }
      });
    }

    result.sort((a, b) => (a.deviceId || '').localeCompare(b.deviceId || ''));

    res.json({
      status: 'success',
      count: result.length,
      data: result,
      _cache: missingIds.length === 0 ? 'REDIS_HIT' : 'PARTIAL'
    });
  } catch (error) {
    serverError(res, 'allLatest', error);
  }
};