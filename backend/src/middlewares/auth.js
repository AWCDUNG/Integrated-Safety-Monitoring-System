const Role = require('../models/role');
const User = require('../models/user');
const { redisGet, redisSet, redisDel } = require('../config/redis');
const { verifyJwt } = require('../utils/jwt');
const { createModuleLogger } = require('../utils/logger');

const log = createModuleLogger('authMiddleware');

const STATE_TTL = 60;  // giây: khóa user / đổi role có hiệu lực trong tối đa 60s
const ROLE_TTL = 300;

// Trạng thái user hiện tại: { a: isActive, r: roleId, v: tokenVersion } (cache Redis, fallback MongoDB)
const getUserState = async (userId) => {
  const key = `user:state:${userId}`;
  const cached = await redisGet(key);
  if (cached && typeof cached.v === 'number') return cached;

  const u = await User.findById(userId).select('isActive role tokenVersion').lean();
  if (!u) return null;

  const state = {
    a: !!u.isActive,
    r: u.role ? String(u.role) : null,
    v: Number(u.tokenVersion) || 0,
  };
  await redisSet(key, state, STATE_TTL);
  return state;
};

const getRoleName = async (roleId) => {
  const key = `role:${roleId}`;
  const cached = await redisGet(key);
  if (cached) return cached;

  const role = await Role.findById(roleId).select('name').lean();
  if (!role) return null;
  await redisSet(key, role.name, ROLE_TTL);
  return role.name;
};

// Gọi khi Admin khóa user / đổi role để có hiệu lực ngay
const invalidateUserState = (userId) => redisDel(`user:state:${userId}`);

// ===== 1. Xác thực JWT + kiểm tra user còn hoạt động =====
const verifyToken = async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ code: 'NO_TOKEN', message: 'Chưa đăng nhập (thiếu Bearer token).' });
  }

  let decoded;
  try {
    decoded = verifyJwt(token);
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      code: expired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
      message: expired ? 'Token đã hết hạn. Vui lòng đăng nhập lại!' : 'Token không hợp lệ.'
    });
  }

  try {
    const state = await getUserState(decoded.id);
    if (!state) {
      return res.status(401).json({ code: 'USER_NOT_FOUND', message: 'Tài khoản không tồn tại.' });
    }
    if (!state.a) {
      return res.status(403).json({ code: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị vô hiệu hóa!' });
    }
    if (Number(decoded.tv || 0) < Number(state.v || 0)) {
      return res.status(401).json({ code: 'TOKEN_INVALID', message: 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại!' });
    }
    // Role lấy từ DB (không tin role cũ trong token)
    req.user = { ...decoded, role: state.r };
  } catch (err) {
    log.error({ err }, 'verify_token_error');
    return res.status(500).json({ message: 'Lỗi hệ thống khi xác thực.' });
  }
  next();
};

// ===== 2. Phân quyền RBAC =====
const checkRole = (allowedRoles) => async (req, res, next) => {
  try {
    const roleId = req.user && req.user.role;
    if (!roleId) return res.status(403).json({ message: 'Tài khoản chưa được cấp chức vụ!' });

    const roleName = await getRoleName(roleId);
    if (!roleName) return res.status(403).json({ message: 'Chức vụ không tồn tại trong hệ thống!' });

    if (!allowedRoles.includes(roleName)) {
      return res.status(403).json({ message: 'Bạn không có quyền thực hiện thao tác này.' });
    }

    req.user.roleName = roleName;
    next();
  } catch (error) {
    log.error({ err: error }, 'check_role_error');
    res.status(500).json({ message: 'Lỗi hệ thống khi kiểm tra quyền truy cập.' });
  }
};

module.exports = { verifyToken, checkRole, getUserState, getRoleName, invalidateUserState };