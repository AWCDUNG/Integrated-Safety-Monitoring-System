// File: src/models/user.js
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  // select:false → không bao giờ lộ password khi query/populate. Login phải .select('+password')
  password: { type: String, required: true, select: false },
  role: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', index: true },
  isActive: { type: Boolean, default: true, index: true },
  tokenVersion: { type: Number, default: 0 },
  driverProfile: {
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    licenseNumber: { type: String, trim: true, maxlength: 40, default: '' },
    licenseClass: { type: String, trim: true, maxlength: 20, default: '' },
    licenseExpiry: { type: Date, default: null },
    hazmatCertNumber: { type: String, trim: true, maxlength: 40, default: '' },
    hazmatCertExpiry: { type: Date, default: null },
    emergencyContact: { type: String, trim: true, maxlength: 100, default: '' },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
  },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', userSchema);
