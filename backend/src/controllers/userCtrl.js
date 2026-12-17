// File: src/controllers/userCtrl.js
// Quản lý tài khoản Người dùng & Hồ sơ Tài xế (Chỉ Admin cao nhất)
const bcrypt = require('bcryptjs');
const User = require('../models/user');
const Role = require('../models/role');
const Container = require('../models/container');
const Alert = require('../models/alert');
const { invalidateUserState } = require('../middlewares/auth');
const { getOnlineUserIds, isUserOnline } = require('../services/socketHandlers');
const { redisDel } = require('../config/redis');
const { isObjectId, isString, isEmail, normEmail, toDate } = require('../utils/validate');
const { createServerError } = require('../utils/logger');

const BCRYPT_COST = 12;
const VALID_ROLES = ['Admin', 'Driver', 'Guest'];
const DEMO_GUEST_EMAIL = 'guest@container.local';

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });
const serverError = createServerError('userCtrl');

function cleanDriverProfile(raw = {}, existing = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const str = (k, max) =>
    src[k] !== undefined ? String(src[k] || '').trim().slice(0, max) : (existing[k] || '');
  const dt = (k, label) => {
    if (src[k] === undefined) return { value: existing[k] || null };
    if (src[k] === null || src[k] === '') return { value: null };
    const parsed = toDate(src[k]);
    if (!parsed) return { error: `${label} không hợp lệ!` };
    return { value: parsed };
  };

  const lic = dt('licenseExpiry', 'Ngày hết hạn bằng lái');
  if (lic.error) return { error: lic.error };
  const haz = dt('hazmatCertExpiry', 'Ngày hết hạn chứng chỉ nguy hiểm');
  if (haz.error) return { error: haz.error };

  return {
    value: {
      phone: str('phone', 20),
      licenseNumber: str('licenseNumber', 40),
      licenseClass: str('licenseClass', 20),
      licenseExpiry: lic.value,
      hazmatCertNumber: str('hazmatCertNumber', 40),
      hazmatCertExpiry: haz.value,
      emergencyContact: str('emergencyContact', 100),
      notes: str('notes', 300),
    },
  };
}

function parseBoolInput(v) {
  if (typeof v === 'boolean') return v;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return null;
}

function disconnectUserSockets(io, userId) {
  if (!io) return;
  io.in(`user:${String(userId)}`).disconnectSockets(true);
}

// ==========================================
// 1. DANH SÁCH NGƯỜI DÙNG (Admin)
// ==========================================
exports.getAllUsers = async (req, res) => {
  try {
    const { role: roleFilter, status, search } = req.query;
    const filter = {};

    if (roleFilter && VALID_ROLES.includes(roleFilter)) {
      const roleDoc = await Role.findOne({ name: roleFilter }).select('_id').lean();
      if (!roleDoc) return res.json({ status: 'success', data: [] });
      filter.role = roleDoc._id;
    }

    if (status === 'active') filter.isActive = true;
    else if (status === 'inactive') filter.isActive = false;

    if (search && typeof search === 'string' && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { 'driverProfile.phone': rx }];
    }

    const [users, assignedContainers] = await Promise.all([
      User.find(filter)
        .populate('role', 'name description')
        .sort({ createdAt: -1 })
        .lean(),
      Container.find({ assignedDriver: { $ne: null } })
        .select('_id code name deviceId licensePlate status assignedDriver')
        .lean(),
    ]);

    const [onlineSet, byDriver] = [
      await getOnlineUserIds(),
      new Map(assignedContainers.map((c) => [String(c.assignedDriver), c])),
    ];
    const data = users.map((u) => {
      const uid = String(u._id);
      return {
        ...u,
        roleName: u.role?.name || 'Unknown',
        isOnline: onlineSet.has(uid),
        assignedContainer: byDriver.get(uid) || null,
      };
    });

    res.json({ status: 'success', data });
  } catch (error) {
    serverError(res, 'getAllUsers', error);
  }
};

