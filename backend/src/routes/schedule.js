// File: src/routes/schedule.js
const express = require('express');
const router = express.Router();
const tripCtrl = require('../controllers/tripCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

const ANY_ROLE = ['Admin', 'Manager', 'Driver'];
const STAFF = ['Admin', 'Manager'];

router.use(verifyToken);

router.get('/', checkRole(ANY_ROLE), tripCtrl.getSchedules);
router.get('/active', checkRole(ANY_ROLE), tripCtrl.getActiveTrips);
router.post('/', checkRole(STAFF), tripCtrl.createSchedule);
router.patch('/:id', checkRole(STAFF), tripCtrl.updateSchedule);
router.patch('/:id/status', checkRole(ANY_ROLE), tripCtrl.updateScheduleStatus);
router.delete('/:id', checkRole(['Admin']), tripCtrl.deleteSchedule);

module.exports = router;
