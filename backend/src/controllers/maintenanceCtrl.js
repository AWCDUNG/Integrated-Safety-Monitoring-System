// File: src/controllers/maintenanceCtrl.js
// Quản lý phiếu bảo trì & hiệu chuẩn cảm biến — tự đồng bộ Container.status ↔ 'maintenance'
const Maintenance = require('../models/maintenance');
const { VALID_TYPES, VALID_STATUSES, VALID_SENSORS } = require('../models/maintenance');
const Container = require('../models/container');
const { redisDel } = require('../config/redis');
const { isObjectId, isString, toInt, toDate } = require('../utils/validate');
const { createServerError } = require('../utils/logger');

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });
const serverError = createServerError('maintenanceCtrl');

const invalidateContainerCache = (deviceId) => {
  const keys = ['containers:active_ids', 'containers:all_ids'];
  if (deviceId) keys.push(`latest:${deviceId}`);
  return redisDel(keys);
};

// Đồng bộ trạng thái container ↔ 'maintenance' dựa trên phiếu đang in_progress
// Không ghi đè ngược container 'inactive' về 'active'
async function syncContainerStatus(containerId, restoreToStatus = 'active') {
  if (!containerId) return;
  const container = await Container.findById(containerId);
  if (!container) return;

  const hasActiveTicket = Boolean(
    await Maintenance.exists({ container: containerId, status: 'in_progress' })
  );

  let nextStatus = container.status;
  if (hasActiveTicket && container.status === 'active') {
    nextStatus = 'maintenance';
  } else if (!hasActiveTicket && container.status === 'maintenance') {
    nextStatus = restoreToStatus === 'inactive' ? 'inactive' : 'active';
  }

  if (nextStatus !== container.status) {
    container.status = nextStatus;
    await container.save();
    await invalidateContainerCache(container.deviceId);
  }
}

function cleanSensors(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((s) => String(s || '').trim()).filter((s) => VALID_SENSORS.includes(s)))];
}

// 1. Danh sách phiếu bảo trì + thống kê nhanh
exports.getMaintenances = async (req, res) => {
  try {
    const { status, type, containerId, search } = req.query;
    const page = toInt(req.query.page, 1, 1, 1000);
    const limit = toInt(req.query.limit, 50, 1, 200);

    const filter = {};
    if (status && VALID_STATUSES.includes(status)) filter.status = status;
    if (type && VALID_TYPES.includes(type)) filter.type = type;
    if (containerId && containerId !== 'all') {
      if (!isObjectId(containerId)) return fail(res, 400, 'containerId không hợp lệ!');
      filter.container = containerId;
    }
    if (search && typeof search === 'string' && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { title: rx },
        { containerCode: rx },
        { deviceId: rx },
        { performedBy: rx },
        { description: rx },
      ];
    }

    const now = new Date();
    const soon = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const [items, total, agg] = await Promise.all([
      Maintenance.find(filter)
        .sort({ scheduledDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('container', 'code name deviceId licensePlate status')
        .populate('createdBy', 'name email')
        .lean(),
      Maintenance.countDocuments(filter),
      Maintenance.aggregate([
        {
          $group: {
            _id: null,
            scheduled: { $sum: { $cond: [{ $eq: ['$status', 'scheduled'] }, 1, 0] } },
            inProgress: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
            overdue: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ['$status', 'scheduled'] }, { $lt: ['$scheduledDate', now] }] },
                  1,
                  0,
                ],
              },
            },
            dueSoon: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'completed'] },
                      { $ne: ['$nextDueDate', null] },
                      { $lte: ['$nextDueDate', soon] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            totalCost: {
              $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, { $ifNull: ['$cost', 0] }, 0] },
            },
          },
        },
      ]),
    ]);

    const summary = agg[0] || {
      scheduled: 0,
      inProgress: 0,
      completed: 0,
      overdue: 0,
      dueSoon: 0,
      totalCost: 0,
    };
    delete summary._id;

    res.json({
      status: 'success',
      data: items,
      summary,
      pagination: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    serverError(res, 'getMaintenances', error);
  }
};

