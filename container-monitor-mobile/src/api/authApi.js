// src/api/authApi.js
import client from './client';

export const authApi = {
  // POST /api/auth/login → { message, token, user: { id, name, email, role } }
  login: (email, password) => client.post('/auth/login', { email, password }),

  // POST /api/auth/guest → 1-click chế độ Khách (Chỉ xem)
  guestLogin: () => client.post('/auth/guest'),

  // GET /api/auth/me → { status, data: { id, name, email, role, isActive, driverProfile, assignedContainer, createdAt } }
  getMe: () => client.get('/auth/me'),

  // POST /api/auth/forgot-password → gửi OTP đặt lại mật khẩu
  forgotPassword: (email) => client.post('/auth/forgot-password', { email }),

  // POST /api/auth/reset-password → xác nhận OTP + mật khẩu mới
  resetPassword: ({ email, otp, newPassword }) =>
    client.post('/auth/reset-password', { email, otp, newPassword }),

  // PATCH /api/auth/change-password → đổi mật khẩu khi đang đăng nhập
  changePassword: ({ currentPassword, newPassword }) =>
    client.patch('/auth/change-password', { currentPassword, newPassword }),
};
