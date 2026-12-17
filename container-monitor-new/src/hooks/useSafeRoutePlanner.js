// src/hooks/useSafeRoutePlanner.js
// Hook quản lý Định tuyến lộ trình (A → B) hỗ trợ song song 2 chế độ: "Ít nguy hiểm nhất" & "Đường ngắn nhất (Chuẩn Google Maps)"
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { fetchRawOsrmRoutes, enrichOsrmRoutes, reverseGeocodeVN } from '../lib/safeRouting';

export default function useSafeRoutePlanner({
  vehicleCoord = null, // { lat, lng, label } | null
  hazardPoints = [],   // [{ lat, lng, label, level }]
} = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const [origin, setOrigin] = useState(null);           // { address, lat, lng }
  const [destination, setDestination] = useState(null); // { address, lat, lng }
  const [pickMode, setPickMode] = useState(null);       // 'origin' | 'destination' | null
  const [priorityMode, setPriorityMode] = useState('shortest'); // 'shortest' | 'safest'
  const [rawRoutes, setRawRoutes] = useState([]);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [calculating, setCalculating] = useState(false);
  const [fitSeq, setFitSeq] = useState(0);
  const [searchSeq, setSearchSeq] = useState(0);
  const priorityModeRef = useRef(priorityMode);
  const hazardPointsRef = useRef(hazardPoints);
  const prevEndpointsKeyRef = useRef('');
  const rawOsrmRef = useRef({ key: '', raw: null, origin: null, destination: null });

  useEffect(() => {
    priorityModeRef.current = priorityMode;
  }, [priorityMode]);

  useEffect(() => {
    hazardPointsRef.current = hazardPoints;
  }, [hazardPoints]);

  useEffect(() => {
    if (!pickMode) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setPickMode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickMode]);

  const oLat = origin?.lat;
  const oLng = origin?.lng;
  const dLat = destination?.lat;
  const dLng = destination?.lng;

  // Khóa tuần tự hóa điểm nguy hiểm theo tọa độ làm tròn (~11m) & level để gói tin Socket.IO không kích hoạt lại OSRM/fitBounds
  const hazardKey = useMemo(
    () =>
      (hazardPoints || [])
        .map((p) => `${Number(p.lat).toFixed(4)},${Number(p.lng).toFixed(4)},${p.level || ''}`)
        .sort()
        .join('|'),
    [hazardPoints]
  );

  // Chỉ gọi OSRM khi tọa độ (A, B) thực sự đổi hoặc người dùng chủ động bấm Tính lại; KHÔNG tải lại theo gói tin cảm biến
  useEffect(() => {
    if (
      !Number.isFinite(oLat) ||
      !Number.isFinite(oLng) ||
      !Number.isFinite(dLat) ||
      !Number.isFinite(dLng)
    ) {
      prevEndpointsKeyRef.current = '';
      rawOsrmRef.current = { key: '', raw: null, origin: null, destination: null };
      queueMicrotask(() => {
        setRawRoutes([]);
        setSelectedRouteId(null);
        setCalculating(false);
      });
      return;
    }

    const endpointsKey = `${oLat.toFixed(5)},${oLng.toFixed(5)}->${dLat.toFixed(5)},${dLng.toFixed(5)}`;
    const shouldRefit = prevEndpointsKeyRef.current !== endpointsKey;
    prevEndpointsKeyRef.current = endpointsKey;

    const oPt = { lat: oLat, lng: oLng };
    const dPt = { lat: dLat, lng: dLng };

    if (rawOsrmRef.current.key === endpointsKey && Array.isArray(rawOsrmRef.current.raw)) {
      const list = enrichOsrmRoutes(rawOsrmRef.current.raw, oPt, dPt, hazardPointsRef.current);
      queueMicrotask(() => {
        setRawRoutes(list);
        if (shouldRefit) setFitSeq((s) => s + 1);
      });
      return;
    }

    const ctrl = new AbortController();
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setCalculating(true);
    });

    fetchRawOsrmRoutes(oPt, dPt, ctrl.signal)
      .then((rawList) => {
        if (cancelled) return;
        rawOsrmRef.current = { key: endpointsKey, raw: rawList, origin: oPt, destination: dPt };
        const list = enrichOsrmRoutes(rawList, oPt, dPt, hazardPointsRef.current);
        setRawRoutes(list);
        const preferred =
          priorityModeRef.current === 'shortest'
            ? list.find((r) => r.isShortest) || list[0]
            : list.find((r) => r.isSafest) || list[0];
        setSelectedRouteId((prev) => (list.some((r) => r.id === prev) ? prev : preferred?.id || null));
        if (shouldRefit) setFitSeq((s) => s + 1);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCalculating(false);
      });

    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [oLat, oLng, dLat, dLng, searchSeq]);

  // Khi dữ liệu cảnh báo đội xe thay đổi qua Socket.IO, chấm lại điểm trên RAM tức thì (0 gọi lại mạng, 0 chớp loading)
  useEffect(() => {
    const cached = rawOsrmRef.current;
    if (!cached.key || !Array.isArray(cached.raw) || !cached.origin || !cached.destination) return;
    const list = enrichOsrmRoutes(cached.raw, cached.origin, cached.destination, hazardPointsRef.current);
    queueMicrotask(() => setRawRoutes(list));
  }, [hazardKey]);

  // Sắp xếp danh sách hiển thị theo chế độ ưu tiên hiện tại
  const routes = useMemo(() => {
    const copy = [...rawRoutes];
    if (priorityMode === 'shortest') {
      copy.sort((a, b) => {
        if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
        return a.durationMin - b.durationMin;
      });
    } else {
      copy.sort((a, b) => {
        if (b.safetyScore !== a.safetyScore) return b.safetyScore - a.safetyScore;
        return a.distanceKm - b.distanceKm;
      });
    }
    return copy;
  }, [rawRoutes, priorityMode]);

  // Đổi nhanh chế độ "Ít nguy hiểm nhất" <-> "Đường ngắn nhất (Như Google Maps)" và căn lại khung bản đồ theo tuyến vừa chọn
  const changePriorityMode = useCallback(
    (mode) => {
      setPriorityMode(mode);
      if (rawRoutes.length > 0) {
        const target =
          mode === 'shortest'
            ? rawRoutes.find((r) => r.isShortest) || rawRoutes[0]
            : rawRoutes.find((r) => r.isSafest) || rawRoutes[0];
        if (target) {
          setSelectedRouteId(target.id);
          setFitSeq((s) => s + 1);
        }
      }
    },
    [rawRoutes]
  );

  // Chọn 1 tuyến cụ thể (từ thẻ danh sách hoặc click trực tiếp trên bản đồ) → căn bản đồ tới tuyến đó mà không tải lại OSRM
  const selectRoute = useCallback((routeId) => {
    if (!routeId) return;
    setSelectedRouteId(routeId);
    setFitSeq((s) => s + 1);
  }, []);

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) || routes[0] || null,
    [routes, selectedRouteId]
  );

  const handleMapPick = useCallback(
    async (lat, lng) => {
      if (!pickMode) return;
      const target = pickMode;
      const tempPoint = { address: `Đang lấy địa chỉ (${lat.toFixed(4)}, ${lng.toFixed(4)})...`, lat, lng };

      if (target === 'origin') {
        setOrigin(tempPoint);
        setPickMode((prev) => (prev === 'origin' && !destination ? 'destination' : null));
      } else {
        setDestination(tempPoint);
        setPickMode(null);
      }

      const resolved = await reverseGeocodeVN(lat, lng);
      if (target === 'origin') {
        setOrigin((cur) => (cur && cur.lat === lat && cur.lng === lng ? { ...cur, address: resolved } : cur));
      } else {
        setDestination((cur) => (cur && cur.lat === lat && cur.lng === lng ? { ...cur, address: resolved } : cur));
      }
    },
    [pickMode, destination]
  );

  const handleDragOrigin = useCallback(async (lat, lng) => {
    setOrigin({ address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng });
    const resolved = await reverseGeocodeVN(lat, lng);
    setOrigin((cur) => (cur && cur.lat === lat && cur.lng === lng ? { ...cur, address: resolved } : cur));
  }, []);

  const handleDragDestination = useCallback(async (lat, lng) => {
    setDestination({ address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng });
    const resolved = await reverseGeocodeVN(lat, lng);
    setDestination((cur) => (cur && cur.lat === lat && cur.lng === lng ? { ...cur, address: resolved } : cur));
  }, []);

  const useVehicleAsOrigin = useCallback(async () => {
    if (!vehicleCoord || typeof vehicleCoord.lat !== 'number' || typeof vehicleCoord.lng !== 'number') {
      toast.error('Xe đang chọn chưa có tọa độ GPS hợp lệ. Hãy chấm trên bản đồ hoặc nhập địa chỉ.');
      return;
    }
    const { lat, lng, label } = vehicleCoord;
    setOrigin({ address: label ? `Vị trí ${label}` : `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng });
    setPickMode(null);
    const resolved = await reverseGeocodeVN(lat, lng);
    setOrigin((cur) =>
      cur && cur.lat === lat && cur.lng === lng
        ? { ...cur, address: label ? `${label} (${resolved})` : resolved }
        : cur
    );
  }, [vehicleCoord]);

  const useMyLocationAsOrigin = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setOrigin({ address: `Vị trí của tôi (${lat.toFixed(4)}, ${lng.toFixed(4)})`, lat, lng });
        setPickMode(null);
        const resolved = await reverseGeocodeVN(lat, lng);
        setOrigin((cur) => (cur && cur.lat === lat && cur.lng === lng ? { ...cur, address: resolved } : cur));
      },
      () => {
        toast.error('Không lấy được vị trí trình duyệt — vui lòng cấp quyền GPS hoặc chấm trên bản đồ.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  const swapEndpoints = useCallback(() => {
    setOrigin(destination);
    setDestination(origin);
    setPickMode(null);
  }, [origin, destination]);

  const clearPlanner = useCallback(() => {
    rawOsrmRef.current = { key: '', raw: null, origin: null, destination: null };
    prevEndpointsKeyRef.current = '';
    setOrigin(null);
    setDestination(null);
    setRawRoutes([]);
    setSelectedRouteId(null);
    setPickMode(null);
  }, []);

  const recalculate = useCallback(() => {
    rawOsrmRef.current = { key: '', raw: null, origin: null, destination: null };
    prevEndpointsKeyRef.current = '';
    setSearchSeq((s) => s + 1);
  }, []);

  return {
    isOpen,
    setIsOpen,
    origin,
    setOrigin,
    destination,
    setDestination,
    pickMode,
    setPickMode,
    priorityMode,
    changePriorityMode,
    routes,
    selectedRouteId,
    setSelectedRouteId,
    selectRoute,
    selectedRoute,
    calculating,
    fitSeq,
    setFitSeq,
    recalculate,
    handleMapPick,
    handleDragOrigin,
    handleDragDestination,
    useVehicleAsOrigin,
    useMyLocationAsOrigin,
    swapEndpoints,
    clearPlanner,
  };
}
