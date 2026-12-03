const isObjectId = (v) => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v);

const isString = (v, { min = 1, max = 255 } = {}) =>
  typeof v === 'string' && v.length >= min && v.length <= max;

const isEmail = (v) =>
  isString(v, { max: 254 }) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

const normEmail = (v) => String(v).toLowerCase().trim();

const toInt = (v, def, min, max) => {
  const n = parseInt(v, 10);
  if (Number.isNaN(n)) return def;
  return Math.min(Math.max(n, min), max);
};

const toDate = (v) => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const d = new Date(/^\d+$/.test(String(v)) ? Number(v) : v);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Chỉ cho https hoặc đường dẫn nội bộ /uploads/ | /api/uploads/ — chặn javascript:, data:
const isSafeUrl = (u) =>
  typeof u === 'string' && u.length <= 2048 &&
  (/^https:\/\//i.test(u) || /^\/uploads\//.test(u) || /^\/api\/uploads\//.test(u));

// Trả về object file đã làm sạch, hoặc null nếu không hợp lệ
const cleanFile = (f) => {
  if (!f || typeof f !== 'object' || !isSafeUrl(f.url)) return null;
  return {
    originalName: isString(f.originalName, { max: 255 }) ? f.originalName : 'file',
    url: f.url,
    size: Number.isFinite(f.size) && f.size >= 0 ? f.size : undefined,
    mimeType: isString(f.mimeType, { max: 100 }) ? f.mimeType : undefined
  };
};

module.exports = { isObjectId, isString, isEmail, normEmail, toInt, toDate, isSafeUrl, cleanFile };