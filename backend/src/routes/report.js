// File: src/routes/report.js
const express = require('express');
const router = express.Router();
const reportCtrl = require('../controllers/reportCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

const STAFF = ['Admin', 'Manager'];

router.use(verifyToken, checkRole(STAFF));

router.get('/overview', reportCtrl.getReportOverview);
router.get('/export', reportCtrl.exportReportCsv);

module.exports = router;
