// src/lib/queryClient.js
// Bộ nhớ đệm Server-State toàn cục (TanStack Query v5) dùng chung cho tất cả trang và Router Prefetching
import { QueryClient } from '@tanstack/react-query';
import api from '@/services/api';
import { onResetPersistentState } from '@/hooks/usePersistentState';

const NON_RETRY_STATUSES = new Set([400, 401, 403, 404, 429]);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        const status = error?.response?.status;
        if (status && NON_RETRY_STATUSES.has(status)) return false;
        return failureCount < 1;
      },
    },
  },
});

// Tự xóa toàn bộ query cache khi đăng xuất hoặc đổi tài khoản
onResetPersistentState(() => {
  queryClient.clear();
});

export const queryKeys = {
  containers: (scope = 'fleet') => ['containers', scope],
  unassignedDrivers: () => ['containers', 'unassigned-drivers'],
  allDevicesLatest: () => ['device-data', 'all-latest'],
  deviceLatest: (deviceId) => ['device-data', 'latest', deviceId],
  deviceHistory: (deviceId, { limit = 60, from = '', fields = 'all' } = {}) => [
    'device-data',
    'history',
    deviceId,
    limit,
    from || '',
    fields || 'all',
  ],
  activeTrips: () => ['schedules', 'active'],
  roadHazards: () => ['road-hazards'],
  alerts: (params = {}) => ['alerts', params],
  alertSummary: () => ['alerts', 'summary'],
};

export async function fetchContainers(canViewFleet) {
  try {
    const res = await api.get(canViewFleet ? '/containers' : '/containers/my');
    const raw = res.data?.data;
    return canViewFleet ? raw || [] : raw ? [raw] : [];
  } catch (err) {
    if (!canViewFleet && err?.response?.status === 404) {
      return [];
    }
    throw err;
  }
}

export async function fetchAllDevicesLatest() {
  const res = await api.get('/device-data/all');
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

export async function fetchDeviceLatest(deviceId) {
  if (!deviceId || deviceId === 'undefined') return null;
  const res = await api.get('/device-data/latest', { params: { deviceId } });
  return res.data?.data || null;
}

export async function fetchDeviceHistory(deviceId, { limit = 60, from, fields } = {}) {
  if (!deviceId || deviceId === 'undefined') return [];
  const params = { deviceId, limit };
  if (from) params.from = from;
  if (fields && fields !== 'all') params.fields = fields;
  const res = await api.get('/device-data/history', { params });
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

export async function fetchActiveTrips() {
  const res = await api.get('/schedules/active');
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

export async function fetchRoadHazards() {
  const res = await api.get('/road-hazards');
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

function readCachedRole() {
  if (typeof window === 'undefined') return null;
  try {
    if (!window.localStorage.getItem('token')) return null;
    const raw = window.localStorage.getItem('user');
    if (!raw) return null;
    return JSON.parse(raw)?.role || null;
  } catch {
    return null;
  }
}

/**
 * Gọi từ TanStack Router `loader` (kết hợp defaultPreload: "intent").
 * Không chặn chuyển trang (non-blocking) — chỉ nạp trước vào TanStack Query cache khi di chuột lên menu.
 */
export function prefetchRouteData(routeKey) {
  const role = readCachedRole();
  if (!role) return;

  const canViewFleet = role === 'Admin' || role === 'Guest';
  const scope = canViewFleet ? 'fleet' : 'my';

  if (routeKey === 'dashboard' || routeKey === 'gps') {
    void queryClient.prefetchQuery({
      queryKey: queryKeys.containers(scope),
      queryFn: () => fetchContainers(canViewFleet),
      staleTime: 30_000,
    });
    if (canViewFleet) {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.allDevicesLatest(),
        queryFn: fetchAllDevicesLatest,
        staleTime: 15_000,
      });
    }
    void queryClient.prefetchQuery({
      queryKey: queryKeys.roadHazards(),
      queryFn: fetchRoadHazards,
      staleTime: 30_000,
    });
    if (routeKey === 'dashboard') {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.activeTrips(),
        queryFn: fetchActiveTrips,
        staleTime: 20_000,
      });
    }
    return;
  }

  if (routeKey === 'alerts' && role === 'Admin') {
    void queryClient.prefetchQuery({
      queryKey: queryKeys.alertSummary(),
      queryFn: async () => (await api.get('/alerts/summary')).data?.data || {},
      staleTime: 15_000,
    });
    return;
  }

  if (routeKey === 'containers' && role === 'Admin') {
    void queryClient.prefetchQuery({
      queryKey: queryKeys.containers('fleet'),
      queryFn: () => fetchContainers(true),
      staleTime: 30_000,
    });
  }
}
