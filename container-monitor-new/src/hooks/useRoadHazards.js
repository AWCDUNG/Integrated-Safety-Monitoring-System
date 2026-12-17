// src/hooks/useRoadHazards.js
// Hook đồng bộ danh sách sự cố giao thông trực tuyến (Mức 2) qua REST + Socket.IO
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';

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
  const [hazards, setHazards] = useState([]);
  const [loading, setLoading] = useState(false);

  const canReport = Boolean(isAdmin?.() || isDriver?.());

  const fetchHazards = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/road-hazards');
      const items = Array.isArray(res.data?.data) ? res.data.data : [];
      setHazards(pruneExpired(items));
    } catch (err) {
      console.warn('[useRoadHazards] Không tải được danh sách sự cố đường:', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/road-hazards')
      .then((res) => {
        if (cancelled) return;
        const items = Array.isArray(res.data?.data) ? res.data.data : [];
        setHazards(pruneExpired(items));
      })
      .catch((err) => {
        if (!cancelled) {
          console.warn('[useRoadHazards] Không tải được danh sách sự cố đường:', getErrorMessage(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Đồng bộ tức thì khi có Admin/Tài xế khác thêm hoặc xác nhận thông đường
  useEffect(() => {
    if (!socket) return undefined;
    const handleUpdate = (payload) => {
      if (!payload) return;
      if (payload.action === 'created' && payload.hazard?._id) {
        setHazards((prev) => {
          const rest = prev.filter((item) => String(item._id) !== String(payload.hazard._id));
          return pruneExpired([payload.hazard, ...rest]);
        });
      } else if (payload.action === 'resolved' && payload.id) {
        setHazards((prev) => prev.filter((item) => String(item._id) !== String(payload.id)));
      }
    };
    socket.on('roadHazard:updated', handleUpdate);
    return () => socket.off('roadHazard:updated', handleUpdate);
  }, [socket]);

  // Tự dọn các sự cố hết hạn trên client mỗi 60 giây
  useEffect(() => {
    const timer = setInterval(() => {
      setHazards((prev) => {
        const next = pruneExpired(prev);
        return next.length === prev.length ? prev : next;
      });
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const createHazard = useCallback(async (payload) => {
    try {
      const res = await api.post('/road-hazards', payload);
      const created = res.data?.data;
      if (created?._id) {
        setHazards((prev) => {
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
      setHazards((prev) => prev.filter((item) => String(item._id) !== String(id)));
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
        const ownerId = typeof hazard.reportedBy === 'object' ? hazard.reportedBy?._id : hazard.reportedBy;
        const currentUserId = user.id || user._id;
        return Boolean(ownerId && currentUserId && String(ownerId) === String(currentUserId));
      }
      return false;
    },
    [user, isAdmin, isDriver]
  );

  return {
    hazards,
    loading,
    canReport,
    fetchHazards,
    createHazard,
    resolveHazard,
    canResolveHazard,
  };
}
