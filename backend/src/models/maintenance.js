// File: src/models/maintenance.js
// Quản lý lịch bảo trì phương tiện & hiệu chuẩn cảm biến IoT
const mongoose = require('mongoose');

const VALID_TYPES = ['routine', 'sensor_calibration', 'repair', 'inspection'];
const VALID_STATUSES = ['scheduled', 'in_progress', 'completed', 'cancelled'];
const VALID_SENSORS = ['MQ-2', 'MQ-7', 'DHT11', 'MPU6050', 'Flame', 'Light', 'GPS'];

const maintenanceSchema = new mongoose.Schema(
  {
    container: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Container',
      required: true,
      index: true,
    },
    deviceId: { type: String, default: '', index: true },
    containerCode: { type: String, default: '' },

    type: {
      type: String,
      enum: VALID_TYPES,
      default: 'routine',
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    sensors: [{ type: String, enum: VALID_SENSORS }],

    scheduledDate: { type: Date, required: true, index: true },
    startedAt: { type: Date, default: null },
    completedDate: { type: Date, default: null },
    nextDueDate: { type: Date, default: null, index: true },

    cost: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: VALID_STATUSES,
      default: 'scheduled',
      index: true,
    },

    performedBy: { type: String, trim: true, maxlength: 100, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

maintenanceSchema.index({ status: 1, scheduledDate: 1 });
maintenanceSchema.index({ container: 1, createdAt: -1 });
maintenanceSchema.index({ deviceId: 1, scheduledDate: 1 });

module.exports = mongoose.model('Maintenance', maintenanceSchema);
module.exports.VALID_TYPES = VALID_TYPES;
module.exports.VALID_STATUSES = VALID_STATUSES;
module.exports.VALID_SENSORS = VALID_SENSORS;
