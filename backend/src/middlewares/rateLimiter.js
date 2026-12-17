// Rate limit theo IP — Redis (atomic bằng Lua), tự fallback in-memory khi Redis chết
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit'); // undefined ở v7, có ở v8+
const { getClient, isReady } = require('../config/redis');

// INCR + PEXPIRE + PTTL trong 1 lệnh nguyên tử → key không bao giờ mất TTL
const INCR_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
local pttl = redis.call('PTTL', KEYS[1])
if hits == 1 or pttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  pttl = tonumber(ARGV[1])
end
return { hits, pttl }
`;

const SAFE_DECR_SCRIPT = `
local val = redis.call('GET', KEYS[1])
if not val then return 0 end
if tonumber(val) <= 0 then
  redis.call('DEL', KEYS[1])
  return 0
end
return redis.call('DECR', KEYS[1])
`;

class HybridStore {
  constructor(prefix, windowMs) {
    this.prefix = prefix;
    this.windowMs = windowMs;
    this.mem = new Map(); // key -> { hits, resetAt }

    const timer = setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.mem) if (v.resetAt <= now) this.mem.delete(k);
    }, 60 * 1000);
    timer.unref();
  }

  _client() {
    const c = getClient();
    return c && isReady() ? c : null;
  }

  _memIncrement(key) {
    const now = Date.now();
    let entry = this.mem.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { hits: 0, resetAt: now + this.windowMs };
    }
    entry.hits += 1;
    this.mem.set(key, entry);
    return { totalHits: entry.hits, resetTime: new Date(entry.resetAt) };
  }

  async increment(key) {
    const client = this._client();
    if (client) {
      try {
        const [hits, pttl] = await client.eval(INCR_SCRIPT, {
          keys: [this.prefix + key],
          arguments: [String(this.windowMs)]
        });
        return {
          totalHits: Number(hits),
          resetTime: new Date(Date.now() + Number(pttl))
        };
      } catch {
        /* Redis lỗi → dùng in-memory */
      }
    }
    return this._memIncrement(key);
  }

  async decrement(key) {
    const entry = this.mem.get(key);
    if (entry && entry.hits > 0) entry.hits -= 1;

    const client = this._client();
    if (!client) return;
    try {
      await client.eval(SAFE_DECR_SCRIPT, { keys: [this.prefix + key], arguments: [] });
    } catch { /* bỏ qua */ }
  }

  async resetKey(key) {
    this.mem.delete(key);

    const client = this._client();
    if (!client) return;
    try { await client.del(this.prefix + key); } catch { /* bỏ qua */ }
  }
}

const makeStore = (prefix, windowMs) => new HybridStore(prefix, windowMs);

const ipKey = (req) =>
  typeof ipKeyGenerator === 'function' ? ipKeyGenerator(req.ip) : req.ip;

const emailOf = (req) =>
  String((req.body && req.body.email) || '').toLowerCase().trim();

const isProd = process.env.NODE_ENV === 'production';

// ==========================================
// 1. LOGIN — key theo IP + email, chỉ đếm request thất bại
// ==========================================
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isProd ? 5 : 50,
  store: makeStore('rl:login:', 15 * 60 * 1000),
  keyGenerator: (req) => `${ipKey(req)}|${emailOf(req)}`,
  skipSuccessfulRequests: true,
  message: {
    status: 'error',
    message: 'Quá nhiều lần đăng nhập thất bại. Vui lòng thử lại sau 15 phút.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// ==========================================
// 2. OTP — theo IP + email
// ==========================================
const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: isProd ? 5 : 50,
  store: makeStore('rl:otp:', 10 * 60 * 1000),
  keyGenerator: (req) => `${ipKey(req)}|${emailOf(req)}`,
  message: {
    status: 'error',
    message: 'Bạn đã yêu cầu OTP quá nhiều lần. Vui lòng thử lại sau 10 phút.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// ==========================================
// 3. REGISTER — theo IP
// ==========================================
const registerLimiter = rateLimit({
  windowMs: 30 * 60 * 1000,
  limit: isProd ? 5 : 50,
  store: makeStore('rl:register:', 30 * 60 * 1000),
  keyGenerator: (req) => ipKey(req),
  message: {
    status: 'error',
    message: 'Quá nhiều lần đăng ký. Vui lòng thử lại sau 30 phút.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// ==========================================
// 4. API chung — theo IP
// ==========================================
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: isProd ? 120 : 600,
  store: makeStore('rl:api:', 60 * 1000),
  keyGenerator: (req) => ipKey(req),
  message: {
    status: 'error',
    message: 'Quá nhiều request. Vui lòng chậm lại.'
  },
  standardHeaders: true,
  legacyHeaders: false
});


module.exports = { loginLimiter, otpLimiter, registerLimiter, apiLimiter };