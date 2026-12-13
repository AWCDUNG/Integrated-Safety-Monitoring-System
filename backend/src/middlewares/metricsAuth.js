// File: src/middlewares/metricsAuth.js
// Bảo vệ endpoint /metrics & /api/metrics:
// Cho phép: (1) Scraper nội bộ trong mạng Docker/localhost (không qua proxy công cộng),
//           (2) Bearer METRICS_TOKEN (so sánh constant-time),
//           (3) Bearer JWT của tài khoản Admin đang hoạt động.
const crypto = require('crypto');
const { verifyJwt } = require('../utils/jwt');
const { getUserState, getRoleName } = require('./auth');

const PRIVATE_IP_RE =
  /^(::1|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|::ffff:(127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+))$/;

const safeEqual = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

function isInternalDirectRequest(req) {
  if (req.headers?.['x-forwarded-for']) return false;
  const remote = String(req.socket?.remoteAddress || req.ip || '').trim();
  return PRIVATE_IP_RE.test(remote);
}

async function verifyMetricsAccess(req, res, next) {
  if (process.env.ALLOW_PUBLIC_METRICS === 'true') {
    return next();
  }

  const authHeader = String(req.headers?.authorization || '');
  const [scheme, token] = authHeader.split(' ');

  if (scheme === 'Bearer' && token) {
    const metricsToken = process.env.METRICS_TOKEN;
    if (metricsToken && metricsToken.length >= 16 && safeEqual(token, metricsToken)) {
      return next();
    }

    try {
      const decoded = verifyJwt(token);
      const state = await getUserState(decoded.id);
      if (!state || !state.a || !state.r) {
        return res.status(401).json({ status: 'error', message: 'Token không hợp lệ hoặc tài khoản đã khóa.' });
      }
      const roleName = await getRoleName(state.r);
      if (roleName !== 'Admin') {
        return res.status(403).json({ status: 'error', message: 'Chỉ Admin mới có quyền xem /metrics.' });
      }
      return next();
    } catch {
      return res.status(401).json({ status: 'error', message: 'Authorization Bearer token không hợp lệ.' });
    }
  }

  if (isInternalDirectRequest(req)) {
    return next();
  }

  return res.status(401).json({
    status: 'error',
    message: 'Cần Bearer METRICS_TOKEN hoặc JWT Admin để truy cập /metrics từ bên ngoài.',
  });
}

module.exports = { verifyMetricsAccess, isInternalDirectRequest };
