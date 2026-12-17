// hooks/useSensorData.js
import { useEffect, useState, useRef, useCallback } from "react";
import api, { getErrorMessage } from "@/services/api";
import { useSocket } from "@/contexts/SocketContext";
import { useAuth } from "@/contexts/AuthContext";

// Cache cấp module (tải tức thì giữa các trang), gắn với 1 user — đổi user thì xóa
let cacheOwner = null;
let cachedContainers = null;
let cachedLatestData = {};

const syncCacheOwner = (userId) => {
  if (cacheOwner !== userId) {
    cacheOwner = userId;
    cachedContainers = null;
    cachedLatestData = {};
  }
};

export function invalidateContainersCache() {
  cachedContainers = null;
  cachedLatestData = {};
}

export default function useSensorData() {
  const { socket } = useSocket();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const role = user?.role;
  const canViewFleet = role === "Admin" || role === "Guest";

  const [containers, setContainers] = useState(() => {
    syncCacheOwner(userId);
    return cachedContainers || [];
  });
  const initialDevice = containers[0]?.deviceId || "";
  const [selectedDevice, setSelectedDevice] = useState(initialDevice);
  const [data, setData] = useState(() => (initialDevice ? cachedLatestData[initialDevice] || null : null));
  const [loading, setLoading] = useState(() => !initialDevice && !cachedContainers);
  const [error, setError] = useState("");
  const selectedDeviceRef = useRef(initialDevice);

  useEffect(() => {
    syncCacheOwner(userId);
  }, [userId]);

  const handleSelectDevice = useCallback((nextId) => {
    selectedDeviceRef.current = nextId;
    setSelectedDevice(nextId);
    setData(nextId ? cachedLatestData[nextId] || null : null);
    setError("");
  }, []);

  // Đồng bộ ref khi device thay đổi từ luồng khởi tạo
  useEffect(() => {
    selectedDeviceRef.current = selectedDevice;
    if (!selectedDevice) return;
    const cached = cachedLatestData[selectedDevice];
    queueMicrotask(() => {
      setData(cached || null);
      if (cached) setLoading(false);
    });
  }, [selectedDevice]);

  // Danh sách xe: Admin/Guest (chỉ đọc) → /containers, Driver → /containers/my
  useEffect(() => {
    if (!role) return;
    let cancelled = false;

    const loadContainers = async () => {
      try {
        const response = await api.get(canViewFleet ? "/containers" : "/containers/my");
        const raw = response.data.data;
        const list = canViewFleet ? raw || [] : raw ? [raw] : [];
        if (cancelled) return;

        cachedContainers = list;
        setContainers(list);
        setError("");

        const firstId = list[0]?.deviceId;
        if (!selectedDeviceRef.current && firstId && firstId !== "undefined") {
          handleSelectDevice(firstId);
        } else if (list.length === 0 || !firstId || firstId === "undefined") {
          setLoading(false);
        }
      } catch (err) {
        if (cancelled) return;
        if (!canViewFleet && err.response?.status === 404) {
          // Driver chưa được gán xe — không coi là lỗi chặn giao diện
          cachedContainers = [];
          setContainers([]);
          setError("");
          setLoading(false);
          return;
        }
        if (!cachedContainers) {
          setError(getErrorMessage(err, "Không thể tải danh sách container. Đang hiển thị giao diện ở chế độ chờ."));
          setLoading(false);
        }
      }
    };

    loadContainers();
    return () => {
      cancelled = true;
    };
  }, [role, canViewFleet, handleSelectDevice]);

  // Lấy dữ liệu mới nhất khi chọn thiết bị (không báo lỗi đỏ khi thiết bị chưa gửi gói tin đầu tiên)
  useEffect(() => {
    if (!selectedDevice || selectedDevice === "undefined") return;
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;
      if (!cachedLatestData[selectedDevice]) setLoading(true);
      setError("");
    });

    api
      .get("/device-data/latest", { params: { deviceId: selectedDevice } })
      .then((response) => {
        if (cancelled) return;
        const item = response.data.data;
        if (item) {
          cachedLatestData[selectedDevice] = item;
          setData(item);
        } else if (!cachedLatestData[selectedDevice]) {
          setData(null);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (!cachedLatestData[selectedDevice]) {
          setData(null);
          if (err.response?.status === 403) {
            setError("Bạn không có quyền truy cập thiết bị này.");
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDevice]);

  // Real-time: Admin/Guest nhận mọi xe, Driver chỉ nhận xe của mình (server chia room)
  useEffect(() => {
    if (!socket) return;

    const handleNewData = (newRecord) => {
      if (!newRecord?.deviceId) return;
      cachedLatestData[newRecord.deviceId] = newRecord;
      if (newRecord.deviceId === selectedDeviceRef.current) {
        setData(newRecord);
        setError("");
        setLoading(false);
      }
    };

    socket.on("newDeviceData", handleNewData);
    return () => socket.off("newDeviceData", handleNewData);
  }, [socket]);

  const matchedData =
    data && (!selectedDevice || !data.deviceId || data.deviceId === selectedDevice)
      ? data
      : null;

  return { data: matchedData, containers, selectedDevice, setSelectedDevice: handleSelectDevice, loading, error };
}
