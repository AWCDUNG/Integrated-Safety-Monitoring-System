// src/hooks/useSensorData.js
// Hook cảm biến hợp nhất chạy trên TanStack Query v5 (cache toàn cục) + Zustand telemetryStore (real-time Socket.IO)
import { useEffect, useState, useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getErrorMessage } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import {
  queryClient,
  queryKeys,
  fetchContainers,
  fetchDeviceLatest,
} from "@/lib/queryClient";
import { useTelemetryStore } from "@/stores/telemetryStore";

export function invalidateContainersCache() {
  queryClient.invalidateQueries({ queryKey: ["containers"] });
  queryClient.invalidateQueries({ queryKey: queryKeys.allDevicesLatest() });
}

export default function useSensorData() {
  const { user } = useAuth();
  const role = user?.role;
  const canViewFleet = role === "Admin" || role === "Guest";
  const scope = canViewFleet ? "fleet" : "my";

  const containersQuery = useQuery({
    queryKey: queryKeys.containers(scope),
    queryFn: () => fetchContainers(canViewFleet),
    enabled: Boolean(role),
    staleTime: 30_000,
  });

  const containers = useMemo(() => containersQuery.data || [], [containersQuery.data]);
  const [manualDevice, setManualDevice] = useState("");

  // Tự động chọn xe đầu tiên khi chưa chọn hoặc xe đã bị xóa
  const selectedDevice = useMemo(() => {
    if (manualDevice && containers.some((c) => c.deviceId === manualDevice)) {
      return manualDevice;
    }
    const firstId = containers[0]?.deviceId;
    return firstId && firstId !== "undefined" ? firstId : "";
  }, [manualDevice, containers]);

  const handleSelectDevice = useCallback((nextId) => {
    setManualDevice(nextId || "");
  }, []);

  // Đọc trực tiếp gói real-time từ Zustand cho đúng thiết bị đang xem (cô lập re-render)
  const liveRecord = useTelemetryStore((state) =>
    selectedDevice ? state.latestByDevice[selectedDevice] || null : null
  );

  // Chỉ fetch /device-data/latest nếu chưa có bản mới trong Zustand (hoặc stale > 20s)
  const latestQuery = useQuery({
    queryKey: queryKeys.deviceLatest(selectedDevice),
    queryFn: () => fetchDeviceLatest(selectedDevice),
    enabled: Boolean(selectedDevice),
    staleTime: 20_000,
  });

  // Đồng bộ bản REST vào Zustand nếu chưa có gói Socket.IO mới hơn
  useEffect(() => {
    if (latestQuery.data?.deviceId) {
      useTelemetryStore.getState().hydrateMany([latestQuery.data]);
    }
  }, [latestQuery.data]);

  const data = useMemo(() => {
    const candidate = liveRecord || latestQuery.data || null;
    if (candidate && (!selectedDevice || !candidate.deviceId || candidate.deviceId === selectedDevice)) {
      return candidate;
    }
    return null;
  }, [liveRecord, latestQuery.data, selectedDevice]);

  const loading =
    (containersQuery.isLoading && containers.length === 0) ||
    (Boolean(selectedDevice) && !data && latestQuery.isLoading);

  const error = useMemo(() => {
    if (containersQuery.isError && containers.length === 0) {
      return getErrorMessage(
        containersQuery.error,
        "Không thể tải danh sách container. Đang hiển thị giao diện ở chế độ chờ."
      );
    }
    if (latestQuery.isError && !data && latestQuery.error?.response?.status === 403) {
      return "Bạn không có quyền truy cập thiết bị này.";
    }
    return "";
  }, [containersQuery.isError, containersQuery.error, containers.length, latestQuery.isError, latestQuery.error, data]);

  return {
    data,
    containers,
    selectedDevice,
    setSelectedDevice: handleSelectDevice,
    loading,
    error,
  };
}
