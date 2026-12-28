// src/hooks/useDeviceHistory.js
// Dùng chung 1 TanStack Query cache (/device-data/history?limit=60) cho cả 4 trang cảm biến
// thay vì gọi lặp 4 lần riêng lẻ cho cùng một thiết bị.
import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys, fetchDeviceHistory } from '@/lib/queryClient';
import { usePersistentState } from './usePersistentState';

export default function useDeviceHistory(namespace, deviceId, data, mapRecord, maxPoints = 120) {
  const keySuffix = deviceId || 'none';
  const [history, setHistory] = usePersistentState(`${namespace}:history:${keySuffix}`, []);
  const [paused, setPaused] = usePersistentState(`${namespace}:paused:${keySuffix}`, false);

  const fetchLimit = Math.min(maxPoints, 60);
  const validDevice = Boolean(deviceId && deviceId !== 'undefined');

  // Cache dùng chung theo deviceId (không nhân bản theo namespace) → 4 trang cảm biến chỉ gọi API 1 lần duy nhất
  const historyQuery = useQuery({
    queryKey: queryKeys.deviceHistory(deviceId, { limit: fetchLimit, fields: 'all' }),
    queryFn: () => fetchDeviceHistory(deviceId, { limit: fetchLimit }),
    enabled: validDevice,
    staleTime: 45_000,
  });

  const hydratedPoints = useMemo(() => {
    const rawRows = historyQuery.data;
    if (!Array.isArray(rawRows) || rawRows.length === 0) return null;
    const sorted = [...rawRows].sort(
      (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
    );
    const mapped = sorted.map(mapRecord).filter(Boolean);
    return mapped.length ? mapped : null;
  }, [historyQuery.data, mapRecord]);

  // Nạp các điểm lịch sử từ TanStack Query vào mảng history cục bộ (tránh trùng timestamp)
  useEffect(() => {
    if (!hydratedPoints) return;
    setHistory((prev) => {
      const existingTs = new Set(prev.map((p) => p.t));
      const fresh = hydratedPoints.filter((m) => !existingTs.has(m.t));
      if (!fresh.length) return prev;
      const merged = [...fresh, ...prev];
      merged.sort((a, b) => a.t - b.t);
      return merged.slice(-maxPoints);
    });
  }, [hydratedPoints, maxPoints, setHistory]);

  // Ghi thêm điểm mới từ Socket.IO / latest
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
