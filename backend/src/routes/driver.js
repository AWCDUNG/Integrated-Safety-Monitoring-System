// File: src/routes/driver.js
const express = require('express');
const router = express.Router();
const userCtrl = require('../controllers/userCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

router.use(verifyToken);

router.get('/', checkRole(['Admin', 'Manager']), userCtrl.getDrivers);
router.patch('/:id', checkRole(['Admin']), userCtrl.updateDriverProfile);

module.exports = router;
