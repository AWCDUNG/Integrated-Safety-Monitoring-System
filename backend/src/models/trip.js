// File: src/models/trip.js
// Điều phối lịch trình chuyến vận chuyển hàng hóa nguy hiểm
const mongoose = require('mongoose');

const VALID_HAZARD_CLASSES = [
  'flammable_gas',     // Class 2.1 - Khí dễ cháy (LPG, CNG...)
  'toxic_gas',         // Class 2.3 - Khí độc (CO, NH3, Cl2...)
  'flammable_liquid',  // Class 3   - Chất lỏng dễ cháy (Xăng, dung môi...)
  'corrosive',         // Class 8   - Chất ăn mòn (Axit, kiềm...)
  'oxidizer',          // Class 5   - Chất oxy hóa
  'other',
];

const VALID_TRIP_STATUSES = ['planned', 'in_progress', 'completed', 'cancelled'];

const waypointSchema = new mongoose.Schema(
  {
    address: { type: String, required: true, trim: true, maxlength: 200 },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    tripCode: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 32 },
    container: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Container',
      required: true,
      index: true,
    },
    deviceId: { type: String, default: '', index: true },
    containerCode: { type: String, default: '' },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },

    cargoName: { type: String, required: true, trim: true, maxlength: 140 },
    hazardClass: {
      type: String,
      enum: VALID_HAZARD_CLASSES,
      default: 'flammable_gas',
      index: true,
    },
    cargoWeightKg: { type: Number, min: 0, default: null },

    origin: { type: waypointSchema, required: true },
    destination: { type: waypointSchema, required: true },

    distanceKm: { type: Number, min: 0, default: null },
    estimatedMinutes: { type: Number, min: 0, default: null },

    departureTime: { type: Date, required: true, index: true },
    eta: { type: Date, default: null },
    actualStartTime: { type: Date, default: null },
    actualArrival: { type: Date, default: null },

    status: {
      type: String,
      enum: VALID_TRIP_STATUSES,
      default: 'planned',
      index: true,
    },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

tripSchema.index({ status: 1, departureTime: -1 });
tripSchema.index({ container: 1, status: 1, departureTime: 1 });
tripSchema.index({ driver: 1, status: 1, departureTime: 1 });
tripSchema.index({ deviceId: 1, departureTime: 1 });

module.exports = mongoose.model('Trip', tripSchema);
module.exports.VALID_HAZARD_CLASSES = VALID_HAZARD_CLASSES;
module.exports.VALID_TRIP_STATUSES = VALID_TRIP_STATUSES;
