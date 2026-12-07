// File: src/routes/maintenance.js
const express = require('express');
const router = express.Router();
const maintenanceCtrl = require('../controllers/maintenanceCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

router.use(verifyToken, checkRole(['Admin']));

router.get('/', maintenanceCtrl.getMaintenances);
router.post('/', maintenanceCtrl.createMaintenance);
router.patch('/:id', maintenanceCtrl.updateMaintenance);
router.delete('/:id', maintenanceCtrl.deleteMaintenance);

module.exports = router;
