// src/context/AuthContext.js
import React, { createContext, useState, useEffect, useContext, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authApi } from '../api/authApi';
import { setUnauthorizedHandler } from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // client.js đã xóa AsyncStorage khi gặp 401, ở đây chỉ cần reset state
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Khôi phục phiên khi mở app
  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      try {
        const [[, storedToken], [, storedUser]] = await AsyncStorage.multiGet(['token', 'user']);
        if (!storedToken || !storedUser) return;

        const parsed = JSON.parse(storedUser);
        setToken(storedToken);
        setUser(parsed); // hiện giao diện ngay, không chờ mạng

        // Xác thực lại với server ở nền (không chặn màn hình khởi động)
        authApi
          .getMe()
          .then(async (res) => {
            if (cancelled || !res?.data) return;
            const fresh = { ...parsed, ...res.data };
            await AsyncStorage.setItem('user', JSON.stringify(fresh));
            setUser(fresh);
          })
          .catch(() => {
            // 401 đã được client.js xử lý; lỗi mạng thì giữ phiên cũ
          });
      } catch (error) {
        console.error('Lỗi khôi phục session:', error);
        await AsyncStorage.multiRemove(['token', 'user']).catch(() => {});
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // Backend login trả về: { message, token, user: { id, name, email, role } }
  const login = useCallback(async (email, password) => {
    const response = await authApi.login(email, password);
    const { token: jwtToken, user: userData } = response;

    // Lưu storage trước, rồi mới set state (để request kế tiếp đã có token)
    await AsyncStorage.multiSet([
      ['token', jwtToken],
      ['user', JSON.stringify(userData)],
    ]);

    setToken(jwtToken);
    setUser(userData);
    return userData;
  }, []);

  const loginAsGuest = useCallback(async () => {
    const response = await authApi.guestLogin();
    const { token: jwtToken, user: userData } = response;
    await AsyncStorage.multiSet([
      ['token', jwtToken],
      ['user', JSON.stringify(userData)],
    ]);
    setToken(jwtToken);
    setUser(userData);
    return userData;
  }, []);

  const logout = useCallback(async () => {
    // Backend không có endpoint logout → chỉ xóa phiên local
    await AsyncStorage.multiRemove(['token', 'user']).catch(() => {});
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, token, isLoading, isAuthenticated: !!user, login, loginAsGuest, logout }),
    [user, token, isLoading, login, loginAsGuest, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider');
  }
  return context;
};