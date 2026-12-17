// File: src/controllers/containerCtrl.js

const Container = require('../models/container');
const User = require('../models/user');
const Role = require('../models/role');
const Maintenance = require('../models/maintenance');
const Trip = require('../models/trip');
const Alert = require('../models/alert');
const { redisDel } = require('../config/redis');
const { isObjectId, isString } = require('../utils/validate');
const { createServerError } = require('../utils/logger');

const VALID_STATUSES = ['active', 'inactive', 'maintenance'];
const DEVICE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });
const serverError = createServerError('containerCtrl');

const invalidateContainersCache = (deviceId) => {
  const keys = ['containers:active_ids', 'containers:all_ids'];
  if (deviceId) keys.push(`latest:${deviceId}`);
  return redisDel(keys);
};

// 1. Tất cả container (Admin/Guest)
exports.getAllContainers = async (req, res) => {
  try {
    const containers = await Container.find()
      .populate('assignedDriver', 'name email')
      .sort({ code: 1 })
      .lean();
    res.json({ status: 'success', data: containers });
  } catch (error) {
    serverError(res, error);
  }
};

// 2. Container của tài xế đang đăng nhập
exports.getMyContainer = async (req, res) => {
  try {
    const container = await Container.findOne({ assignedDriver: req.user.id })
      .populate('assignedDriver', 'name email')
      .lean();

    if (!container) {
      return fail(res, 404, 'Bạn chưa được gán vào container nào. Liên hệ Admin để được phân công!');
    }
    res.json({ status: 'success', data: container });
  } catch (error) {
    serverError(res, error);
  }
};

// 3. Admin gán tài xế
exports.assignDriver = async (req, res) => {
  try {
    const { id } = req.params;
    const { driverId } = req.body || {};

    if (!isObjectId(id) || !isObjectId(driverId)) return fail(res, 400, 'ID không hợp lệ!');

    const container = await Container.findById(id);
    if (!container) return fail(res, 404, 'Container không tồn tại!');

    const driver = await User.findById(driverId).populate('role', 'name');
    if (!driver) return fail(res, 404, 'Tài xế không tồn tại!');
    if (!driver.isActive) return fail(res, 400, 'Tài khoản tài xế đã bị vô hiệu hóa!');
    if (!driver.role || driver.role.name !== 'Driver') {
      return fail(res, 400, 'User này không phải tài xế!');
    }

    const existing = await Container.findOne({ assignedDriver: driverId }).select('_id code').lean();
    if (existing && existing._id.toString() !== id) {
      return fail(res, 400, `Tài xế này đã được gán vào ${existing.code}. Hãy gỡ gán trước!`);
    }

    const oldDriverId = container.assignedDriver ? String(container.assignedDriver) : null;

    container.assignedDriver = driverId;
    await container.save();
    await container.populate('assignedDriver', 'name email');

    // Cập nhật room socket: tài xế cũ rời, tài xế mới vào
    const io = req.app.get('io');
    if (io) {
      if (oldDriverId && oldDriverId !== String(driverId)) {
        io.in(`user:${oldDriverId}`).socketsLeave(`device:${container.deviceId}`);
      }
      io.in(`user:${driverId}`).socketsJoin(`device:${container.deviceId}`);
    }

    res.json({
      status: 'success',
      message: `Đã gán tài xế "${driver.name}" vào container "${container.code}"`,
      data: container
    });
  } catch (error) {
    serverError(res, error);
  }
};

// 4. Admin gỡ tài xế
exports.unassignDriver = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID không hợp lệ!');

    const container = await Container.findById(id);
    if (!container) return fail(res, 404, 'Container không tồn tại!');

    const oldDriverId = container.assignedDriver ? String(container.assignedDriver) : null;

    container.assignedDriver = null;
    await container.save();

    const io = req.app.get('io');
    if (io && oldDriverId) {
      io.in(`user:${oldDriverId}`).socketsLeave(`device:${container.deviceId}`);
    }

    res.json({
      status: 'success',
      message: `Đã gỡ tài xế khỏi container "${container.code}"`,
      data: container
    });
  } catch (error) {
    serverError(res, error);
  }
};

// 5. Tài xế chưa được gán
exports.getUnassignedDrivers = async (req, res) => {
  try {
    const driverRole = await Role.findOne({ name: 'Driver' }).select('_id').lean();
    if (!driverRole) return res.json({ status: 'success', data: [] });

    const assigned = await Container.find({ assignedDriver: { $ne: null } })
      .select('assignedDriver')
      .lean();

    const unassigned = await User.find({
      role: driverRole._id,
      isActive: true,
      _id: { $nin: assigned.map(c => c.assignedDriver) }
    }).select('name email createdAt').lean();

    res.json({ status: 'success', data: unassigned });
  } catch (error) {
    serverError(res, error);
  }
};

