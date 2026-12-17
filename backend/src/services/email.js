// File: src/services/email.js
const nodemailer = require('nodemailer');
const { createModuleLogger } = require('../utils/logger');

const log = createModuleLogger('email');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatExpiryTimeVN(expiresAt) {
  const dt = expiresAt instanceof Date ? expiresAt : new Date(Date.now() + 5 * 60 * 1000);
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
      hour12: false,
    }).format(dt);
  } catch {
    return dt.toISOString().slice(11, 19);
  }
}

/**
 * Tạo nội dung Email OTP chuyên nghiệp (tương thích Gmail Web, Mobile & Dark Mode)
 * @param {{ emailTo: string, otpCode: string, purpose?: 'register' | 'reset', expiresAt?: Date }} params
 */
function buildOtpEmailContent({ emailTo, otpCode, purpose = 'register', expiresAt } = {}) {
  const isReset = purpose === 'reset';
  const cleanCode = String(otpCode || '').trim();
  const safeCode = escapeHtml(cleanCode);
  const safeEmail = escapeHtml(emailTo || '');
  const expiryStr = escapeHtml(formatExpiryTimeVN(expiresAt));

  const subject = isReset
    ? 'Mã OTP đặt lại mật khẩu — Container Monitor'
    : 'Mã OTP xác thực đăng ký — Container Monitor';

  const badgeText = isReset ? 'KHÔI PHỤC MẬT KHẨU' : 'XÁC THỰC TÀI KHOẢN MỚI';
  const heading = isReset ? 'Đặt lại mật khẩu đăng nhập' : 'Hoàn tất đăng ký tài khoản';
  const intro = isReset
    ? 'Hệ thống đã tiếp nhận yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Hãy nhập mã OTP gồm 8 chữ số bên dưới để xác nhận:'
    : 'Cảm ơn bạn đã đăng ký tham gia Hệ thống Giám sát An toàn Container. Hãy nhập mã OTP gồm 8 chữ số bên dưới để kích hoạt tài khoản:';

  const accentHex = isReset ? '#d97706' : '#2563eb';
  const badgeBg = isReset ? '#fef3c7' : '#dbeafe';
  const badgeColor = isReset ? '#b45309' : '#1d4ed8';
  const tipBg = isReset ? '#fffbeb' : '#eff6ff';
  const tipBorder = isReset ? '#f59e0b' : '#3b82f6';
  const tipText = isReset
    ? 'Sau khi đổi mật khẩu thành công, toàn bộ phiên đăng nhập cũ sẽ tự động đăng xuất để bảo vệ tài khoản.'
    : 'Không chia sẻ mã OTP này cho bất kỳ ai, kể cả quản trị viên hay nhân viên hỗ trợ kỹ thuật.';

  const preheader = `Mã xác thực OTP của bạn là ${cleanCode} (hiệu lực 5 phút, hết hạn lúc ${expiryStr}). Không chia sẻ mã cho bất kỳ ai.`;

  const text = [
    'CONTAINER MONITOR — INTEGRATED SAFETY MONITORING SYSTEM',
    badgeText,
    '',
    intro,
    '',
    `Email nhận mã: ${emailTo || ''}`,
    `Mã OTP: ${cleanCode}`,
    `Hiệu lực: 5 phút (hết hạn lúc ${expiryStr} giờ Việt Nam)`,
    '',
    tipText,
    'Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
          <!-- Thanh điểm nhấn thương hiệu -->
          <tr>
            <td style="height:5px;background-color:${accentHex};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <!-- Header -->
          <tr>
            <td style="background-color:#0f172a;padding:24px 28px 22px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#94a3b8;">CONTAINER MONITOR</div>
                    <div style="font-size:12px;color:#64748b;margin-top:2px;">Integrated Safety Monitoring System</div>
                  </td>
                  <td align="right" valign="top">
                    <span style="display:inline-block;background-color:${badgeBg};color:${badgeColor};font-size:10px;font-weight:800;letter-spacing:0.6px;padding:5px 10px;border-radius:999px;">${badgeText}</span>
                  </td>
                </tr>
              </table>
              <h1 style="margin:16px 0 0 0;font-size:21px;line-height:1.3;font-weight:700;color:#ffffff;">${heading}</h1>
            </td>
          </tr>

          <!-- Nội dung chính -->
          <tr>
            <td style="padding:26px 28px 10px 28px;">
              <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#334155;">Xin chào,</p>
              <p style="margin:0 0 18px 0;font-size:14px;line-height:1.65;color:#475569;">${intro}</p>

              ${safeEmail ? `
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:18px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
                <tr>
                  <td style="padding:10px 14px;font-size:12px;color:#64748b;">
                    Tài khoản áp dụng: <strong style="color:#0f172a;">${safeEmail}</strong>
                  </td>
                </tr>
              </table>` : ''}

              <!-- Khung mã OTP chuẩn liền mạch để Gmail/Android/iOS tự nhận diện nút Sao chép -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;background-color:#f8fafc;border:1.5px solid #cbd5e1;border-radius:14px;">
                <tr>
                  <td align="center" style="padding:22px 16px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#64748b;margin-bottom:10px;">
                      MÃ XÁC THỰC OTP (8 CHỮ SỐ)
                    </div>
                    <div style="display:inline-block;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:12px 22px 12px 28px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:6px;line-height:1.2;color:#0f172a;font-variant-numeric:tabular-nums;">${safeCode}</div>
                    <div style="margin-top:12px;font-size:12px;color:#475569;">
                      Hiệu lực trong <strong style="color:#0f172a;">5 phút</strong> &middot; Hết hạn lúc <strong style="color:${accentHex};">${expiryStr}</strong> (GMT+7)
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Khuyến nghị bảo mật -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${tipBg};border-left:4px solid ${tipBorder};border-radius:8px;">
                <tr>
                  <td style="padding:12px 14px;font-size:13px;line-height:1.55;color:#334155;">
                    <strong style="color:#0f172a;">Lưu ý bảo mật:</strong> ${tipText}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:18px 28px 24px 28px;">
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 14px 0;" />
              <p style="margin:0;font-size:12px;line-height:1.5;color:#94a3b8;">
                Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email — tài khoản của bạn vẫn an toàn và không có thay đổi nào được áp dụng.
              </p>
              <p style="margin:8px 0 0 0;font-size:11px;color:#cbd5e1;">
                Email tự động từ Container Monitor Platform &bull; Vui lòng không trả lời thư này.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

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
    auth: { user, pass },
  });
};

const sendEmailOTP = async (emailTo, otpCode, purpose = 'register') => {
  const user = (process.env.EMAIL_USER || '').trim();
  const pass = (process.env.EMAIL_PASS || '').replace(/\s+/g, '');

  if (!user || !pass) {
    log.warn({ purpose }, 'email_credentials_missing');
    return false;
  }

  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  const { subject, html, text } = buildOtpEmailContent({ emailTo, otpCode, purpose, expiresAt });

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"Container Monitor" <${user}>`,
      to: emailTo,
      subject,
      text,
      html,
    });
    log.info({ purpose, emailTo }, 'email_otp_sent');
    return true;
  } catch (error) {
    log.error({ err: error.message, purpose, emailTo }, 'email_otp_failed');
    return false;
  }
};

module.exports = { sendEmailOTP, buildOtpEmailContent };
