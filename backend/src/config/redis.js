// File: src/config/redis.js
// Redis Singleton Client — Dùng chung toàn bộ backend
// Package: redis v5 (đã có trong package.json)
// Redis singleton (node-redis v5). Server không chết nếu Redis tắt; client tự kết nối lại nền.
const { createClient } = require('redis');

let client = null;

const connectRedis = async () => {
  if (client) return;
  const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

  client = createClient({
    url,
    socket: {
      // Thử lại vô hạn, tối đa 10s giữa các lần — Redis bật lại sau vẫn dùng được
      reconnectStrategy: (retries) => Math.min(retries * 500, 10000),
      connectTimeout: 5000,
    },
  });

  client.on('ready', () => console.log(`[Redis] ✅ Sẵn sàng: ${url}`));
  client.on('error', (err) => console.error('[Redis] ❌ Lỗi:', err.message));
  client.on('reconnecting', () => console.warn('[Redis] 🔄 Đang kết nối lại...'));
  client.on('end', () => console.warn('[Redis] 🔌 Kết nối đã đóng.'));

  // Chờ tối đa 5s rồi cho server chạy tiếp (connect() sẽ không resolve nếu Redis tắt)
  const connecting = client.connect().catch((err) => {
    console.error('[Redis] ❌ Không thể kết nối:', err.message);
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, 5000));
  await Promise.race([connecting, timeout]);

  if (!isReady()) {
    console.warn('[Redis] ⚠️ Chưa kết nối — server chạy không cache, sẽ tự thử lại nền.');
  }
};

const getClient = () => client;

const isReady = () => !!client && client.isReady;

const parse = (val) => {
  if (val === null || val === undefined) return null;
  try { return JSON.parse(val); } catch { return null; }
};

// GET + parse JSON. null nếu không có key hoặc Redis lỗi
const redisGet = async (key) => {
  if (!isReady()) return null;
  try {
    return parse(await client.get(key));
  } catch (err) {
    console.error(`[Redis] redisGet(${key}) lỗi:`, err.message);
    return null;
  }
};

// SET JSON. ttlSeconds = 0 → không hết hạn
const redisSet = async (key, value, ttlSeconds = 0) => {
  if (!isReady()) return;
  try {
    const serialized = JSON.stringify(value);
    if (ttlSeconds > 0) await client.setEx(key, ttlSeconds, serialized);
    else await client.set(key, serialized);
  } catch (err) {
    console.error(`[Redis] redisSet(${key}) lỗi:`, err.message);
  }
};

const redisDel = async (...keys) => {
  const flat = keys.flat();
  if (!isReady() || flat.length === 0) return;
  try {
    await client.del(flat);
  } catch (err) {
    console.error(`[Redis] redisDel(${flat}) lỗi:`, err.message);
  }
};

// Xóa theo pattern bằng SCAN (an toàn hơn KEYS). VD: redisDelPattern('latest:*')
const redisDelPattern = async (pattern) => {
  if (!isReady()) return 0;
  try {
    let cursor = '0';
    let deleted = 0;
    do {
      const result = await client.scan(cursor, { MATCH: pattern, COUNT: 100 });
      cursor = String(result.cursor);
      if (result.keys.length > 0) {
        await client.del(result.keys);
        deleted += result.keys.length;
      }
    } while (cursor !== '0');
    return deleted;
  } catch (err) {
    console.error(`[Redis] redisDelPattern(${pattern}) lỗi:`, err.message);
    return 0;
  }
};

// MGET: 1 round-trip cho N key
const redisMGet = async (keys) => {
  if (!isReady() || keys.length === 0) return keys.map(() => null);
  try {
    const values = await client.mGet(keys);
    return values.map(parse);
  } catch (err) {
    console.error('[Redis] redisMGet lỗi:', err.message);
    return keys.map(() => null);
  }
};

module.exports = {
  connectRedis,
  getClient,
  isReady,
  redisGet,
  redisSet,
  redisDel,
  redisDelPattern,
  redisMGet,
};
