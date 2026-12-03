// src/api/client.js
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG } from '../config';

const client = axios.create({
  baseURL: `${CONFIG.BASE_URL}${CONFIG.API_PREFIX}`,
  timeout: CONFIG.TIMEOUT,
  headers: { 'Content-Type': 'application/json' },
});

// AuthContext đăng ký hàm này để được báo khi phiên hết hạn
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

// Tự gắn JWT vào mọi request
client.interceptors.request.use(
  async (config) => {
    try {
      const token = await AsyncStorage.getItem('token');
      if (token) config.headers.Authorization = `Bearer ${token}`;
    } catch (error) {
      console.warn('Lỗi đọc token từ AsyncStorage:', error);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const FORCE_LOGOUT_CODES = ['ACCOUNT_DISABLED', 'USER_NOT_FOUND'];

client.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;

    // 401 hoặc 403 tài khoản bị khóa/xóa → xóa phiên và báo cho app
    if (status === 401 || (status === 403 && FORCE_LOGOUT_CODES.includes(code))) {
      const hadToken = await AsyncStorage.getItem('token').catch(() => null);
      await AsyncStorage.multiRemove(['token', 'user']).catch(() => {});
      if (hadToken && onUnauthorized) onUnauthorized();
    }

    let message = error.response?.data?.message;
    if (!message) {
      if (error.code === 'ECONNABORTED') message = 'Máy chủ phản hồi quá chậm, thử lại sau';
      else if (!error.response) message = 'Không kết nối được máy chủ. Kiểm tra mạng và địa chỉ backend';
      else message = error.message || 'Lỗi máy chủ';
    }

    // Giữ status/code để màn hình phân biệt 401, 403, 429...
    const err = new Error(message);
    err.status = status;
    err.code = error.response?.data?.code;
    return Promise.reject(err);
  }
);

export default client;