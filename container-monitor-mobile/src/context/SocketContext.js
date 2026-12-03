// src/context/SocketContext.js
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io } from 'socket.io-client';
import { CONFIG } from '../config';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

const FATAL_AUTH_ERRORS = ['NO_TOKEN', 'TOKEN_EXPIRED', 'TOKEN_INVALID', 'ACCOUNT_DISABLED', 'USER_NOT_FOUND', 'NO_ROLE'];

export const SocketProvider = ({ children }) => {
  const { token, isAuthenticated, logout } = useAuth();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [latestDeviceData, setLatestDeviceData] = useState(null);
  const [latestByDevice, setLatestByDevice] = useState({});

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setSocket(null);
      setIsConnected(false);
      setLatestDeviceData(null);
      setLatestByDevice({});
      return;
    }

    const s = io(CONFIG.SOCKET_URL, {
      auth: async (cb) => {
        const latestToken = await AsyncStorage.getItem('token').catch(() => null);
        cb({ token: latestToken || token });
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 8000,
      timeout: 6000,
    });

    let retryTimer = null;

    s.on('connect', () => {
      setIsConnected(true);
    });
    s.on('disconnect', () => {
      setIsConnected(false);
    });
    s.on('connect_error', (err) => {
      setIsConnected(false);
      if (FATAL_AUTH_ERRORS.includes(err.message)) {
        s.disconnect();
        logout();
        return;
      }
      if (!s.active) {
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => s.connect(), 5000);
      }
    });

    s.on('newDeviceData', (data) => {
      const stamped = { ...data, receivedAt: Date.now() };
      setLatestDeviceData(stamped);
      if (data?.deviceId) {
        setLatestByDevice((prev) => ({ ...prev, [data.deviceId]: stamped }));
      }
    });

    setSocket(s);

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !s.connected) s.connect();
    });

    return () => {
      clearTimeout(retryTimer);
      appStateSub.remove();
      s.removeAllListeners();
      s.disconnect();
    };
  }, [isAuthenticated, token, logout]);

  const value = useMemo(
    () => ({ socket, isConnected, latestDeviceData, latestByDevice }),
    [socket, isConnected, latestDeviceData, latestByDevice]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket phải được sử dụng bên trong SocketProvider');
  }
  return context;
};
