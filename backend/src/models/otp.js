// File: src/models/otp.js
const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  email: { type: String, required: true, index: true },
  otp: { type: String, required: true },
  purpose: { type: String, enum: ['register', 'reset'], default: 'register' },
  tries: { type: Number, default: 0 },
  // Tự động hủy bản ghi sau 300 giây (5 phút)
  createdAt: { type: Date, default: Date.now, expires: 300 }
});

module.exports = mongoose.model('OTP', otpSchema);
