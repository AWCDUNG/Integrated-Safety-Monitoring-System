// File: src/controllers/reportCtrl.js
// Báo cáo tổng hợp vận hành (MongoDB Aggregation từ Alert, Trip, Maintenance, DeviceData) & Xuất CSV UTF-8 BOM
const Alert = require('../models/alert');
const Trip = require('../models/trip');
const Maintenance = require('../models/maintenance');
const DeviceData = require('../models/deviceData');
const Container = require('../models/container');
const { toDate } = require('../utils/validate');
const { createServerError } = require('../utils/logger');

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });
const serverError = createServerError('reportCtrl');

const MAX_RANGE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const TZ = 'Asia/Ho_Chi_Minh';

const msDay = DAY_MS;

function toVnDayStart(dateObj) {
  const vnDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(dateObj);
  return new Date(`${vnDateStr}T00:00:00.000+07:00`);
}

function parseRange(query = {}) {
  const now = new Date();
  let toDateObj = query.to ? toDate(query.to) : now;
  if (!toDateObj) return { error: 'Tham số ngày kết thúc (to) không hợp lệ!' };
  // Đưa về cuối ngày theo giờ Việt Nam nếu truyền YYYY-MM-DD
  if (typeof query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.to.trim())) {
    toDateObj = new Date(`${query.to.trim()}T23:59:59.999+07:00`);
  }

  let fromDateObj = query.from
    ? toDate(query.from)
    : toVnDayStart(new Date(toDateObj.getTime() - 13 * msDay));
  if (!fromDateObj) return { error: 'Tham số ngày bắt đầu (from) không hợp lệ!' };
  if (typeof query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.from.trim())) {
    fromDateObj = new Date(`${query.from.trim()}T00:00:00.000+07:00`);
  }

  if (fromDateObj > toDateObj) {
    return { error: 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc!' };
  }
  if (toDateObj.getTime() - fromDateObj.getTime() > MAX_RANGE_DAYS * DAY_MS) {
    fromDateObj = new Date(toDateObj.getTime() - MAX_RANGE_DAYS * DAY_MS);
  }

  const deviceId =
    typeof query.deviceId === 'string' && query.deviceId.trim() && query.deviceId !== 'all'
      ? query.deviceId.trim()
      : null;

  return { from: fromDateObj, to: toDateObj, deviceId };
}

function listDayStrings(fromDate, toDateObj) {
  const days = [];
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
  const endStr = fmt.format(toDateObj);
  let cur = new Date(fromDate);
  let guard = 0;
  while (guard++ <= MAX_RANGE_DAYS + 2) {
    const s = fmt.format(cur);
    if (!days.includes(s)) days.push(s);
    if (s >= endStr) break;
    cur = new Date(cur.getTime() + DAY_MS);
  }
  return days;
}

