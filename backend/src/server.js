require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const { connectRedis, getClient, isReady, onRedisReady, attachSocketRedisAdapter } = require('./config/redis');
const { apiLimiter } = require('./middlewares/rateLimiter');
const { verifyToken } = require('./middlewares/auth');
const { verifyMetricsAccess } = require('./middlewares/metricsAuth');
const { setupSocket, getOnlineUserIds, cleanupInstancePresence } = require('./services/socketHandlers');
const { createModuleLogger, httpLoggerMiddleware } = require('./utils/logger');
const { recordHttpRequest, setStatusProviders, renderMetrics, getContentType } = require('./services/metrics');

const authRoutes = require('./routes/auth');
const containerRoutes = require('./routes/container');
const deviceDataRoutes = require('./routes/deviceData');
const chatRoutes = require('./routes/chat');
const alertRoutes = require('./routes/alert');
const userRoutes = require('./routes/user');
const driverRoutes = require('./routes/driver');
const maintenanceRoutes = require('./routes/maintenance');
const scheduleRoutes = require('./routes/schedule');
const reportRoutes = require('./routes/report');
const uploadRoutes = require('./routes/upload');
const roadHazardRoutes = require('./routes/roadHazard');
const docsRoutes = require('./routes/docs');
const { serveFile, cleanupExpiredUploads } = require('./controllers/uploadCtrl');

const log = createModuleLogger('server');
const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);

// ==========================================
// 1. CORS
// ==========================================
const configuredOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',').map(s => s.trim()).filter(Boolean);

const allowLan = !isProd || process.env.ALLOW_LAN_ORIGINS === 'true';
const LAN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/;

if (isProd && configuredOrigins.includes('*')) {
  log.warn('cors_wildcard_in_production');
}

const isCorsOriginAllowed = (origin, callback) => {
  if (!origin) return callback(null, true); // ESP32, mobile, curl
  if (configuredOrigins.includes('*') || configuredOrigins.includes(origin)) return callback(null, true);
  if (allowLan && LAN_REGEX.test(origin)) return callback(null, true);
  return callback(null, false);
};

app.use(helmet({ hsts: false }));
app.use(cors({ origin: isCorsOriginAllowed, credentials: true }));

// ==========================================
// 2. Socket.IO + Observability Status Providers
// ==========================================
const io = new Server(server, {
  cors: { origin: isCorsOriginAllowed, methods: ['GET', 'POST'], credentials: true },
  transports: ['websocket', 'polling'],
  allowUpgrades: true,
  perMessageDeflate: { threshold: 256 },
  pingInterval: 10000,
  pingTimeout: 5000,
  maxHttpBufferSize: 1e6
});

app.set('io', io);
setupSocket(io);

setStatusProviders({
  getMongoUp: () => mongoose.connection.readyState === 1,
  getRedisUp: isReady,
  getOnlineUsersCount: async () => (await getOnlineUserIds()).size,
});

