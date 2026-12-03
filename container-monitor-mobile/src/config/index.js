// src/config/index.js
import Constants from 'expo-constants';

// Thứ tự ưu tiên:
// 1. EXPO_PUBLIC_API_URL (đặt trong .env khi deploy hoặc dùng tunnel)
// 2. Tự lấy IP máy đang chạy Expo (dev trong mạng LAN)
// 3. IP cứng dự phòng
const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
const BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (devHost ? `http://${devHost}:3000` : 'http://192.168.0.101:3000');

export const CONFIG = {
  BASE_URL,
  API_PREFIX: '/api',   // Backend chỉ dùng /api, không có /v1
  SOCKET_URL: BASE_URL,
  TIMEOUT: 15000,
};

export const getApiUrl = (endpoint) => `${CONFIG.BASE_URL}${CONFIG.API_PREFIX}${endpoint}`;