async function computeOverview({ from, to, deviceId }) {
  const devFilter = deviceId ? { deviceId } : {};
  const alertMatch = { createdAt: { $gte: from, $lte: to }, ...devFilter };
  const tripMatch = { departureTime: { $gte: from, $lte: to }, ...devFilter };
  const maintMatch = { scheduledDate: { $gte: from, $lte: to }, status: { $ne: 'cancelled' }, ...devFilter };
  const telemetryMatch = { timestamp: { $gte: from, $lte: to }, ...devFilter };

  const [containers, alertAgg, tripAgg, maintAgg, telemetryAgg] = await Promise.all([
    Container.find(devFilter)
      .select('code name deviceId licensePlate status assignedDriver')
      .populate('assignedDriver', 'name email')
      .sort({ code: 1 })
      .lean(),
    Alert.aggregate([
      { $match: alertMatch },
      {
        $facet: {
          overall: [
            {
              $group: {
                _id: null,
                totalAlerts: { $sum: 1 },
                criticalAlerts: { $sum: { $cond: [{ $eq: ['$severity', 'critical'] }, 1, 0] } },
                warningAlerts: { $sum: { $cond: [{ $eq: ['$severity', 'warning'] }, 1, 0] } },
                resolvedAlerts: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
                acknowledgedAlerts: { $sum: { $cond: [{ $eq: ['$status', 'acknowledged'] }, 1, 0] } },
                activeAlerts: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
                avgResponseMinutes: {
                  $avg: {
                    $cond: [
                      { $ne: ['$acknowledgedAt', null] },
                      { $divide: [{ $subtract: ['$acknowledgedAt', '$createdAt'] }, 60000] },
                      null,
                    ],
                  },
                },
              },
            },
          ],
          byType: [
            {
              $group: {
                _id: '$type',
                count: { $sum: 1 },
                critical: { $sum: { $cond: [{ $eq: ['$severity', 'critical'] }, 1, 0] } },
              },
            },
            { $sort: { count: -1 } },
          ],
          byDay: [
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } },
                total: { $sum: 1 },
                critical: { $sum: { $cond: [{ $eq: ['$severity', 'critical'] }, 1, 0] } },
              },
            },
          ],
          byDevice: [
            {
              $group: {
                _id: '$deviceId',
                totalAlerts: { $sum: 1 },
                criticalAlerts: { $sum: { $cond: [{ $eq: ['$severity', 'critical'] }, 1, 0] } },
                resolvedAlerts: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
              },
            },
          ],
        },
      },
    ]),
    Trip.aggregate([
      { $match: tripMatch },
      {
        $facet: {
          overall: [
            {
              $group: {
                _id: null,
                totalTrips: { $sum: 1 },
                completedTrips: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                inProgressTrips: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
                plannedTrips: { $sum: { $cond: [{ $eq: ['$status', 'planned'] }, 1, 0] } },
                totalDistanceKm: {
                  $sum: { $cond: [{ $eq: ['$status', 'completed'] }, { $ifNull: ['$distanceKm', 0] }, 0] },
                },
              },
            },
          ],
          byDay: [
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$departureTime', timezone: TZ } },
                trips: { $sum: 1 },
              },
            },
          ],
          byDevice: [
            {
              $group: {
                _id: '$deviceId',
                totalTrips: { $sum: 1 },
                completedTrips: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                distanceKm: {
                  $sum: { $cond: [{ $eq: ['$status', 'completed'] }, { $ifNull: ['$distanceKm', 0] }, 0] },
                },
              },
            },
          ],
        },
      },
    ]),
    Maintenance.aggregate([
      { $match: maintMatch },
      {
        $facet: {
          overall: [
            {
              $group: {
                _id: null,
                maintenanceCount: { $sum: 1 },
                completedMaintenance: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                maintenanceCost: { $sum: { $ifNull: ['$cost', 0] } },
              },
            },
          ],
          byDevice: [
            {
              $group: {
                _id: '$deviceId',
                maintenanceCount: { $sum: 1 },
                maintenanceCost: { $sum: { $ifNull: ['$cost', 0] } },
              },
            },
          ],
        },
      },
    ]),
    DeviceData.aggregate([
      { $match: telemetryMatch },
      {
        $group: {
          _id: '$deviceId',
          samples: { $sum: 1 },
          avgTemp: { $avg: '$temperatureIndoor' },
          maxSpeed: { $max: '$speed' },
        },
      },
    ]),
  ]);

  const aFacet = alertAgg[0] || {};
  const tFacet = tripAgg[0] || {};
  const mFacet = maintAgg[0] || {};

  const aOverall = aFacet.overall?.[0] || {};
  const tOverall = tFacet.overall?.[0] || {};
  const mOverall = mFacet.overall?.[0] || {};

  const alertByDev = new Map((aFacet.byDevice || []).map((r) => [r._id, r]));
  const tripByDev = new Map((tFacet.byDevice || []).map((r) => [r._id, r]));
  const maintByDev = new Map((mFacet.byDevice || []).map((r) => [r._id, r]));
  const teleByDev = new Map((telemetryAgg || []).map((r) => [r._id, r]));

  const vehicleRanking = containers.map((c) => {
    const a = alertByDev.get(c.deviceId) || {};
    const t = tripByDev.get(c.deviceId) || {};
    const m = maintByDev.get(c.deviceId) || {};
    const tel = teleByDev.get(c.deviceId) || {};
    const totalAlerts = a.totalAlerts || 0;
    const criticalAlerts = a.criticalAlerts || 0;
    const warningAlerts = Math.max(0, totalAlerts - criticalAlerts);
    // Điểm an toàn tham chiếu (0–100): mỗi sự cố nghiêm trọng trừ 12 điểm, cảnh báo trừ 4 điểm
    const safetyScore = Math.max(0, Math.min(100, 100 - criticalAlerts * 12 - warningAlerts * 4));

    return {
      _id: c._id,
      code: c.code,
      name: c.name || '',
      deviceId: c.deviceId,
      licensePlate: c.licensePlate || '',
      status: c.status,
      driverName: c.assignedDriver?.name || 'Chưa phân công',
      totalAlerts,
      criticalAlerts,
      resolvedAlerts: a.resolvedAlerts || 0,
      completedTrips: t.completedTrips || 0,
      totalTrips: t.totalTrips || 0,
      distanceKm: Math.round((t.distanceKm || 0) * 10) / 10,
      maintenanceCount: m.maintenanceCount || 0,
      maintenanceCost: Math.round(m.maintenanceCost || 0),
      telemetrySamples: tel.samples || 0,
      avgTemp: typeof tel.avgTemp === 'number' ? Math.round(tel.avgTemp * 10) / 10 : null,
      maxSpeed: typeof tel.maxSpeed === 'number' ? Math.round(tel.maxSpeed * 10) / 10 : null,
      safetyScore,
    };
  });

  const totalAlerts = aOverall.totalAlerts || 0;
  const resolvedOrAck = (aOverall.resolvedAlerts || 0) + (aOverall.acknowledgedAlerts || 0);
  const resolvedRate = totalAlerts > 0 ? Math.round((resolvedOrAck / totalAlerts) * 100) : 100;
  const avgSafety =
    vehicleRanking.length > 0
      ? Math.round(vehicleRanking.reduce((s, v) => s + v.safetyScore, 0) / vehicleRanking.length)
      : 100;

  const telemetrySamples = (telemetryAgg || []).reduce((s, r) => s + (r.samples || 0), 0);

  const alertDayMap = new Map((aFacet.byDay || []).map((d) => [d._id, d]));
  const tripDayMap = new Map((tFacet.byDay || []).map((d) => [d._id, d]));
  const dailySeries = listDayStrings(from, to).map((date) => ({
    date,
    alerts: alertDayMap.get(date)?.total || 0,
    critical: alertDayMap.get(date)?.critical || 0,
    trips: tripDayMap.get(date)?.trips || 0,
  }));

  return {
    range: { from: from.toISOString(), to: to.toISOString(), deviceId: deviceId || 'all' },
    kpi: {
      totalAlerts,
      criticalAlerts: aOverall.criticalAlerts || 0,
      warningAlerts: aOverall.warningAlerts || 0,
      resolvedAlerts: aOverall.resolvedAlerts || 0,
      activeAlerts: aOverall.activeAlerts || 0,
      resolvedRate,
      avgResponseMinutes:
        typeof aOverall.avgResponseMinutes === 'number'
          ? Math.round(aOverall.avgResponseMinutes * 10) / 10
          : null,
      totalTrips: tOverall.totalTrips || 0,
      completedTrips: tOverall.completedTrips || 0,
      inProgressTrips: tOverall.inProgressTrips || 0,
      totalDistanceKm: Math.round((tOverall.totalDistanceKm || 0) * 10) / 10,
      maintenanceCount: mOverall.maintenanceCount || 0,
      maintenanceCost: Math.round(mOverall.maintenanceCost || 0),
      telemetrySamples,
      safetyScore: avgSafety,
    },
    alertsByType: (aFacet.byType || []).map((r) => ({
      type: r._id,
      count: r.count,
      critical: r.critical,
    })),
    dailySeries,
    vehicleRanking,
  };
}

