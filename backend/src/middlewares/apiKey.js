// Xác thực thiết bị IoT (ESP32) bằng header: X-API-Key
const crypto = require('crypto');
const { createModuleLogger } = require('../utils/logger');

const log = createModuleLogger('apiKey');

// So sánh constant-time (hash trước để 2 buffer luôn cùng độ dài)
const safeEqual = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

const verifyApiKey = (req, res, next) => {
  const validKey = process.env.DEVICE_API_KEY;

  if (!validKey) {
    // Production: fail-closed
    if (process.env.NODE_ENV === 'production') {
      log.error('device_api_key_missing_production');
      return res.status(500).json({
        status: 'error',
        message: 'Server chưa cấu hình xác thực thiết bị.'
      });
    }
    log.warn('device_api_key_missing_dev_bypass');
    return next();
  }

  const apiKey = req.headers['x-api-key'];

  if (!apiKey) {
    return res.status(401).json({
      status: 'error',
      message: 'Thiếu API Key. Gửi kèm header X-API-Key.'
    });
  }

  if (!safeEqual(apiKey, validKey)) {
    return res.status(403).json({ status: 'error', message: 'API Key không hợp lệ.' });
  }

  next();
};

module.exports = { verifyApiKey };