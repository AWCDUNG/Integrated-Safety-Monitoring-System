// src/hooks/useRoadHazards.js
// Hook đồng bộ danh sách sự cố giao thông trực tuyến (Mức 2) qua TanStack Query + Socket.IO
// Dashboard và GPS Tracking dùng chung 1 cache duy nhất, cập nhật tức thì (Optimistic Cache Update).
import { useCallback, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { queryClient, queryKeys, fetchRoadHazards } from '../lib/queryClient';

function pruneExpired(list) {
  const now = Date.now();
  return (list || []).filter((h) => {
    if (!h || h.status === 'resolved') return false;
    if (!h.expiresAt) return true;
    return new Date(h.expiresAt).getTime() > now;
  });
}

export default function useRoadHazards() {
  const { user, isAdmin, isDriver } = useAuth();
  const { socket } = useSocket();

  const canReport = Boolean(isAdmin?.() || isDriver?.());

  const hazardsQuery = useQuery({
    queryKey: queryKeys.roadHazards(),
    queryFn: async () => pruneExpired(await fetchRoadHazards()),
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const hazards = useMemo(() => pruneExpired(hazardsQuery.data || []), [hazardsQuery.data]);

  const fetchHazards = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.roadHazards() });
  }, []);

  // Đồng bộ tức thì vào cache TanStack Query khi có Admin/Tài xế khác thêm hoặc gỡ sự cố
  useEffect(() => {
    if (!socket) return undefined;
    const handleUpdate = (payload) => {
      if (!payload) return;
      queryClient.setQueryData(queryKeys.roadHazards(), (prev = []) => {
        if (payload.action === 'created' && payload.hazard?._id) {
          const rest = prev.filter((item) => String(item._id) !== String(payload.hazard._id));
          return pruneExpired([payload.hazard, ...rest]);
        }
        if (payload.action === 'resolved' && payload.id) {
          return prev.filter((item) => String(item._id) !== String(payload.id));
        }
        return prev;
      });
    };
    socket.on('roadHazard:updated', handleUpdate);
    return () => socket.off('roadHazard:updated', handleUpdate);
  }, [socket]);

  // Tự dọn các sự cố hết hạn trên cache mỗi 60 giây
  useEffect(() => {
    const timer = setInterval(() => {
      queryClient.setQueryData(queryKeys.roadHazards(), (prev) => {
        if (!Array.isArray(prev)) return prev;
        const next = pruneExpired(prev);
        return next.length === prev.length ? prev : next;
      });
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const createHazard = useCallback(async (payload) => {
    try {
      const res = await api.post('/road-hazards', payload);
      const created = res.data?.data;
      if (created?._id) {
        queryClient.setQueryData(queryKeys.roadHazards(), (prev = []) => {
          const rest = prev.filter((item) => String(item._id) !== String(created._id));
          return pruneExpired([created, ...rest]);
        });
      }
      toast.success('Đã ghim cảnh báo sự cố lên bản đồ');
      return created;
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Không thể tạo cảnh báo sự cố');
      throw err;
    }
  }, []);

  const resolveHazard = useCallback(async (id) => {
    if (!id) return;
    try {
      await api.patch(`/road-hazards/${id}/resolve`);
      queryClient.setQueryData(queryKeys.roadHazards(), (prev = []) =>
        prev.filter((item) => String(item._id) !== String(id))
      );
      toast.success('Đã xác nhận thông đường');
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Không thể cập nhật trạng thái sự cố');
    }
  }, []);

  const canResolveHazard = useCallback(
    (hazard) => {
      if (!user || !hazard) return false;
      if (isAdmin?.()) return true;
      if (isDriver?.()) {
        return String(hazard.reportedBy || '') === String(user.id || '');
      }
      return false;
    },
    [user, isAdmin, isDriver]
  );

  return {
    hazards,
    loading: hazardsQuery.isLoading,
    canReport,
    fetchHazards,
    createHazard,
    resolveHazard,
    canResolveHazard,
  };
}
