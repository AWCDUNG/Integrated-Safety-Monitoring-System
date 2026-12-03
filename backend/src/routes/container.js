// File: src/routes/container.js
const express = require('express');
const router = express.Router();
const containerCtrl = require('../controllers/containerCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

// Tất cả route container đều yêu cầu đăng nhập
router.use(verifyToken);

// ==========================================
// ROUTE CHO TÀI XẾ
// ==========================================
// Lấy container của tôi (Driver đăng nhập → biết deviceId)
router.get('/my', containerCtrl.getMyContainer);

// ==========================================
// ROUTE CHO ADMIN / MANAGER
// ==========================================
// Danh sách tất cả container (Admin + Manager)
router.get('/', checkRole(['Admin', 'Manager']), containerCtrl.getAllContainers);

// Danh sách tài xế chưa được gán (Admin)
router.get('/unassigned-drivers', checkRole(['Admin']), containerCtrl.getUnassignedDrivers);

// Tạo / cập nhật / xóa container (Admin)
router.post('/', checkRole(['Admin']), containerCtrl.createContainer);
router.patch('/:id', checkRole(['Admin']), containerCtrl.updateContainer);
router.delete('/:id', checkRole(['Admin']), containerCtrl.deleteContainer);

// Gán tài xế vào container (Admin)
router.patch('/:id/assign-driver', checkRole(['Admin']), containerCtrl.assignDriver);

// Gỡ tài xế khỏi container (Admin)
router.patch('/:id/unassign-driver', checkRole(['Admin']), containerCtrl.unassignDriver);

module.exports = router;
