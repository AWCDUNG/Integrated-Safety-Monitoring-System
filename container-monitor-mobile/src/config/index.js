// src/config/index.js
// Thứ tự ưu tiên:
// 1. EXPO_PUBLIC_API_URL (đặt trong .env khi test LAN cục bộ)
// 2. Tên miền đám mây AWS chính thức (HTTPS TLS 1.3)
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://project-container.duckdns.org').replace(/\/api\/?$/, '');

export const CONFIG = {
  BASE_URL,
  API_PREFIX: '/api',   // Backend chỉ dùng /api, không có /v1
  SOCKET_URL: BASE_URL,
  TIMEOUT: 15000,
};

export const getApiUrl = (endpoint) => `${CONFIG.BASE_URL}${CONFIG.API_PREFIX}${endpoint}`;