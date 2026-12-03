// File: src/routes/user.js
const express = require('express');
const router = express.Router();
const userCtrl = require('../controllers/userCtrl');
const { verifyToken, checkRole } = require('../middlewares/auth');

router.use(verifyToken, checkRole(['Admin']));

router.get('/', userCtrl.getAllUsers);
router.post('/', userCtrl.createUser);
router.patch('/:id', userCtrl.updateUser);
router.patch('/:id/password', userCtrl.resetUserPassword);
router.delete('/:id', userCtrl.deleteUser);

module.exports = router;
