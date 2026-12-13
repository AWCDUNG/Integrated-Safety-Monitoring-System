// File: src/utils/logger.js
// Structured JSON Logger (Pino) + Request Correlation ID + Redact sensitive fields
const crypto = require('crypto');
const pino = require('pino');

const SAFE_REQ_ID_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const QUIET_SUCCESS_PATHS = ['/api/health', '/metrics', '/api/metrics', '/nginx-health'];

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers["x-api-key"]',
  'req.headers.cookie',
  'password',
  'newPassword',
  'currentPassword',
  'token',
  'otp',
  'secret',
];

function createLogger(destination, overrides = {}) {
  const defaultLevel = process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info');
  const options = {
    level: defaultLevel,
    base: {
      service: 'container-monitoring-backend',
      env: process.env.NODE_ENV || 'development',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    serializers: {
      err: pino.stdSerializers.err,
    },
    ...overrides,
  };

  return destination ? pino(options, destination) : pino(options);
}

const logger = createLogger();

function createModuleLogger(moduleName) {
  return logger.child({ module: moduleName });
}

function createServerError(moduleName, { withStatus = true, message = 'Lỗi server' } = {}) {
  const log = createModuleLogger(moduleName);
  return (res, tagOrErr, maybeErr) => {
    const hasTag = typeof tagOrErr === 'string';
    const tag = hasTag ? tagOrErr : 'handler';
    const err = hasTag ? maybeErr : tagOrErr;
    log.error({ err, tag }, `${moduleName}_${tag}_error`);
    const payload = withStatus ? { status: 'error', message } : { message };
    return res.status(500).json(payload);
  };
}

function resolveRequestId(raw) {
  return typeof raw === 'string' && SAFE_REQ_ID_RE.test(raw.trim())
    ? raw.trim()
    : crypto.randomUUID();
}

function shouldUseDebugLevel(req, statusCode) {
  if (statusCode >= 400) return false;
  const url = req.originalUrl || req.url || '';
  if (req.method === 'POST' && url.includes('/device-data')) return true;
  return QUIET_SUCCESS_PATHS.some((p) => url === p || url.startsWith(`${p}?`));
}

function httpLoggerMiddleware({ onFinish } = {}) {
  return (req, res, next) => {
    const requestId = resolveRequestId(req.headers['x-request-id']);
    req.id = requestId;
    req.log = logger.child({ requestId });
    res.setHeader('X-Request-Id', requestId);

    const startNs = process.hrtime.bigint();
    res.on('finish', () => {
      const durationSec = Number(process.hrtime.bigint() - startNs) / 1e9;
      if (typeof onFinish === 'function') {
        try {
          onFinish(req, res, durationSec);
        } catch (err) {
          req.log.error({ err }, 'http_on_finish_hook_error');
        }
      }

      const statusCode = res.statusCode;
      const level =
        statusCode >= 500 ? 'error'
          : statusCode >= 400 ? 'warn'
            : shouldUseDebugLevel(req, statusCode) ? 'debug'
              : 'info';

      const entry = {
        method: req.method,
        path: req.originalUrl || req.url,
        statusCode,
        durationMs: Number((durationSec * 1000).toFixed(2)),
        ip: req.ip,
      };
      if (req.user?.id) entry.userId = req.user.id;
      if (req.user?.roleName) entry.role = req.user.roleName;
      const devId = req.body?.deviceId || req.query?.deviceId;
      if (typeof devId === 'string' && devId) entry.deviceId = devId;

      req.log[level](entry, 'http_request');
    });

    next();
  };
}

module.exports = {
  logger,
  createLogger,
  createModuleLogger,
  createServerError,
  httpLoggerMiddleware,
};
