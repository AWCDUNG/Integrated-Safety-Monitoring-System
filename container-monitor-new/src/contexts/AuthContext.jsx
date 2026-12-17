// src/contexts/AuthContext.jsx
import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { resetPersistentState } from "../hooks/usePersistentState";
import api from "../services/api";

const AuthContext = createContext(null);

const clearSession = () => {
  window.localStorage.removeItem("token");
  window.localStorage.removeItem("user");
  resetPersistentState();
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Khởi động: đọc cache rồi xác minh token + làm mới role bằng /auth/me
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const token = window.localStorage.getItem("token");
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const saved = window.localStorage.getItem("user");
        if (saved) setUser(JSON.parse(saved));
      } catch {
        window.localStorage.removeItem("user");
      }

      try {
        const res = await api.get("/auth/me", { timeout: 8000 });
        const me = res.data.data;
        const next = {
          id: me.id,
          name: me.name,
          email: me.email,
          role: me.role,
          isDemoGuest: Boolean(me.isDemoGuest),
        };
        window.localStorage.setItem("user", JSON.stringify(next));
        if (!cancelled) setUser(next);
      } catch (err) {
        const status = err.response?.status;
        // Token hỏng / user bị khóa → xóa phiên. Lỗi mạng → giữ cache, thử lại sau
        if (status === 401 || status === 403) {
          clearSession();
          if (!cancelled) setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    init();
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    const { token, user: nextUser } = response.data;
    window.localStorage.setItem("token", token);
    window.localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
    return response.data;
  }, []);

  const loginAsGuest = useCallback(async () => {
    const response = await api.post("/auth/guest");
    const { token, user: nextUser } = response.data;
    window.localStorage.setItem("token", token);
    window.localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
    return response.data;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    login,
    loginAsGuest,
    logout,
    isAuthenticated: Boolean(user),
    isAdmin: () => user?.role === "Admin",
    isDriver: () => user?.role === "Driver",
    isGuest: () => user?.role === "Guest",
  }), [user, loading, login, loginAsGuest, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};