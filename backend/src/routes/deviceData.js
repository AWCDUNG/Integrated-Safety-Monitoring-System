// File: src/routes/deviceData.js
// Router thống nhất — 1 endpoint cho toàn bộ dữ liệu thiết bị

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/deviceDataCtrl');
const { verifyApiKey } = require('../middlewares/apiKey');
const { verifyToken, checkRole } = require('../middlewares/auth');
const { apiLimiter } = require('../middlewares/rateLimiter');

const ALL_ROLES = ['Admin', 'Driver', 'Guest'];
const FLEET_VIEW = ['Admin', 'Guest'];

// Thiết bị gửi dữ liệu — API Key
router.post('/', verifyApiKey, ctrl.postDeviceData);

// Frontend đọc — JWT + role + rate limit (Guest chỉ đọc; Driver chỉ xem được xe của mình)
router.get('/latest',  apiLimiter, verifyToken, checkRole(ALL_ROLES),  ctrl.getLatestData);
router.get('/history', apiLimiter, verifyToken, checkRole(ALL_ROLES),  ctrl.getHistoryData);
router.get('/all',     apiLimiter, verifyToken, checkRole(FLEET_VIEW), ctrl.getAllDevicesLatest);

module.exports = router;
