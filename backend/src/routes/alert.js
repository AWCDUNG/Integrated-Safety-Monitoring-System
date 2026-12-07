// File: src/routes/alert.js
const express = require('express');
const router = express.Router();
const alertCtrl = require('../controllers/alertCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

const ALL_ROLES = ['Admin', 'Driver', 'Guest'];

router.use(verifyToken);

// Khách (Guest) chỉ được đọc thông tin cảnh báo trên Mobile/Badge, tuyệt đối không được xác nhận/xử lý
router.get('/', checkRole(ALL_ROLES), alertCtrl.getAlerts);
router.get('/summary', checkRole(ALL_ROLES), alertCtrl.getAlertSummary);
router.patch('/acknowledge-all', checkRole(['Admin']), alertCtrl.acknowledgeAll);
router.patch('/:id/acknowledge', checkRole(['Admin', 'Driver']), alertCtrl.updateAlertStatus);

module.exports = router;
