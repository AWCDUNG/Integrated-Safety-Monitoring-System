// File: src/models/alert.js
// Lưu lịch sử sự cố cảnh báo vượt ngưỡng — TTL 90 ngày
const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  deviceId: { type: String, required: true, index: true },
  container: { type: mongoose.Schema.Types.ObjectId, ref: 'Container', default: null },
  containerCode: { type: String, default: '' },

  type: {
    type: String,
    enum: ['flame', 'gas_lpg', 'gas_co', 'shock', 'light_leak', 'tilt', 'temperature', 'speed'],
    required: true,
    index: true,
  },
  severity: {
    type: String,
    enum: ['warning', 'critical'],
    required: true,
    index: true,
  },

  value: { type: Number, default: null },
  unit: { type: String, default: '' },
  title: { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 500 },

  location: {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
  },

  status: {
    type: String,
    enum: ['active', 'acknowledged', 'resolved'],
    default: 'active',
    index: true,
  },
  acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  acknowledgedAt: { type: Date, default: null },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  resolvedAt: { type: Date, default: null },
  note: { type: String, default: '', maxlength: 500 },

  createdAt: {
    type: Date,
    default: Date.now,
    expires: 90 * 24 * 60 * 60, // 90 ngày
  },
});

alertSchema.index({ status: 1, createdAt: -1 });
alertSchema.index({ deviceId: 1, createdAt: -1 });

module.exports = mongoose.model('Alert', alertSchema);
