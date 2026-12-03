// File: src/routes/maintenance.js
const express = require('express');
const router = express.Router();
const maintenanceCtrl = require('../controllers/maintenanceCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

const STAFF = ['Admin', 'Manager'];

router.use(verifyToken);

router.get('/', checkRole(STAFF), maintenanceCtrl.getMaintenances);
router.post('/', checkRole(STAFF), maintenanceCtrl.createMaintenance);
router.patch('/:id', checkRole(STAFF), maintenanceCtrl.updateMaintenance);
router.delete('/:id', checkRole(['Admin']), maintenanceCtrl.deleteMaintenance);

module.exports = router;
