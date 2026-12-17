// File: src/config/redis.js
// Redis Singleton Client — Dùng chung toàn bộ backend
// Package: redis v5 (đã có trong package.json)
// Redis singleton (node-redis v5). Server không chết nếu Redis tắt; client tự kết nối lại nền.
const { createClient } = require('redis');
const { createModuleLogger } = require('../utils/logger');

const log = createModuleLogger('redis');
let client = null;
const readyCallbacks = new Set();
let adapterSubClient = null;
let adapterAttachPromise = null;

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

  client.on('ready', () => {
    log.info({ url }, 'redis_ready');
    for (const cb of readyCallbacks) {
      try {
        cb(client);
      } catch (err) {
        log.error({ err: err.message }, 'redis_ready_hook_error');
      }
    }
  });
  client.on('error', (err) => log.error({ err: err.message }, 'redis_error'));
  client.on('reconnecting', () => log.warn('redis_reconnecting'));
  client.on('end', () => log.warn('redis_closed'));

  // Chờ tối đa 5s rồi cho server chạy tiếp (connect() sẽ không resolve nếu Redis tắt)
  const connecting = client.connect().catch((err) => {
    log.error({ err: err.message }, 'redis_connect_failed');
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, 5000));
  await Promise.race([connecting, timeout]);

  if (!isReady()) {
    log.warn('redis_offline_fallback');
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
    log.error({ err: err.message, key }, 'redis_get_error');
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
    log.error({ err: err.message, key }, 'redis_set_error');
  }
};

const redisDel = async (...keys) => {
  const flat = keys.flat();
  if (!isReady() || flat.length === 0) return;
  try {
    await client.del(flat);
  } catch (err) {
    log.error({ err: err.message, keys: flat }, 'redis_del_error');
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
    log.error({ err: err.message, pattern }, 'redis_del_pattern_error');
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
    log.error({ err: err.message }, 'redis_mget_error');
    return keys.map(() => null);
  }
};

const onRedisReady = (cb) => {
  if (typeof cb === 'function') readyCallbacks.add(cb);
  return () => readyCallbacks.delete(cb);
};

// Gắn @socket.io/redis-adapter để đồng bộ room & broadcast giữa nhiều tiến trình Backend (idempotent)
const attachSocketRedisAdapter = async (io) => {
  if (!io || !isReady() || !client) return null;
  if (adapterSubClient && adapterSubClient.isReady) return adapterSubClient;
  if (adapterAttachPromise) return adapterAttachPromise;

  adapterAttachPromise = (async () => {
    let subClient = null;
    try {
      const { createAdapter } = require('@socket.io/redis-adapter');
      subClient = client.duplicate();
      subClient.on('error', (err) => log.error({ err: err.message }, 'redis_adapter_sub_error'));
      await subClient.connect();
      io.adapter(createAdapter(client, subClient));
      adapterSubClient = subClient;
      log.info('socket_redis_adapter_attached');
      return subClient;
    } catch (err) {
      log.warn({ err: err.message }, 'socket_redis_adapter_fallback_memory');
      if (subClient) {
        await subClient.quit().catch(() => {});
      }
      return null;
    } finally {
      adapterAttachPromise = null;
    }
  })();

  return adapterAttachPromise;
};

module.exports = {
  connectRedis,
  getClient,
  isReady,
  onRedisReady,
  redisGet,
  redisSet,
  redisDel,
  redisDelPattern,
  redisMGet,
  attachSocketRedisAdapter,
};
