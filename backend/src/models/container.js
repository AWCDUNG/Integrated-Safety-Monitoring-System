// File: src/models/container.js
// Mỗi container = 1 thiết bị ESP32 (thật hoặc ảo) + 1 tài xế phụ trách
const mongoose = require('mongoose');

const containerSchema = new mongoose.Schema({
  // Mã xe (hiển thị cho người dùng) — VD: "EEE01"
  code: { type: String, required: true, unique: true },
  name: { type: String },  // VD: "Xe chở hàng chất độc #1"

  // ID thiết bị — ESP32 gửi kèm trong body khi POST data
  deviceId: { type: String, required: true, unique: true },

  // Biển số xe
  licensePlate: { type: String, default: '' },  // VD: "30A-11536"

  // Mã theo dõi (tracking number)
  trackingNumber: { type: String, default: '' },  // VD: "888888"

  // Tài xế được gán phụ trách xe này
  assignedDriver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },

  // Trạng thái hoạt động
  status: { 
    type: String, 
    enum: ['active', 'inactive', 'maintenance'], 
    default: 'active',
    index: true
  },

  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Container', containerSchema);
