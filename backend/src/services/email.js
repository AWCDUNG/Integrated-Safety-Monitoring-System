// File: src/services/email.js
const nodemailer = require('nodemailer');
const { createModuleLogger } = require('../utils/logger');

const log = createModuleLogger('email');

const createTransporter = () => {
  const user = (process.env.EMAIL_USER || '').trim();
  const pass = (process.env.EMAIL_PASS || '').replace(/\s+/g, '');

  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true, // SSL trực tiếp trên port 465 (nhanh và ổn định hơn STARTTLS)
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: { user, pass }
  });
};

const sendEmailOTP = async (emailTo, otpCode, purpose = 'register') => {
  const user = (process.env.EMAIL_USER || '').trim();
  const pass = (process.env.EMAIL_PASS || '').replace(/\s+/g, '');

  if (!user || !pass) {
    log.warn({ purpose }, 'email_credentials_missing');
    return false;
  }

  const isReset = purpose === 'reset';
  const subject = isReset ? 'Mã OTP đặt lại mật khẩu — Container Monitor' : 'Mã xác thực OTP Hệ thống';
  const heading = isReset ? 'Đặt lại mật khẩu Container Monitor' : 'Xác thực tài khoản Container Monitor';
  const intro = isReset
    ? 'Bạn vừa yêu cầu đặt lại mật khẩu đăng nhập trên hệ thống Giám sát Container. Mã OTP xác thực của bạn là:'
    : 'Bạn đang thực hiện đăng ký tài khoản trên hệ thống Giám sát Container. Mã OTP xác thực của bạn là:';

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"Giám sát Container" <${user}>`,
      to: emailTo,
      subject,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #1e293b; max-width: 500px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
          <h2 style="color: #2563eb; margin-top: 0;">${heading}</h2>
          <p style="font-size: 15px; line-height: 1.5;">Xin chào,</p>
          <p style="font-size: 15px; line-height: 1.5;">${intro}</p>
          <div style="text-align: center; margin: 24px 0;">
            <span style="display: inline-block; background-color: #f8fafc; padding: 14px 28px; border-radius: 8px; font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #dc2626; border: 2px dashed #cbd5e1; font-family: monospace;">
              ${otpCode}
            </span>
          </div>
          <p style="font-size: 14px; color: #64748b; line-height: 1.5;">Mã này có hiệu lực trong vòng <strong>5 phút</strong>. Vui lòng không chia sẻ mã này cho bất kỳ ai.</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 12px; color: #94a3b8; margin-bottom: 0;">Nếu bạn không yêu cầu mã này, vui lòng bỏ qua email.</p>
        </div>
      `
    });
    log.info({ purpose, emailTo }, 'email_otp_sent');
    return true;
  } catch (error) {
    log.error({ err: error.message, purpose, emailTo }, 'email_otp_failed');
    return false;
  }
};

module.exports = { sendEmailOTP };