// 2. Tạo phiếu bảo trì mới
exports.createMaintenance = async (req, res) => {
  try {
    const body = req.body || {};
    const containerId = body.containerId || body.container;
    if (!isObjectId(containerId)) return fail(res, 400, 'Vui lòng chọn container hợp lệ!');

    const container = await Container.findById(containerId).select('_id code deviceId status').lean();
    if (!container) return fail(res, 404, 'Container không tồn tại!');

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!isString(title, { min: 1, max: 140 })) {
      return fail(res, 400, 'Tiêu đề phiếu bảo trì không hợp lệ (1–140 ký tự)!');
    }

    const type = body.type || 'routine';
    if (!VALID_TYPES.includes(type)) return fail(res, 400, 'Loại bảo trì không hợp lệ!');

    const status = body.status || 'scheduled';
    if (!['scheduled', 'in_progress'].includes(status)) {
      return fail(res, 400, 'Trạng thái tạo mới chỉ nhận scheduled hoặc in_progress!');
    }

    let scheduledDate = new Date();
    if (body.scheduledDate) {
      const parsed = toDate(body.scheduledDate);
      if (!parsed) return fail(res, 400, 'Ngày dự kiến bảo trì không hợp lệ!');
      scheduledDate = parsed;
    }
    const nextDueDate = body.nextDueDate ? toDate(body.nextDueDate) : null;
    if (body.nextDueDate && !nextDueDate) return fail(res, 400, 'Ngày hẹn kỳ tới không hợp lệ!');

    const cost = body.cost === undefined || body.cost === '' ? 0 : Number(body.cost);
    if (!Number.isFinite(cost) || cost < 0) return fail(res, 400, 'Chi phí bảo trì phải >= 0!');

    const created = await Maintenance.create({
      container: container._id,
      deviceId: container.deviceId || '',
      containerCode: container.code || '',
      type,
      title,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 500) : '',
      sensors: cleanSensors(body.sensors),
      scheduledDate,
      startedAt: status === 'in_progress' ? new Date() : null,
      nextDueDate,
      cost: Math.round(cost),
      status,
      performedBy: typeof body.performedBy === 'string' ? body.performedBy.trim().slice(0, 100) : '',
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '',
      createdBy: req.user.id,
    });

    if (status === 'in_progress') {
      await syncContainerStatus(container._id);
    }

    const populated = await Maintenance.findById(created._id)
      .populate('container', 'code name deviceId licensePlate status')
      .populate('createdBy', 'name email')
      .lean();

    res.status(201).json({
      status: 'success',
      message:
        status === 'in_progress'
          ? `Đã mở phiếu và chuyển "${container.code}" sang trạng thái bảo trì`
          : `Đã tạo lịch bảo trì cho "${container.code}"`,
      data: populated,
    });
  } catch (error) {
    serverError(res, 'createMaintenance', error);
  }
};

// 3. Cập nhật thông tin hoặc chuyển trạng thái phiếu bảo trì
exports.updateMaintenance = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID phiếu bảo trì không hợp lệ!');

    const doc = await Maintenance.findById(id);
    if (!doc) return fail(res, 404, 'Phiếu bảo trì không tồn tại!');

    const body = req.body || {};
    const prevStatus = doc.status;

    if (body.title !== undefined) {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (!isString(title, { min: 1, max: 140 })) return fail(res, 400, 'Tiêu đề không hợp lệ!');
      doc.title = title;
    }
    if (body.type !== undefined) {
      if (!VALID_TYPES.includes(body.type)) return fail(res, 400, 'Loại bảo trì không hợp lệ!');
      doc.type = body.type;
    }
    if (body.description !== undefined) {
      doc.description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : '';
    }
    if (body.sensors !== undefined) {
      doc.sensors = cleanSensors(body.sensors);
    }
    if (body.scheduledDate !== undefined) {
      const d = toDate(body.scheduledDate);
      if (!d) return fail(res, 400, 'Ngày dự kiến không hợp lệ!');
      doc.scheduledDate = d;
    }
    if (body.nextDueDate !== undefined) {
      if (body.nextDueDate === null || body.nextDueDate === '') {
        doc.nextDueDate = null;
      } else {
        const d = toDate(body.nextDueDate);
        if (!d) return fail(res, 400, 'Ngày hẹn kỳ tới không hợp lệ!');
        doc.nextDueDate = d;
      }
    }
    if (body.cost !== undefined) {
      const cost = body.cost === '' ? 0 : Number(body.cost);
      if (!Number.isFinite(cost) || cost < 0) return fail(res, 400, 'Chi phí không hợp lệ!');
      doc.cost = Math.round(cost);
    }
    if (body.performedBy !== undefined) {
      doc.performedBy = typeof body.performedBy === 'string' ? body.performedBy.trim().slice(0, 100) : '';
    }
    if (body.notes !== undefined) {
      doc.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
    }

    if (body.status !== undefined) {
      if (!VALID_STATUSES.includes(body.status)) return fail(res, 400, 'Trạng thái không hợp lệ!');
      if (['completed', 'cancelled'].includes(prevStatus) && body.status !== prevStatus) {
        return fail(res, 400, `Phiếu bảo trì đã ${prevStatus === 'completed' ? 'hoàn thành' : 'hủy'}, không thể đổi trạng thái!`);
      }
      doc.status = body.status;
      if (body.status === 'in_progress' && !doc.startedAt) {
        doc.startedAt = new Date();
      } else if (body.status === 'completed') {
        if (!doc.startedAt) doc.startedAt = new Date();
        if (!doc.completedDate) doc.completedDate = new Date();
      }
    }

    await doc.save();

    if (doc.status !== prevStatus || doc.status === 'in_progress' || prevStatus === 'in_progress') {
      await syncContainerStatus(doc.container);
    }

    const updated = await Maintenance.findById(doc._id)
      .populate('container', 'code name deviceId licensePlate status')
      .populate('createdBy', 'name email')
      .lean();

    res.json({
      status: 'success',
      message: 'Đã cập nhật phiếu bảo trì',
      data: updated,
    });
  } catch (error) {
    serverError(res, 'updateMaintenance', error);
  }
};

// 4. Admin xóa phiếu bảo trì
exports.deleteMaintenance = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID phiếu bảo trì không hợp lệ!');

    const deleted = await Maintenance.findByIdAndDelete(id).lean();
    if (!deleted) return fail(res, 404, 'Phiếu bảo trì không tồn tại!');

    if (deleted.status === 'in_progress') {
      await syncContainerStatus(deleted.container);
    }

    res.json({ status: 'success', message: `Đã xóa phiếu "${deleted.title}"` });
  } catch (error) {
    serverError(res, 'deleteMaintenance', error);
  }
};