// ==========================================
// 2. ADMIN TẠO TÀI KHOẢN MỚI (Admin/Driver/Guest)
// ==========================================
exports.createUser = async (req, res) => {
  try {
    const body = req.body || {};
    const { name, email: rawEmail, password, roleName = 'Driver', isActive = true, driverProfile } = body;
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const email = typeof rawEmail === 'string' ? normEmail(rawEmail) : '';

    if (!isString(cleanName, { max: 100 })) return fail(res, 400, 'Họ tên không hợp lệ (1–100 ký tự)!');
    if (!isEmail(email)) return fail(res, 400, 'Email không hợp lệ!');
    if (!isString(password, { min: 8, max: 72 })) return fail(res, 400, 'Mật khẩu phải từ 8 đến 72 ký tự!');
    if (!VALID_ROLES.includes(roleName)) return fail(res, 400, 'Vai trò không hợp lệ!');

    const activeFlag = parseBoolInput(isActive);
    if (activeFlag === null) return fail(res, 400, 'Trạng thái kích hoạt không hợp lệ!');

    let profileData;
    if (roleName === 'Driver') {
      const cleaned = cleanDriverProfile(driverProfile);
      if (cleaned.error) return fail(res, 400, cleaned.error);
      profileData = cleaned.value;
    }

    if (await User.exists({ email })) return fail(res, 409, 'Email này đã được sử dụng!');

    const roleDoc = await Role.findOne({ name: roleName }).select('_id name').lean();
    if (!roleDoc) return fail(res, 500, 'Vai trò chưa được cấu hình trong DB!');

    const hashedPassword = await bcrypt.hash(password, BCRYPT_COST);

    let created;
    try {
      created = await User.create({
        name: cleanName,
        email,
        password: hashedPassword,
        role: roleDoc._id,
        isActive: activeFlag,
        driverProfile: profileData,
      });
    } catch (err) {
      if (err.code === 11000) return fail(res, 409, 'Email này đã được sử dụng!');
      throw err;
    }

    const userObj = created.toObject();
    delete userObj.password;
    userObj.role = roleDoc;
    userObj.roleName = roleDoc.name;

    res.status(201).json({
      status: 'success',
      message: `Đã tạo tài khoản "${created.name}" (${roleDoc.name})`,
      data: userObj,
    });
  } catch (error) {
    serverError(res, 'createUser', error);
  }
};

