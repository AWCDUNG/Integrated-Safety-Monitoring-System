// File: src/routes/roadHazard.js
const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/roadHazardCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

const ALL_ROLES = ['Admin', 'Driver', 'Guest'];
const STAFF_ROLES = ['Admin', 'Driver'];

router.use(verifyToken);

router.get('/', checkRole(ALL_ROLES), ctrl.getActiveHazards);
router.post('/', checkRole(STAFF_ROLES), ctrl.createRoadHazard);
router.patch('/:id/resolve', checkRole(STAFF_ROLES), ctrl.resolveRoadHazard);
router.delete('/:id', checkRole(STAFF_ROLES), ctrl.resolveRoadHazard);

module.exports = router;
