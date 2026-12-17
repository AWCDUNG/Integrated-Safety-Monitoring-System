// src/services/api.js
import axios from "axios";

const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (import.meta.env.DEV) {
    const hostname = typeof window !== "undefined" && window.location.hostname ? window.location.hostname : "localhost";
    return `http://${hostname}:3000/api`;
  }
  return "/api";
};

const api = axios.create({
  baseURL: getApiBaseUrl(),
  headers: { "Content-Type": "application/json" },
  timeout: 30000,
});

// Mã lỗi từ backend buộc phải đăng nhập lại
const FORCE_LOGOUT_CODES = ["ACCOUNT_DISABLED", "USER_NOT_FOUND"];

const forceLogout = () => {
  window.localStorage.removeItem("token");
  window.localStorage.removeItem("user");
  window.location.assign("/login");
};

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem("token");
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const PUBLIC_AUTH_PATHS = ["/login", "/register"];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    if (typeof window !== "undefined" && !PUBLIC_AUTH_PATHS.includes(window.location.pathname)) {
      if (status === 401 || (status === 403 && FORCE_LOGOUT_CODES.includes(code))) {
        forceLogout();
      }
    }
    return Promise.reject(error);
  },
);

// Lấy thông báo lỗi thống nhất (backend trả `message`)
export const getErrorMessage = (error, fallback = "Đã có lỗi xảy ra") => {
  if (error?.response?.status === 429) return "Quá nhiều yêu cầu, vui lòng thử lại sau.";
  return error?.response?.data?.message || (error?.request ? "Không kết nối được máy chủ" : fallback);
};

export default api;