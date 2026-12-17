// File: src/routes/upload.js
const express = require('express');
const router = express.Router();
const uploadCtrl = require('../controllers/uploadCtrl');
const { verifyToken } = require('../middlewares/auth');

router.post(
  '/',
  verifyToken,
  express.json({ limit: '8mb' }),
  express.raw({ limit: '5mb', type: 'application/octet-stream' }),
  uploadCtrl.uploadFile
);

router.get('/:filename', verifyToken, uploadCtrl.serveFile);

module.exports = router;
