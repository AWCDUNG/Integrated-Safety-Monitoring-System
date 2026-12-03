require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const { connectRedis, getClient, isReady } = require('./config/redis');
const { apiLimiter } = require('./middlewares/rateLimiter');
const { setupSocket } = require('./services/socketHandlers');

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
const { serveFile } = require('./controllers/uploadCtrl');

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
  console.warn('[CORS] ⚠️ FRONTEND_URL=* trên production — mọi origin đều được phép');
}

const isCorsOriginAllowed = (origin, callback) => {
  if (!origin) return callback(null, true); // ESP32, mobile, curl
  if (configuredOrigins.includes('*') || configuredOrigins.includes(origin)) return callback(null, true);
  if (allowLan && LAN_REGEX.test(origin)) return callback(null, true);
  return callback(null, false);
};

app.use(helmet());
app.use(cors({ origin: isCorsOriginAllowed, credentials: true }));

// ==========================================
// 2. Socket.IO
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

// ★ Socket.IO handlers đã được tách ra services/socketHandlers.js
setupSocket(io);

// ==========================================
// 3. Middleware cơ bản
// ==========================================
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use((req, res, next) => {
  if (req.method === 'POST' && req.originalUrl.includes('/device-data')) return next();
  console.log(`[${new Date().toLocaleTimeString('vi-VN')}] ${req.method} ${req.originalUrl}`);
  next();
});

// ==========================================
// 4. Routes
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
app.get('/uploads/:filename', apiLimiter, serveFile);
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
  console.error('[Global Error]', err.stack || err.message);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    status: 'error',
    message: isProd && status === 500 ? 'Lỗi server nội bộ.' : err.message
  });
});

// ==========================================
// 6. Khởi động + tắt êm
// ==========================================
const start = async () => {
  try {
    await connectDB();
    const { seedRolesAndAdmin } = require('./scripts/seedRoles');
    await seedRolesAndAdmin();
  } catch (err) {
    console.error('[MongoDB] ❌ Không kết nối được:', err.message);
    process.exit(1);
  }

  try {
    await connectRedis();
  } catch (err) {
    console.warn('[Redis] ⚠️ Không kết nối được — chạy không cache:', err.message);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n=========================================`);
    console.log(`  CONTAINER MONITORING BACKEND`);
    console.log(`  Server:  http://localhost:${PORT}`);
    console.log(`  Socket:  ✅ Socket.IO (JWT auth + device rooms)`);
    console.log(`  Mode:    ${isProd ? 'production' : 'development'}`);
    console.log(`=========================================\n`);
  });
};

let shuttingDown = false;
const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[${signal}] Đang tắt server an toàn...`);
  const force = setTimeout(() => process.exit(1), 10000);
  force.unref();

  try {
    await new Promise((resolve) => io.close(resolve));
    await new Promise((resolve) => server.close(resolve));
    const redisClient = getClient();
    if (redisClient && isReady()) {
      await redisClient.quit().catch(() => {});
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close().catch(() => {});
    }
    process.exit(0);
  } catch (err) {
    console.error('[shutdown]', err.message);
    process.exit(1);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => console.error('[unhandledRejection]', reason));
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
  shutdown('uncaughtException');
});

start();
