// src/hooks/useSafeRoutePlanner.js
// Hook quản lý Định tuyến lộ trình (A → B) hỗ trợ song song 2 chế độ: "Ít nguy hiểm nhất" & "Đường ngắn nhất (Chuẩn Google Maps)"
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { computeSafeRoutes, reverseGeocodeVN } from '../lib/safeRouting';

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
  const priorityModeRef = useRef(priorityMode);
  const hazardPointsRef = useRef(hazardPoints);
  const prevEndpointsKeyRef = useRef('');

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

  // Tính toán các phương án tuyến khi đủ A & B
  useEffect(() => {
    if (typeof oLat !== 'number' || typeof oLng !== 'number' || typeof dLat !== 'number' || typeof dLng !== 'number') {
      prevEndpointsKeyRef.current = '';
      queueMicrotask(() => {
        setRawRoutes([]);
        setSelectedRouteId(null);
      });
      return;
    }

    const endpointsKey = `${oLat.toFixed(5)},${oLng.toFixed(5)}->${dLat.toFixed(5)},${dLng.toFixed(5)}`;
    const shouldRefit = prevEndpointsKeyRef.current !== endpointsKey;
    prevEndpointsKeyRef.current = endpointsKey;

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setCalculating(true);
    });

    computeSafeRoutes({ lat: oLat, lng: oLng }, { lat: dLat, lng: dLng }, hazardPointsRef.current)
      .then((list) => {
        if (cancelled) return;
        setRawRoutes(list);
        const preferred =
          priorityModeRef.current === 'shortest'
            ? list.find((r) => r.isShortest) || list[0]
            : list.find((r) => r.isSafest) || list[0];
        setSelectedRouteId((prev) => (list.some((r) => r.id === prev) ? prev : preferred?.id || null));
        if (shouldRefit) setFitSeq((s) => s + 1);
      })
      .finally(() => {
        if (!cancelled) setCalculating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [oLat, oLng, dLat, dLng, hazardKey]);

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

  // Đổi nhanh chế độ "Ít nguy hiểm nhất" <-> "Đường ngắn nhất (Như Google Maps)"
  const changePriorityMode = useCallback(
    (mode) => {
      setPriorityMode(mode);
      if (rawRoutes.length > 0) {
        const target =
          mode === 'shortest'
            ? rawRoutes.find((r) => r.isShortest) || rawRoutes[0]
            : rawRoutes.find((r) => r.isSafest) || rawRoutes[0];
        if (target) setSelectedRouteId(target.id);
      }
    },
    [rawRoutes]
  );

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
    setOrigin(null);
    setDestination(null);
    setRawRoutes([]);
    setSelectedRouteId(null);
    setPickMode(null);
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
    selectedRoute,
    calculating,
    fitSeq,
    setFitSeq,
    handleMapPick,
    handleDragOrigin,
    handleDragDestination,
    useVehicleAsOrigin,
    useMyLocationAsOrigin,
    swapEndpoints,
    clearPlanner,
  };
}
