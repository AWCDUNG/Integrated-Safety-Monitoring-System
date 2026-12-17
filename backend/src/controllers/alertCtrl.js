// File: src/controllers/alertCtrl.js
const Alert = require('../models/alert');
const Container = require('../models/container');
const { isObjectId, toInt } = require('../utils/validate');
const { createServerError } = require('../utils/logger');

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });
const serverError = createServerError('alertCtrl');

// null = Admin/Guest xem toàn đội xe (Guest chỉ đọc); string = deviceId của Driver; '__NONE__' = Driver chưa gán xe
async function getDriverDeviceScope(req) {
  const role = req.user?.roleName;
  if (role === 'Admin' || role === 'Guest') return null;
  const container = await Container.findOne({ assignedDriver: req.user.id }).select('deviceId').lean();
  return container?.deviceId || '__NONE__';
}

// 1. Danh sách cảnh báo (lọc + phân trang)
exports.getAlerts = async (req, res) => {
  try {
    const scopedDevice = await getDriverDeviceScope(req);
    if (scopedDevice === '__NONE__') {
      return res.json({ status: 'success', data: [], pagination: { total: 0, page: 1, limit: 50, pages: 1 } });
    }

    const { deviceId, severity, status, type, search } = req.query;
    const page = toInt(req.query.page, 1, 1, 1000);
    const limit = toInt(req.query.limit, 50, 1, 200);

    const filter = {};
    if (scopedDevice) {
      filter.deviceId = scopedDevice;
    } else if (deviceId && deviceId !== 'all') {
      filter.deviceId = String(deviceId);
    }

    if (severity && ['warning', 'critical'].includes(severity)) filter.severity = severity;
    if (status && ['active', 'acknowledged', 'resolved'].includes(status)) filter.status = status;
    if (type && type !== 'all') filter.type = String(type);

    if (search && typeof search === 'string' && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: rx }, { message: rx }, { containerCode: rx }, { deviceId: rx }, { note: rx }];
    }

    const [items, total] = await Promise.all([
      Alert.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('acknowledgedBy', 'name email')
        .populate('resolvedBy', 'name email')
        .lean(),
      Alert.countDocuments(filter),
    ]);

    res.json({
      status: 'success',
      data: items,
      pagination: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    serverError(res, 'getAlerts', error);
  }
};

// 2. Thống kê nhanh cho KPI + badge Sidebar
exports.getAlertSummary = async (req, res) => {
  try {
    const scopedDevice = await getDriverDeviceScope(req);
    if (scopedDevice === '__NONE__') {
      return res.json({ status: 'success', data: { active: 0, critical: 0, acknowledged: 0, resolved: 0 } });
    }

    const match = scopedDevice ? { deviceId: scopedDevice } : {};
    const rows = await Alert.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          critical: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$status', 'active'] }, { $eq: ['$severity', 'critical'] }] },
                1,
                0,
              ],
            },
          },
          acknowledged: { $sum: { $cond: [{ $eq: ['$status', 'acknowledged'] }, 1, 0] } },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
        },
      },
    ]);

    const summary = rows[0] || { active: 0, critical: 0, acknowledged: 0, resolved: 0 };
    delete summary._id;
    res.json({ status: 'success', data: summary });
  } catch (error) {
    serverError(res, 'getAlertSummary', error);
  }
};

// 3. Tiếp nhận / đánh dấu đã xử lý cảnh báo
exports.updateAlertStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID cảnh báo không hợp lệ!');

    const body = req.body || {};
    const nextStatus = body.status || 'acknowledged';
    if (!['acknowledged', 'resolved'].includes(nextStatus)) {
      return fail(res, 400, 'Trạng thái cập nhật chỉ chấp nhận acknowledged hoặc resolved!');
    }

    const alert = await Alert.findById(id);
    if (!alert) return fail(res, 404, 'Cảnh báo không tồn tại!');

    if (alert.status === 'resolved' && nextStatus === 'acknowledged') {
      return fail(res, 400, 'Cảnh báo đã được xử lý xong, không thể chuyển ngược về trạng thái tiếp nhận!');
    }

    const scopedDevice = await getDriverDeviceScope(req);
    if (scopedDevice && alert.deviceId !== scopedDevice) {
      return fail(res, 403, 'Bạn không có quyền xử lý cảnh báo của thiết bị khác!');
    }

    const now = new Date();
    alert.status = nextStatus;
    if (typeof body.note === 'string') alert.note = body.note.trim().slice(0, 500);

    if (nextStatus === 'acknowledged') {
      alert.acknowledgedBy = req.user.id;
      alert.acknowledgedAt = now;
    } else {
      if (!alert.acknowledgedBy) {
        alert.acknowledgedBy = req.user.id;
        alert.acknowledgedAt = now;
      }
      alert.resolvedBy = req.user.id;
      alert.resolvedAt = now;
    }

    await alert.save();
    await alert.populate('acknowledgedBy', 'name email');
    await alert.populate('resolvedBy', 'name email');

    const io = req.app.get('io');
    if (io) {
      io.to('devices:all').to(`device:${alert.deviceId}`).emit('alert:updated', alert.toObject());
    }

    res.json({
      status: 'success',
      message: nextStatus === 'resolved' ? 'Đã đánh dấu xử lý xong cảnh báo' : 'Đã tiếp nhận cảnh báo',
      data: alert,
    });
  } catch (error) {
    serverError(res, 'updateAlertStatus', error);
  }
};

// 4. Admin tiếp nhận hàng loạt cảnh báo đang kích hoạt
exports.acknowledgeAll = async (req, res) => {
  try {
    const { deviceId } = req.body || {};
    const filter = { status: 'active' };
    if (deviceId && deviceId !== 'all') filter.deviceId = String(deviceId);

    const now = new Date();
    const result = await Alert.updateMany(filter, {
      $set: { status: 'acknowledged', acknowledgedBy: req.user.id, acknowledgedAt: now },
    });

    const io = req.app.get('io');
    if (io) {
      io.to('devices:all').emit('alert:updated', { bulk: true, deviceId: deviceId || 'all' });
    }

    res.json({
      status: 'success',
      message: `Đã tiếp nhận ${result.modifiedCount} cảnh báo`,
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    serverError(res, 'acknowledgeAll', error);
  }
};