// 6. Admin tạo Container mới
exports.createContainer = async (req, res) => {
  try {
    const body = req.body || {};
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const licensePlate = typeof body.licensePlate === 'string' ? body.licensePlate.trim() : '';
    const trackingNumber = typeof body.trackingNumber === 'string' ? body.trackingNumber.trim() : '';
    const status = body.status || 'active';

    if (!isString(code, { min: 1, max: 32 })) return fail(res, 400, 'Mã container (code) không hợp lệ (1–32 ký tự)!');
    if (!DEVICE_ID_RE.test(deviceId)) return fail(res, 400, 'Device ID chỉ gồm chữ, số, _, - (tối đa 64 ký tự)!');
    if (!VALID_STATUSES.includes(status)) return fail(res, 400, 'Trạng thái container không hợp lệ!');

    const dup = await Container.findOne({ $or: [{ code }, { deviceId }] }).select('code deviceId').lean();
    if (dup) {
      return fail(res, 409, dup.code === code
        ? `Mã xe "${code}" đã tồn tại!`
        : `Device ID "${deviceId}" đã được gán cho xe khác!`);
    }

    const created = await Container.create({
      code,
      deviceId,
      name: name.slice(0, 120),
      licensePlate: licensePlate.slice(0, 32),
      trackingNumber: trackingNumber.slice(0, 64),
      status
    });

    await invalidateContainersCache();

    res.status(201).json({
      status: 'success',
      message: `Đã tạo container "${created.code}"`,
      data: created
    });
  } catch (error) {
    if (error.code === 11000) return fail(res, 409, 'Mã xe hoặc Device ID đã tồn tại!');
    serverError(res, error);
  }
};

// 7. Admin cập nhật thông tin / trạng thái Container
exports.updateContainer = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID container không hợp lệ!');

    const container = await Container.findById(id);
    if (!container) return fail(res, 404, 'Container không tồn tại!');

    const body = req.body || {};
    const oldDeviceId = container.deviceId;
    const oldCode = container.code;

    if (body.code !== undefined) {
      const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      if (!isString(code, { min: 1, max: 32 })) return fail(res, 400, 'Mã container không hợp lệ!');
      container.code = code;
    }
    if (body.deviceId !== undefined) {
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
      if (!DEVICE_ID_RE.test(deviceId)) return fail(res, 400, 'Device ID không hợp lệ!');
      container.deviceId = deviceId;
    }
    if (body.name !== undefined) {
      if (typeof body.name !== 'string') return fail(res, 400, 'Tên container không hợp lệ!');
      container.name = body.name.trim().slice(0, 120);
    }
    if (body.licensePlate !== undefined) {
      if (typeof body.licensePlate !== 'string') return fail(res, 400, 'Biển số xe không hợp lệ!');
      container.licensePlate = body.licensePlate.trim().slice(0, 32);
    }
    if (body.trackingNumber !== undefined) {
      if (typeof body.trackingNumber !== 'string') return fail(res, 400, 'Mã theo dõi không hợp lệ!');
      container.trackingNumber = body.trackingNumber.trim().slice(0, 64);
    }
    if (body.status !== undefined) {
      if (!VALID_STATUSES.includes(body.status)) return fail(res, 400, 'Trạng thái container không hợp lệ!');
      if (body.status !== 'maintenance' && container.status === 'maintenance') {
        const hasOpenMaint = await Maintenance.exists({ container: container._id, status: 'in_progress' });
        if (hasOpenMaint) {
          return fail(res, 409, 'Container đang có phiếu bảo trì thực hiện, hãy hoàn tất/hủy phiếu bảo trì trước!');
        }
      }
      container.status = body.status;
    }

    try {
      await container.save();
    } catch (err) {
      if (err.code === 11000) return fail(res, 409, 'Mã xe hoặc Device ID bị trùng với container khác!');
      throw err;
    }

    if (oldCode !== container.code || oldDeviceId !== container.deviceId) {
      await Promise.allSettled([
        Trip.updateMany({ container: container._id }, { $set: { containerCode: container.code, deviceId: container.deviceId } }),
        Maintenance.updateMany({ container: container._id }, { $set: { containerCode: container.code, deviceId: container.deviceId } }),
        Alert.updateMany({ container: container._id }, { $set: { containerCode: container.code, deviceId: container.deviceId } }),
      ]);
    }

    await container.populate('assignedDriver', 'name email');
    await invalidateContainersCache(oldDeviceId);
    if (container.deviceId !== oldDeviceId) {
      await invalidateContainersCache(container.deviceId);
    }

    // Nếu đổi deviceId và đang có tài xế → chuyển room Socket
    const io = req.app.get('io');
    if (io && container.assignedDriver && oldDeviceId !== container.deviceId) {
      const driverRoom = `user:${String(container.assignedDriver._id || container.assignedDriver)}`;
      io.in(driverRoom).socketsLeave(`device:${oldDeviceId}`);
      io.in(driverRoom).socketsJoin(`device:${container.deviceId}`);
    }

    res.json({
      status: 'success',
      message: `Đã cập nhật container "${container.code}"`,
      data: container
    });
  } catch (error) {
    serverError(res, error);
  }
};

// 8. Admin xóa Container
exports.deleteContainer = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID container không hợp lệ!');

    const container = await Container.findByIdAndDelete(id).lean();
    if (!container) return fail(res, 404, 'Container không tồn tại!');

    const io = req.app.get('io');
    if (io && container.assignedDriver && container.deviceId) {
      io.in(`user:${String(container.assignedDriver)}`).socketsLeave(`device:${container.deviceId}`);
    }

    await invalidateContainersCache(container.deviceId);

    res.json({
      status: 'success',
      message: `Đã xóa container "${container.code}"`
    });
  } catch (error) {
    serverError(res, error);
  }
};
