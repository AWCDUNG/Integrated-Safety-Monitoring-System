// File: src/models/roadHazard.js
// Điểm cảnh báo sự cố giao thông trên tuyến (Kẹt xe, Tai nạn, Ngập nước, Thi công...) — tự động hết hạn bằng TTL Index
const mongoose = require('mongoose');

const ROAD_HAZARD_CATEGORIES = ['congestion', 'accident', 'flood', 'construction', 'weight_limit'];
const ROAD_HAZARD_SEVERITIES = ['warning', 'danger'];

const roadHazardSchema = new mongoose.Schema({
  category: {
    type: String,
    enum: ROAD_HAZARD_CATEGORIES,
    default: 'congestion',
    required: true,
  },
  severity: {
    type: String,
    enum: ROAD_HAZARD_SEVERITIES,
    default: 'warning',
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  note: {
    type: String,
    default: '',
    trim: true,
    maxlength: 240,
  },
  latitude: {
    type: Number,
    required: true,
    min: -90,
    max: 90,
  },
  longitude: {
    type: Number,
    required: true,
    min: -180,
    max: 180,
  },
  radiusKm: {
    type: Number,
    default: 0.8,
    min: 0.2,
    max: 5,
  },
  reportedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  reporterName: {
    type: String,
    default: '',
    trim: true,
    maxlength: 80,
  },
  reporterRole: {
    type: String,
    default: '',
    trim: true,
    maxlength: 24,
  },
  status: {
    type: String,
    enum: ['active', 'resolved'],
    default: 'active',
  },
  // MongoDB TTL tự động dọn document khi quá expiresAt (0 giây sau mốc expiresAt)
  expiresAt: {
    type: Date,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

roadHazardSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
roadHazardSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('RoadHazard', roadHazardSchema);
module.exports.ROAD_HAZARD_CATEGORIES = ROAD_HAZARD_CATEGORIES;
module.exports.ROAD_HAZARD_SEVERITIES = ROAD_HAZARD_SEVERITIES;
