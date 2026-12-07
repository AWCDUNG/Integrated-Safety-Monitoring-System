// File: src/routes/schedule.js
const express = require('express');
const router = express.Router();
const tripCtrl = require('../controllers/tripCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

const ALL_ROLES = ['Admin', 'Driver', 'Guest'];

router.use(verifyToken);

router.get('/', checkRole(['Admin', 'Driver']), tripCtrl.getSchedules);
router.get('/active', checkRole(ALL_ROLES), tripCtrl.getActiveTrips);
router.post('/', checkRole(['Admin']), tripCtrl.createSchedule);
router.patch('/:id', checkRole(['Admin']), tripCtrl.updateSchedule);
router.patch('/:id/status', checkRole(['Admin', 'Driver']), tripCtrl.updateScheduleStatus);
router.delete('/:id', checkRole(['Admin']), tripCtrl.deleteSchedule);

module.exports = router;
