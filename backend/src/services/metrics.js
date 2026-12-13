// File: src/services/metrics.js
// Prometheus Observability Metrics (@prometheus-io/client)
const client = require('@prometheus-io/client');

const register = new client.Registry();

client.collectDefaultMetrics({
  register,
  prefix: 'container_monitor_',
});

const httpRequestsTotal = new client.Counter({
  name: 'container_monitor_http_requests_total',
  help: 'Tong so HTTP request ma Backend da xu ly',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpRequestDurationSeconds = new client.Histogram({
  name: 'container_monitor_http_request_duration_seconds',
  help: 'Thoi gian phan hoi HTTP request tinh bang giay',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

const iotTelemetryIngestedTotal = new client.Counter({
  name: 'container_monitor_iot_telemetry_ingested_total',
  help: 'Tong so mau du lieu cam bien ESP32 da tiep nhan',
  labelNames: ['device_id', 'mode'],
  registers: [register],
});

const iotAlertsTriggeredTotal = new client.Counter({
  name: 'container_monitor_iot_alerts_triggered_total',
  help: 'Tong so canh bao IoT da ghi nhan sau bo loc cooldown',
  labelNames: ['type', 'severity'],
  registers: [register],
});

const socketActiveConnections = new client.Gauge({
  name: 'container_monitor_socket_active_connections',
  help: 'So ket noi Socket.IO dang hoat dong tren process hien tai',
  registers: [register],
});

const socketOnlineUsers = new client.Gauge({
  name: 'container_monitor_socket_online_users',
  help: 'So nguoi dung dang online (dong bo qua Redis khi multi-instance)',
  registers: [register],
});

const dependencyUp = new client.Gauge({
  name: 'container_monitor_dependency_up',
  help: 'Trang thai san sang cua cac dich vu phu thuoc (1 = san sang, 0 = mat ket noi)',
  labelNames: ['dependency'],
  registers: [register],
});

let statusProviders = {
  getMongoUp: () => false,
  getRedisUp: () => false,
  getOnlineUsersCount: async () => 0,
};

function setStatusProviders(providers = {}) {
  statusProviders = { ...statusProviders, ...providers };
}

function normalizeRoutePath(req) {
  if (req.route?.path) {
    return `${req.baseUrl || ''}${req.route.path}`;
  }
  const raw = String(req.originalUrl || req.url || '/').split('?')[0];
  return raw
    .replace(/\/[0-9a-fA-F]{24}(?=\/|$)/g, '/:id')
    .replace(/\/[0-9a-fA-F-]{36}\.[a-zA-Z0-9]+(?=\/|$)/g, '/:filename')
    .replace(/\/[A-Za-z0-9_-]{32,}(?=\/|$)/g, '/:token')
    .slice(0, 120) || '/';
}

function recordHttpRequest(req, res, durationSec) {
  const labels = {
    method: String(req.method || 'GET').toUpperCase(),
    route: normalizeRoutePath(req),
    status_code: String(res.statusCode || 200),
  };
  httpRequestsTotal.inc(labels, 1);
  if (Number.isFinite(durationSec) && durationSec >= 0) {
    httpRequestDurationSeconds.observe(labels, durationSec);
  }
}

function recordTelemetryIngest(deviceId, mode = 'direct') {
  if (!deviceId) return;
  iotTelemetryIngestedTotal.inc({ device_id: String(deviceId), mode: String(mode) }, 1);
}

function recordAlertTriggered(type, severity) {
  if (!type || !severity) return;
  iotAlertsTriggeredTotal.inc({ type: String(type), severity: String(severity) }, 1);
}

function setSocketConnections(count) {
  socketActiveConnections.set(Math.max(0, Number(count) || 0));
}

function setOnlineUsersCount(count) {
  socketOnlineUsers.set(Math.max(0, Number(count) || 0));
}

async function refreshDynamicGauges() {
  dependencyUp.set({ dependency: 'mongodb' }, statusProviders.getMongoUp() ? 1 : 0);
  dependencyUp.set({ dependency: 'redis' }, statusProviders.getRedisUp() ? 1 : 0);
  if (typeof statusProviders.getOnlineUsersCount === 'function') {
    const online = await statusProviders.getOnlineUsersCount().catch(() => null);
    if (typeof online === 'number' && Number.isFinite(online)) {
      socketOnlineUsers.set(Math.max(0, online));
    }
  }
}

async function renderMetrics() {
  await refreshDynamicGauges();
  return register.metrics();
}

function getContentType() {
  return register.contentType;
}

module.exports = {
  register,
  normalizeRoutePath,
  recordHttpRequest,
  recordTelemetryIngest,
  recordAlertTriggered,
  setSocketConnections,
  setOnlineUsersCount,
  setStatusProviders,
  renderMetrics,
  getContentType,
};