// ==========================================
// 3. Middleware cơ bản + Structured Logging & HTTP Metrics
// ==========================================
app.use(compression());
const globalJsonParser = express.json({ limit: '1mb' });
app.use((req, res, next) => {
  if (req.originalUrl && req.originalUrl.startsWith('/api/uploads')) return next();
  return globalJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(httpLoggerMiddleware({ onFinish: recordHttpRequest }));

// ==========================================
// 4. Routes (Health, Prometheus Metrics & API)
// ==========================================
app.get('/api/health', (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'ok' : 'degraded',
    mongodb: dbReady ? 'connected' : 'disconnected',
    redis: isReady() ? 'ready' : 'offline',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

const metricsHandler = async (req, res, next) => {
  try {
    const body = await renderMetrics();
    res.setHeader('Content-Type', getContentType());
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(body);
  } catch (err) {
    next(err);
  }
};

app.get('/metrics', verifyMetricsAccess, metricsHandler);
app.get('/api/metrics', verifyMetricsAccess, metricsHandler);
app.use('/api', apiLimiter, docsRoutes);

app.use('/api/auth', apiLimiter, authRoutes);
app.use('/api/containers', apiLimiter, containerRoutes);
app.use('/api/chat', apiLimiter, chatRoutes);
app.use('/api/alerts', apiLimiter, alertRoutes);
app.use('/api/users', apiLimiter, userRoutes);
app.use('/api/drivers', apiLimiter, driverRoutes);
app.use('/api/maintenance', apiLimiter, maintenanceRoutes);
app.use('/api/schedules', apiLimiter, scheduleRoutes);
app.use('/api/reports', apiLimiter, reportRoutes);
app.use('/api/uploads', apiLimiter, uploadRoutes);
app.use('/api/road-hazards', apiLimiter, roadHazardRoutes);
app.get('/uploads/:filename', apiLimiter, verifyToken, serveFile);
app.use('/api/device-data', deviceDataRoutes);

app.get('/', (req, res) => {
  res.json({
    status: 'success',
    message: 'Container Monitoring Backend is running smoothly!',
    uptime: Math.floor(process.uptime()) + 's',
    timestamp: new Date().toISOString()
  });
});

// ==========================================
// 5. 404 + Error Handler
// ==========================================
app.use((req, res) => {
  res.status(404).json({ status: 'error', message: 'Không tìm thấy đường dẫn.' });
});

app.use((err, req, res, next) => {
  const errLogger = req.log || log;
  errLogger.error({ err, path: req.originalUrl, method: req.method }, 'unhandled_express_error');
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    status: 'error',
    message: isProd && status === 500 ? 'Lỗi server nội bộ.' : err.message
  });
});

// ==========================================
// 6. Khởi động + tắt êm
// ==========================================
let redisAdapterSub = null;

const start = async () => {
  try {
    await connectDB();
    const { seedRolesAndAdmin } = require('./scripts/seedRoles');
    await seedRolesAndAdmin();
  } catch (err) {
    log.error({ err }, 'mongodb_startup_failed');
    process.exit(1);
  }

  onRedisReady(() => {
    attachSocketRedisAdapter(io)
      .then((sub) => { if (sub) redisAdapterSub = sub; })
      .catch(() => {});
  });

  try {
    await connectRedis();
    redisAdapterSub = await attachSocketRedisAdapter(io);
  } catch (err) {
    log.warn({ err: err.message }, 'redis_startup_fallback');
  }

  cleanupExpiredUploads().catch(() => {});
  const uploadCleanupTimer = setInterval(() => cleanupExpiredUploads().catch(() => {}), 24 * 60 * 60 * 1000);
  uploadCleanupTimer.unref();

  server.listen(PORT, '0.0.0.0', () => {
    log.info(
      {
        port: Number(PORT),
        mode: isProd ? 'production' : 'development',
        redisAdapter: !!redisAdapterSub,
      },
      'backend_server_started'
    );
  });
};

let shuttingDown = false;
const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info({ signal }, 'server_shutting_down');
  const force = setTimeout(() => process.exit(1), 10000);
  force.unref();

  try {
    await cleanupInstancePresence().catch(() => {});
    await new Promise((resolve) => io.close(resolve));
    await new Promise((resolve) => server.close(resolve));
    if (redisAdapterSub) {
      await redisAdapterSub.quit().catch(() => {});
    }
    const redisClient = getClient();
    if (redisClient && isReady()) {
      await redisClient.quit().catch(() => {});
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close().catch(() => {});
    }
    process.exit(0);
  } catch (err) {
    log.error({ err }, 'server_shutdown_error');
    process.exit(1);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => log.error({ reason }, 'unhandled_rejection'));
process.on('uncaughtException', (err) => {
  log.fatal({ err }, 'uncaught_exception');
  shutdown('uncaughtException');
});

start();