// ==========================================
// 3. ADMIN CẬP NHẬT NGƯỜI DÙNG (Quyền / Khóa / Tên / Hồ sơ)
// ==========================================
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID người dùng không hợp lệ!');

    const user = await User.findById(id).populate('role', 'name');
    if (!user) return fail(res, 404, 'Người dùng không tồn tại!');

    const body = req.body || {};
    const isSelf = String(id) === String(req.user.id);
    const oldRoleName = user.role?.name;

    if (body.name !== undefined) {
      const cleanName = typeof body.name === 'string' ? body.name.trim() : '';
      if (!isString(cleanName, { max: 100 })) return fail(res, 400, 'Họ tên không hợp lệ!');
      user.name = cleanName;
    }

    if (user.email === DEMO_GUEST_EMAIL && body.roleName !== undefined && body.roleName !== 'Guest') {
      return fail(res, 400, 'Tài khoản Khách dùng thử mặc định luôn giữ vai trò Guest!');
    }
    let nextRoleName = oldRoleName;
    if (body.roleName !== undefined) {
      if (!VALID_ROLES.includes(body.roleName)) return fail(res, 400, 'Vai trò không hợp lệ!');
      if (isSelf && body.roleName !== 'Admin') {
        return fail(res, 400, 'Không thể tự hạ quyền tài khoản Admin đang đăng nhập!');
      }
      const roleDoc = await Role.findOne({ name: body.roleName }).select('_id name').lean();
      if (!roleDoc) return fail(res, 500, 'Vai trò chưa được cấu hình!');
      user.role = roleDoc._id;
      nextRoleName = roleDoc.name;
    }

    if (body.isActive !== undefined) {
      const nextActive = parseBoolInput(body.isActive);
      if (nextActive === null) return fail(res, 400, 'Trạng thái kích hoạt không hợp lệ!');
      if (isSelf && nextActive === false) {
        return fail(res, 400, 'Không thể tự khóa tài khoản đang đăng nhập!');
      }
      user.isActive = nextActive;
    }

    if (body.driverProfile !== undefined) {
      const cleaned = cleanDriverProfile(body.driverProfile, user.driverProfile?.toObject?.() || {});
      if (cleaned.error) return fail(res, 400, cleaned.error);
      user.driverProfile = cleaned.value;
    }

    await user.save();
    await invalidateUserState(id);

    const io = req.app?.get?.('io');

    // Nếu bị đổi từ Driver sang role khác hoặc bị khóa → gỡ khỏi xe hiện tại (nếu đang gán)
    if (oldRoleName === 'Driver' && (nextRoleName !== 'Driver' || !user.isActive)) {
      const c = await Container.findOneAndUpdate(
        { assignedDriver: id },
        { $set: { assignedDriver: null } }
      ).lean();
      if (io && c?.deviceId) io.in(`user:${id}`).socketsLeave(`device:${c.deviceId}`);
      if (c?.deviceId) await redisDel(['containers:active_ids', 'containers:all_ids', `latest:${c.deviceId}`]).catch(() => {});
    }

    // Bị khóa hoặc đổi role → ngắt socket để phiên kế tiếp vào đúng room quyền mới
    if (!user.isActive || oldRoleName !== nextRoleName) {
      disconnectUserSockets(io, id);
    }

    const updated = await User.findById(id).populate('role', 'name description').lean();
    updated.roleName = updated.role?.name || 'Unknown';
    updated.isOnline = await isUserOnline(id);

    res.json({
      status: 'success',
      message: `Đã cập nhật tài khoản "${updated.name}"`,
      data: updated,
    });
  } catch (error) {
    serverError(res, 'updateUser', error);
  }
};

// ==========================================
// 4. ADMIN ĐẶT LẠI MẬT KHẨU CHO NGƯỜI DÙNG
// ==========================================
exports.resetUserPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { password } = req.body || {};
    if (!isObjectId(id)) return fail(res, 400, 'ID người dùng không hợp lệ!');
    if (!isString(password, { min: 8, max: 72 })) return fail(res, 400, 'Mật khẩu mới phải từ 8 đến 72 ký tự!');

    const existing = await User.findById(id).select('name email').lean();
    if (!existing) return fail(res, 404, 'Người dùng không tồn tại!');
    if (existing.email === DEMO_GUEST_EMAIL) {
      return fail(res, 403, 'Tài khoản Khách dùng thử công cộng không sử dụng mật khẩu riêng!');
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_COST);
    const user = await User.findByIdAndUpdate(
      id,
      { $set: { password: hashedPassword }, $inc: { tokenVersion: 1 } }
    ).select('name email').lean();
    if (!user) return fail(res, 404, 'Người dùng không tồn tại!');

    await invalidateUserState(id);
    disconnectUserSockets(req.app?.get?.('io'), id);

    res.json({ status: 'success', message: `Đã đặt lại mật khẩu cho "${user.name}"` });
  } catch (error) {
    serverError(res, 'resetUserPassword', error);
  }
};

