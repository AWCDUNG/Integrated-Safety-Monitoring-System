// File: src/routes/auth.js
const express = require('express');
const router = express.Router();
const authCtrl = require('../controllers/authCtrl');
const { verifyToken } = require('../middlewares/auth');
const { loginLimiter, otpLimiter, registerLimiter } = require('../middlewares/rateLimiter');
const { validateBody } = require('../middlewares/validateSchema');
const {
  requestOtpSchema,
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} = require('../schemas/apiSchemas');

// ===== CÔNG KHAI =====
router.post('/otp', otpLimiter, validateBody(requestOtpSchema), authCtrl.requestOTP);          // 3 lần / 10 phút
router.post('/register', registerLimiter, validateBody(registerSchema), authCtrl.register);   // 3 lần / 30 phút
router.post('/login', loginLimiter, validateBody(loginSchema), authCtrl.login);            // 5 lần thất bại / 15 phút
router.post('/guest', loginLimiter, authCtrl.guestLogin);       // 1-click Khách trải nghiệm nhanh
router.post('/forgot-password', otpLimiter, validateBody(forgotPasswordSchema), authCtrl.requestResetOTP);
router.post('/reset-password', otpLimiter, validateBody(resetPasswordSchema), authCtrl.resetPassword);

// ===== CẦN ĐĂNG NHẬP =====
router.get('/me', verifyToken, authCtrl.getMe);
router.patch('/change-password', verifyToken, validateBody(changePasswordSchema), authCtrl.changePassword);

module.exports = router;
