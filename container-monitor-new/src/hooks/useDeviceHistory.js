// src/hooks/useDeviceHistory.js
// Lưu lịch sử mẫu cảm biến theo từng deviceId (không trộn dữ liệu giữa các xe)
// Tự động nạp tối đa 60 mẫu gần nhất từ /api/device-data/history nếu cache trống
import { useEffect } from 'react';
import api from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { onResetPersistentState, usePersistentState } from './usePersistentState';

const hydratedDevices = new Set();
onResetPersistentState(() => hydratedDevices.clear());

export default function useDeviceHistory(namespace, deviceId, data, mapRecord, maxPoints = 120) {
  const { user } = useAuth();
  const userId = user?.id ?? 'anon';

  const keySuffix = deviceId || 'none';
  const [history, setHistory] = usePersistentState(`${namespace}:history:${keySuffix}`, []);
  const [paused, setPaused] = usePersistentState(`${namespace}:paused:${keySuffix}`, false);

  const hKey = `${userId}:${namespace}:${deviceId}`;

  // Tải lịch sử ban đầu từ MongoDB khi lần đầu mở xe này (khóa theo userId)
  useEffect(() => {
    if (!deviceId || deviceId === 'undefined') return;
    if (hydratedDevices.has(hKey)) return;
    hydratedDevices.add(hKey);

    let cancelled = false;
    api.get('/device-data/history', { params: { deviceId, limit: Math.min(maxPoints, 60) } })
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res.data?.data) ? [...res.data.data] : [];
        rows.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
        const mapped = rows.map(mapRecord).filter(Boolean);
        if (!mapped.length) return;

        setHistory((prev) => {
          const existingTs = new Set(prev.map((p) => p.t));
          const merged = [...mapped.filter((m) => !existingTs.has(m.t)), ...prev];
          merged.sort((a, b) => a.t - b.t);
          return merged.slice(-maxPoints);
        });
      })
      .catch(() => {
        hydratedDevices.delete(hKey);
      });

    return () => { cancelled = true; };
  }, [hKey, deviceId, mapRecord, maxPoints, setHistory]);

  // Ghi thêm điểm mới từ latest / Socket.IO
  useEffect(() => {
    if (paused || !data || (deviceId && data.deviceId && data.deviceId !== deviceId)) return;
    const point = mapRecord(data);
    if (!point) return;

    setHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.abs(point.t - last.t) < 500) return prev;
      return [...prev, point].slice(-maxPoints);
    });
  }, [data, deviceId, paused, mapRecord, maxPoints, setHistory]);

  return { history, setHistory, paused, setPaused };
}