// ==========================================
// 5. ADMIN XÓA NGƯỜI DÙNG
// ==========================================
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID người dùng không hợp lệ!');
    if (String(id) === String(req.user.id)) return fail(res, 400, 'Không thể tự xóa tài khoản đang đăng nhập!');

    const target = await User.findById(id).select('name email').lean();
    if (!target) return fail(res, 404, 'Người dùng không tồn tại!');
    if (target.email === DEMO_GUEST_EMAIL) {
      return fail(res, 400, 'Không thể xóa tài khoản Khách dùng thử mặc định (bạn có thể bấm Khóa nếu muốn tạm tắt chế độ Khách)!');
    }
    const user = await User.findByIdAndDelete(id).select('name email').lean();

    await Container.updateMany({ assignedDriver: id }, { $set: { assignedDriver: null } });
    await Promise.allSettled([invalidateUserState(id), redisDel(['containers:active_ids', 'containers:all_ids'])]);
    disconnectUserSockets(req.app.get('io'), id);

    res.json({ status: 'success', message: `Đã xóa tài khoản "${user.name}"` });
  } catch (error) {
    serverError(res, 'deleteUser', error);
  }
};

// ==========================================
// 6. DANH SÁCH TÀI XẾ CHI TIẾT (Admin + Manager)
// ==========================================
exports.getDrivers = async (req, res) => {
  try {
    const driverRole = await Role.findOne({ name: 'Driver' }).select('_id').lean();
    if (!driverRole) return res.json({ status: 'success', data: [] });

    const [drivers, containers] = await Promise.all([
      User.find({ role: driverRole._id }).sort({ createdAt: -1 }).lean(),
      Container.find({ assignedDriver: { $ne: null } })
        .select('_id code name deviceId licensePlate status assignedDriver')
        .lean(),
    ]);

    const containerByDriver = new Map(containers.map((c) => [String(c.assignedDriver), c]));
    const assignedDevIds = containers.map((c) => c.deviceId).filter(Boolean);

    let alertStatsByDev = new Map();
    if (assignedDevIds.length) {
      const agg = await Alert.aggregate([
        { $match: { deviceId: { $in: assignedDevIds } } },
        {
          $group: {
            _id: '$deviceId',
            totalAlerts: { $sum: 1 },
            activeAlerts: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          },
        },
      ]);
      alertStatsByDev = new Map(agg.map((r) => [r._id, r]));
    }

    const onlineSet = await getOnlineUserIds();
    const data = drivers.map((d) => {
      const uid = String(d._id);
      const c = containerByDriver.get(uid) || null;
      const stats = c ? alertStatsByDev.get(c.deviceId) : null;
      return {
        _id: d._id,
        name: d.name,
        email: d.email,
        isActive: d.isActive,
        createdAt: d.createdAt,
        driverProfile: d.driverProfile || {},
        isOnline: onlineSet.has(uid),
        assignedContainer: c,
        totalAlerts: stats?.totalAlerts || 0,
        activeAlerts: stats?.activeAlerts || 0,
      };
    });

    res.json({ status: 'success', data });
  } catch (error) {
    serverError(res, 'getDrivers', error);
  }
};

// ==========================================
// 7. CẬP NHẬT HỒ SƠ TÀI XẾ (Admin)
// ==========================================
exports.updateDriverProfile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID tài xế không hợp lệ!');

    const user = await User.findById(id).populate('role', 'name');
    if (!user) return fail(res, 404, 'Tài xế không tồn tại!');
    if (user.role?.name !== 'Driver') return fail(res, 400, 'Người dùng này không phải tài xế!');

    const body = req.body || {};
    if (body.name !== undefined) {
      const cleanName = typeof body.name === 'string' ? body.name.trim() : '';
      if (!isString(cleanName, { max: 100 })) return fail(res, 400, 'Họ tên không hợp lệ!');
      user.name = cleanName;
    }
    if (body.isActive !== undefined) {
      user.isActive = Boolean(body.isActive);
    }

    const profileInput = body.driverProfile !== undefined ? body.driverProfile : body;
    user.driverProfile = cleanDriverProfile(profileInput, user.driverProfile?.toObject?.() || {});

    await user.save();
    await invalidateUserState(id);
    if (!user.isActive) disconnectUserSockets(req.app.get('io'), id);

    res.json({
      status: 'success',
      message: `Đã cập nhật hồ sơ tài xế "${user.name}"`,
      data: user,
    });
  } catch (error) {
    serverError(res, 'updateDriverProfile', error);
  }
};
