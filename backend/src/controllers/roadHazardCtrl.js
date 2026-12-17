// File: src/controllers/roadHazardCtrl.js
const RoadHazard = require('../models/roadHazard');
const User = require('../models/user');
const { isObjectId } = require('../utils/validate');
const { createServerError } = require('../utils/logger');

const serverError = createServerError('roadHazardCtrl');

const CATEGORY_LABELS = {
  congestion: 'Kẹt xe / Ùn tắc',
  accident: 'Tai nạn giao thông',
  flood: 'Ngập nước / Đường xấu',
  construction: 'Đang thi công / Rào chắn',
  weight_limit: 'Cấm tải / Cầu yếu / Cấm giờ',
};

const MAX_ACTIVE_PER_DRIVER = 5;

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });

exports.getActiveHazards = async (req, res) => {
  try {
    const now = new Date();
    const list = await RoadHazard.find({
      status: 'active',
      expiresAt: { $gt: now },
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ status: 'success', count: list.length, data: list });
  } catch (err) {
    serverError(res, 'list', err);
  }
};

exports.createRoadHazard = async (req, res) => {
  try {
    const body = req.body || {};
    const category = CATEGORY_LABELS[body.category] ? body.category : 'congestion';
    const severity = body.severity === 'danger' ? 'danger' : 'warning';

    const lat = Number(body.latitude);
    const lng = Number(body.longitude);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 ||
      (lat === 0 && lng === 0)
    ) {
      return fail(res, 400, 'Tọa độ sự cố trên bản đồ không hợp lệ!');
    }

    const rawTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const title = rawTitle || CATEGORY_LABELS[category];
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';

    const rawRadius = Number(body.radiusKm);
    const radiusKm = Number.isFinite(rawRadius)
      ? Math.min(Math.max(rawRadius, 0.2), 5)
      : severity === 'danger'
      ? 1.0
      : 0.6;

    const rawHours = Number(body.durationHours);
    const defaultHours = category === 'construction' || category === 'flood' ? 6 : 3;
    const durationHours = Number.isFinite(rawHours) ? Math.min(Math.max(rawHours, 1), 24) : defaultHours;
    const expiresAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);

    if (req.user.roleName !== 'Admin') {
      const ownActive = await RoadHazard.countDocuments({
        reportedBy: req.user.id,
        status: 'active',
        expiresAt: { $gt: new Date() },
      });
      if (ownActive >= MAX_ACTIVE_PER_DRIVER) {
        return fail(res, 429, `Mỗi tài xế chỉ có thể giữ tối đa ${MAX_ACTIVE_PER_DRIVER} điểm báo đang hiệu lực.`);
      }
    }

    const reporter = await User.findById(req.user.id).select('name').lean().catch(() => null);

    const created = await RoadHazard.create({
      category,
      severity,
      title,
      note,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      radiusKm: Number(radiusKm.toFixed(2)),
      reportedBy: req.user.id,
      reporterName: reporter?.name || '',
      reporterRole: req.user.roleName || '',
      status: 'active',
      expiresAt,
    });

    const hazard = typeof created.toObject === 'function' ? created.toObject() : created;
    const io = req.app?.get?.('io');
    if (io) {
      io.emit('roadHazard:updated', { action: 'created', hazard });
    }

    res.status(201).json({
      status: 'success',
      message: 'Đã ghim cảnh báo sự cố giao thông lên bản đồ đội xe!',
      data: hazard,
    });
  } catch (err) {
    serverError(res, 'create', err);
  }
};

exports.resolveRoadHazard = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'Mã sự cố không hợp lệ!');

    const hazard = await RoadHazard.findById(id).select('reportedBy status').lean();
    if (!hazard) return fail(res, 404, 'Không tìm thấy cảnh báo sự cố này!');

    const isOwner = String(hazard.reportedBy) === String(req.user.id);
    if (req.user.roleName !== 'Admin' && !isOwner) {
      return fail(res, 403, 'Chỉ Admin hoặc người đã báo cáo mới có quyền gỡ điểm này!');
    }

    const updated = await RoadHazard.findByIdAndUpdate(
      id,
      { $set: { status: 'resolved' } },
      { new: true }
    ).lean();

    const io = req.app?.get?.('io');
    if (io) {
      io.emit('roadHazard:updated', { action: 'resolved', id: String(id) });
    }

    res.json({
      status: 'success',
      message: 'Đã đánh dấu thông đường và gỡ cảnh báo.',
      data: updated,
    });
  } catch (err) {
    serverError(res, 'resolve', err);
  }
};
