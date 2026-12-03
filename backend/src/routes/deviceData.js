// File: src/routes/deviceData.js
// Router thống nhất — 1 endpoint cho toàn bộ dữ liệu thiết bị

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/deviceDataCtrl');
const { verifyApiKey } = require('../middlewares/apiKey');
const { verifyToken, checkRole } = require('../middlewares/auth');

const ANY_ROLE = ['Admin', 'Manager', 'Driver'];
const STAFF = ['Admin', 'Manager'];

// Thiết bị gửi dữ liệu — API Key
router.post('/', verifyApiKey, ctrl.postDeviceData);

// Frontend đọc — JWT + role (Driver chỉ xem được xe của mình, kiểm tra trong controller)
router.get('/latest',  verifyToken, checkRole(ANY_ROLE), ctrl.getLatestData);
router.get('/history', verifyToken, checkRole(ANY_ROLE), ctrl.getHistoryData);
router.get('/all',     verifyToken, checkRole(STAFF),     ctrl.getAllDevicesLatest);

module.exports = router;