// Chống CSV Formula Injection (=, +, -, @, \t, \r) và escape theo RFC-4180
function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function buildCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

// 1. Báo cáo tổng hợp vận hành
exports.getReportOverview = async (req, res) => {
  try {
    const parsed = parseRange(req.query);
    if (parsed.error) return fail(res, 400, parsed.error);

    const data = await computeOverview(parsed);
    res.json({ status: 'success', data });
  } catch (error) {
    serverError(res, 'getReportOverview', error);
  }
};

// 2. Xuất file CSV UTF-8 BOM (vehicles hoặc alerts)
exports.exportReportCsv = async (req, res) => {
  try {
    const parsed = parseRange(req.query);
    if (parsed.error) return fail(res, 400, parsed.error);

    const section = req.query.section === 'alerts' ? 'alerts' : 'vehicles';
    const stamp = new Date().toISOString().slice(0, 10);

    if (section === 'alerts') {
      const alertMatch = {
        createdAt: { $gte: parsed.from, $lte: parsed.to },
        ...(parsed.deviceId ? { deviceId: parsed.deviceId } : {}),
      };
      const alerts = await Alert.find(alertMatch)
        .sort({ createdAt: -1 })
        .limit(5000)
        .populate('acknowledgedBy', 'name')
        .populate('resolvedBy', 'name')
        .lean();

      const csv = buildCsv(
        [
          'Thoi gian', 'Ma xe', 'Device ID', 'Loai su co', 'Muc do',
          'Tieu de', 'Gia tri', 'Don vi', 'Trang thai', 'Nguoi tiep nhan', 'Nguoi xu ly', 'Ghi chu',
        ],
        alerts.map((a) => [
          a.createdAt ? new Date(a.createdAt).toLocaleString('vi-VN', { timeZone: TZ }) : '',
          a.containerCode,
          a.deviceId,
          a.type,
          a.severity,
          a.title,
          a.value ?? '',
          a.unit || '',
          a.status,
          a.acknowledgedBy?.name || '',
          a.resolvedBy?.name || '',
          a.note || '',
        ])
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="bao-cao-su-co-${stamp}.csv"`);
      return res.send(csv);
    }

    const overview = await computeOverview(parsed);
    const csv = buildCsv(
      [
        'Ma container', 'Ten xe', 'Device ID', 'Bien so', 'Trang thai', 'Tai xe',
        'Tong su co', 'Muc nguy hiem', 'Da xu ly', 'Chuyen hoan thanh', 'Quang duong (km)',
        'So phieu bao tri', 'Chi phi bao tri (VND)', 'Nhiet do TB (C)', 'Toc do max (km/h)', 'Diem an toan',
      ],
      overview.vehicleRanking.map((v) => [
        v.code,
        v.name,
        v.deviceId,
        v.licensePlate,
        v.status,
        v.driverName,
        v.totalAlerts,
        v.criticalAlerts,
        v.resolvedAlerts,
        v.completedTrips,
        v.distanceKm,
        v.maintenanceCount,
        v.maintenanceCost,
        v.avgTemp ?? '',
        v.maxSpeed ?? '',
        v.safetyScore,
      ])
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bao-cao-doi-xe-${stamp}.csv"`);
    return res.send(csv);
  } catch (error) {
    serverError(res, 'exportReportCsv', error);
  }
};
