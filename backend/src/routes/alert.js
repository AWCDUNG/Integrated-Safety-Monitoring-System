// File: src/routes/alert.js
const express = require('express');
const router = express.Router();
const alertCtrl = require('../controllers/alertCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

const ANY_ROLE = ['Admin', 'Manager', 'Driver'];
const STAFF = ['Admin', 'Manager'];

router.use(verifyToken);

router.get('/', checkRole(ANY_ROLE), alertCtrl.getAlerts);
router.get('/summary', checkRole(ANY_ROLE), alertCtrl.getAlertSummary);
router.patch('/acknowledge-all', checkRole(STAFF), alertCtrl.acknowledgeAll);
router.patch('/:id/acknowledge', checkRole(ANY_ROLE), alertCtrl.updateAlertStatus);

module.exports = router;
