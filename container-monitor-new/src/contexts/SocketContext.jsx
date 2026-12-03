// src/contexts/SocketContext.jsx
// Context quản lý kết nối Socket.IO — tự động connect/disconnect theo auth state
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const getSocketUrl = () => {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  if (import.meta.env.DEV) {
    const hostname = typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost';
    return `http://${hostname}:3000`;
  }
  return '/';
};

const SOCKET_URL = getSocketUrl();

// Server từ chối handshake bằng các mã này → phải đăng nhập lại
const FATAL_AUTH_ERRORS = ['NO_TOKEN', 'TOKEN_EXPIRED', 'TOKEN_INVALID', 'ACCOUNT_DISABLED', 'USER_NOT_FOUND', 'NO_ROLE'];

const SocketContext = createContext(null);

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }) => {
  const { user, logout } = useAuth();
  const userId = user?.id;
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  // Chỉ nối lại khi đổi người dùng (login/logout), không phải mỗi lần object user đổi
  useEffect(() => {
    if (!userId || !window.localStorage.getItem('token')) {
      queueMicrotask(() => {
        setSocket(null);
        setConnected(false);
      });
      return;
    }

    const newSocket = io(SOCKET_URL, {
      // Hàm → mỗi lần (nối lại) đều đọc token mới nhất
      auth: (cb) => cb({ token: window.localStorage.getItem('token') }),
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
      timeout: 5000,
    });

    let retryTimer = null;

    newSocket.on('connect', () => {
      console.log('[Socket.IO] ✅ Đã kết nối:', newSocket.id);
      setConnected(true);
    });

    newSocket.on('disconnect', (reason) => {
      console.log('[Socket.IO] ❌ Ngắt kết nối:', reason);
      setConnected(false);
    });

    newSocket.on('connect_error', (err) => {
      console.warn('[Socket.IO] ⚠️ Lỗi kết nối:', err.message);
      setConnected(false);

      if (FATAL_AUTH_ERRORS.includes(err.message)) {
        newSocket.disconnect();
        logout();
        return;
      }
      // Server từ chối (VD AUTH_ERROR) thì socket không tự nối lại → tự thử lại sau 5s
      if (!newSocket.active) {
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => newSocket.connect(), 5000);
      }
    });

    queueMicrotask(() => setSocket(newSocket));

    return () => {
      clearTimeout(retryTimer);
      newSocket.removeAllListeners();
      newSocket.disconnect();
    };
  }, [userId, logout]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};