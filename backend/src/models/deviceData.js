// File: src/models/deviceData.js
// Model thống nhất — 1 document = toàn bộ dữ liệu cảm biến của 1 thiết bị tại 1 thời điểm
const mongoose = require('mongoose');

const deviceDataSchema = new mongoose.Schema({
  // ===== THIẾT BỊ =====
  deviceId: { type: String, required: true },  // VD: "EEE01" (được bao phủ bởi compound index { deviceId: 1, timestamp: -1 })
  source:   { type: String, enum: ['direct', 'multiplex'], default: 'direct' },

  // ===== MÔI TRƯỜNG (DHT11/DHT22) =====
  temperatureIndoor: { type: Number, default: null }, // °C (null nếu cảm biến lỗi)
  humidity:          { type: Number, default: null }, // %
  dewPoint:          { type: Number, default: null }, // °C

  // ===== KHÍ GAS (MQ2 + MQ7) =====
  lpgGas:     { type: Number, default: 0 },   // ppm (MQ2 analog)
  mq2_ppm:    { type: Number, default: 0 },   // ppm quy đổi
  mq2_alert:  { type: String, default: 'BINH_THUONG' },  // BINH_THUONG | CANH_BAO | NGUY_HIEM
  coGas:      { type: Number, default: 0 },   // ppm (MQ7 analog)
  mq7_ppm:    { type: Number, default: 0 },   // ppm quy đổi
  mq7_danger: { type: String, default: 'AN_TOAN' },      // AN_TOAN | CANH_BAO | NGUY_HIEM

  // ===== AN NINH (Flame + Light) =====
  flameIntensity:    { type: Number, default: 0 },
  flameDetected:     { type: Boolean, default: false },
  fireRisk:          { type: String, default: 'THAP' },   // THAP | TRUNG_BINH | CAO
  lightIntensity:    { type: Number, default: 0 },
  lightLeakDetected: { type: Boolean, default: false },

  // ===== CHUYỂN ĐỘNG (MPU6050) =====
  roll:           { type: Number, default: 0 },   // °
  pitch:          { type: Number, default: 0 },   // °
  tiltAngle:      { type: Number, default: 0 },   // °
  shockDetected:  { type: Boolean, default: false },
  vibration:      { type: Boolean, default: false },
  motionStatus:   { type: String, default: 'ON_DINH' },  // ON_DINH | RUNG_NHE | VA_DAP

  // ===== GPS (NEO-6M) =====
  latitude:  { type: Number, default: 0 },
  longitude: { type: Number, default: 0 },
  speed:     { type: Number, default: 0 },   // km/h
  isValid:   { type: Boolean, default: true },

  // ===== THỜI GIAN =====
  // TTL Index: Tự động xóa dữ liệu cũ hơn 30 ngày để tối ưu dung lượng và tốc độ
  timestamp: { type: Date, default: Date.now, expires: 30 * 24 * 60 * 60 }
});

// Index compound để truy vấn nhanh: lấy data mới nhất theo deviceId (cả direct lẫn hardware)
deviceDataSchema.index({ deviceId: 1, timestamp: -1 });
deviceDataSchema.index({ deviceId: 1, source: 1, timestamp: -1 });

module.exports = mongoose.model('DeviceData', deviceDataSchema);
