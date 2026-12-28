// src/contexts/SocketContext.jsx
// Context quản lý kết nối Socket.IO — tự động connect/disconnect theo auth state
// Đồng bộ luồng cảm biến real-time tập trung vào Zustand telemetryStore và làm mới TanStack Query cache khi có sự kiện.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useTelemetryStore } from '../stores/telemetryStore';
import { queryClient, queryKeys } from '../lib/queryClient';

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
      useTelemetryStore.getState().setConnected(false);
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
      useTelemetryStore.getState().setConnected(true);
    });

    newSocket.on('disconnect', (reason) => {
      console.log('[Socket.IO] ❌ Ngắt kết nối:', reason);
      setConnected(false);
      useTelemetryStore.getState().setConnected(false);
    });

    // Luồng cảm biến tập trung nuôi toàn bộ app qua Zustand (không mất dữ liệu khi đổi trang)
    newSocket.on('newDeviceData', (record) => {
      if (record?.deviceId) {
        useTelemetryStore.getState().ingestRecord(record);
      }
    });

    // Đồng bộ cache nền cho lịch trình đang chạy khi có cập nhật
    newSocket.on('schedule:updated', () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.activeTrips() });
    });

    newSocket.on('connect_error', (err) => {
      console.warn('[Socket.IO] ⚠️ Lỗi kết nối:', err.message);
      setConnected(false);
      useTelemetryStore.getState().setConnected(false);

      if (FATAL_AUTH_ERRORS.includes(err.message)) {
        newSocket.disconnect();
        logout();
        return;
      }
      if (!newSocket.active) {
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => newSocket.connect(), 5000);
      }
    });

    queueMicrotask(() => setSocket(newSocket));

    return () => {
      clearTimeout(retryTimer);
      useTelemetryStore.getState().setConnected(false);
      newSocket.removeAllListeners();
      newSocket.disconnect();
    };
  }, [userId, logout]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};
