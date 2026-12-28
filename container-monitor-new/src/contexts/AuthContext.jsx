// src/contexts/AuthContext.jsx
// Hỗ trợ Optimistic Session Boot: hiển thị giao diện ngay lập tức nếu localStorage đã có phiên,
// đồng thời xác minh lại token + tokenVersion + role với /api/auth/me chạy ngầm.
import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { resetPersistentState } from "../hooks/usePersistentState";
import { useTelemetryStore } from "../stores/telemetryStore";
import api from "../services/api";

const AuthContext = createContext(null);

function readInitialAuthState() {
  if (typeof window === "undefined") {
    return { user: null, loading: false };
  }
  const token = window.localStorage.getItem("token");
  if (!token) return { user: null, loading: false };

  try {
    const saved = window.localStorage.getItem("user");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.id && parsed.role) {
        // Optimistic boot: không khóa màn hình chờ khi đã có cache user hợp lệ
        return { user: parsed, loading: false };
      }
    }
  } catch {
    window.localStorage.removeItem("user");
  }
  return { user: null, loading: true };
}

const clearSession = () => {
  window.localStorage.removeItem("token");
  window.localStorage.removeItem("user");
  resetPersistentState();
};

export const AuthProvider = ({ children }) => {
  const initial = useMemo(() => readInitialAuthState(), []);
  const [user, setUser] = useState(initial.user);
  const [loading, setLoading] = useState(initial.loading);

  useEffect(() => {
    useTelemetryStore.getState().syncOwner(user?.id ?? null);
  }, [user?.id]);

  // Xác minh token + làm mới role ngầm qua /api/auth/me
  useEffect(() => {
    let cancelled = false;

    const verifySession = async () => {
      const token = window.localStorage.getItem("token");
      if (!token) {
        if (!cancelled) setLoading(false);
        return;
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
        if (!cancelled) {
          setUser((prev) => {
            if (
              prev &&
              prev.id === next.id &&
              prev.name === next.name &&
              prev.email === next.email &&
              prev.role === next.role &&
              prev.isDemoGuest === next.isDemoGuest
            ) {
              return prev;
            }
            return next;
          });
        }
      } catch (err) {
        const status = err.response?.status;
        // Token hỏng / hết hạn / user bị khóa → xóa phiên ngay lập tức
        if (status === 401 || status === 403) {
          clearSession();
          if (!cancelled) setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    verifySession();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    const { token, user: nextUser } = response.data;
    resetPersistentState();
    window.localStorage.setItem("token", token);
    window.localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
    return response.data;
  }, []);

  const loginAsGuest = useCallback(async () => {
    const response = await api.post("/auth/guest");
    const { token, user: nextUser } = response.data;
    resetPersistentState();
    window.localStorage.setItem("token", token);
    window.localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
    return response.data;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      loginAsGuest,
      logout,
      isAuthenticated: Boolean(user),
      isAdmin: () => user?.role === "Admin",
      isDriver: () => user?.role === "Driver",
      isGuest: () => user?.role === "Guest",
    }),
    [user, loading, login, loginAsGuest, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
