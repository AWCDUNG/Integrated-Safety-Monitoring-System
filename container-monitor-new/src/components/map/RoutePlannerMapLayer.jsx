// src/components/map/RoutePlannerMapLayer.jsx
// Lớp vẽ các tuyến đường trên Leaflet: Xanh lam chuẩn Google Maps cho Đường ngắn nhất & Xanh ngọc cho Tuyến an toàn
import React, { useEffect, useRef } from 'react';
import { Marker, Polyline, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import {
  routeOriginIcon,
  routeDestIcon,
  createCautionIcon,
} from '../../pages/dashboard/components/mapIcons';

const CAUTION_ADVICE = {
  slow: { titleCls: 'text-orange-600', hint: 'Lưu thông chậm theo dữ liệu bản đồ — dễ ùn ứ giờ cao điểm' },
  narrow: { titleCls: 'text-violet-700', hint: 'Đường nhỏ hẹp — chú ý khoảng hở & bán kính quay đầu' },
  merge: { titleCls: 'text-sky-700', hint: 'Quan sát điểm mù hai bên khi nhập hoặc tách làn' },
  uturn: { titleCls: 'text-rose-600', hint: 'Giảm tốc tối đa khi quay đầu container dài' },
  roundabout: { titleCls: 'text-amber-600', hint: 'Giảm tốc, giữ làn ngoài khi vào vòng xuyến' },
  sharp: { titleCls: 'text-amber-600', hint: 'Giảm tốc độ để tránh lực nghiêng thùng hàng' },
};

export default function RoutePlannerMapLayer({
  origin,
  destination,
  routes = [],
  selectedRoute,
  priorityMode = 'safest',
  pickMode,
  fitSeq,
  isPanelOpen = false,
  onMapPick,
  onSelectRoute,
  onDragOrigin,
  onDragDestination,
}) {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    if (!container) return;
    const prev = container.style.cursor;
    container.style.cursor = pickMode ? 'crosshair' : '';
    return () => {
      container.style.cursor = prev;
    };
  }, [pickMode, map]);

  useMapEvents({
    click(e) {
      if (pickMode && onMapPick) {
        onMapPick(e.latlng.lat, e.latlng.lng);
      }
    },
  });

  const latestViewportRef = useRef({ routes: [], selectedRoute: null, origin: null, destination: null, isPanelOpen: false });
  useEffect(() => {
    latestViewportRef.current = { routes, selectedRoute, origin, destination, isPanelOpen };
  }, [routes, selectedRoute, origin, destination, isPanelOpen]);

  useEffect(() => {
    if (!fitSeq) return;
    const {
      routes: curRoutes,
      selectedRoute: curSelected,
      origin: curOrigin,
      destination: curDest,
      isPanelOpen: panelOpen,
    } = latestViewportRef.current;

    const routePts =
      curSelected?.coords?.length > 1
        ? curSelected.coords
        : curRoutes.flatMap((r) => r.coords || []);
    const allPts = [...routePts];
    if (curOrigin?.lat && curOrigin?.lng) allPts.push([curOrigin.lat, curOrigin.lng]);
    if (curDest?.lat && curDest?.lng) allPts.push([curDest.lat, curDest.lng]);

    if (allPts.length >= 2) {
      const bounds = L.latLngBounds(allPts);
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
      const mapHeight = map.getSize()?.y || 560;
      const bottomPad = !isDesktop && panelOpen ? Math.min(360, Math.round(mapHeight * 0.56)) : 50;
      map.fitBounds(bounds, {
        paddingTopLeft: [32, 32],
        paddingBottomRight: isDesktop && panelOpen ? [420, 50] : [32, bottomPad],
        maxZoom: 15,
        duration: 0.9,
      });
    }
  }, [fitSeq, map]);

  const unselectedRoutes = routes.filter((r) => r.id !== selectedRoute?.id);

  // Màu tuyến đang chọn: Chế độ "Ngắn nhất" tô xanh Google Maps (#1a73e8); Chế độ "An toàn" tô màu cấp độ an toàn
  const activeStrokeColor =
    priorityMode === 'shortest'
      ? '#1a73e8'
      : selectedRoute?.color || '#10b981';

  return (
    <>
      {/* 1. Các tuyến phương án còn lại (màu xám xanh kiểu Google Maps, nhấp vào đường để chuyển tuyến) */}
      {unselectedRoutes.map((r) => (
        <React.Fragment key={r.id}>
          <Polyline
            positions={r.coords}
            pathOptions={{
              color: '#475569',
              weight: 7,
              opacity: 0.35,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
          <Polyline
            positions={r.coords}
            pathOptions={{
              color: '#94a3b8',
              weight: 4.5,
              opacity: 0.9,
              lineCap: 'round',
              lineJoin: 'round',
            }}
            eventHandlers={{
              click: (e) => {
                L.DomEvent.stopPropagation(e);
                onSelectRoute?.(r.id);
              },
            }}
          >
            <Tooltip sticky>
              <div className="text-xs font-sans">
                <strong>
                  {r.isShortest ? '⚡ Đường ngắn nhất' : r.isSafest ? '🛡 Ít nguy hiểm nhất' : 'Tuyến thay thế'}
                </strong>{' '}
                · {r.distanceKm} km (~{r.durationMin} phút) · An toàn <strong>{r.safetyScore}/100</strong> — Nhấp để chọn
              </div>
            </Tooltip>
          </Polyline>
        </React.Fragment>
      ))}

      {/* 2. Tuyến đang được chọn (viền đậm + hào quang rõ nét như Google Maps) */}
      {selectedRoute && selectedRoute.coords?.length > 1 && (
        <>
          <Polyline
            positions={selectedRoute.coords}
            pathOptions={{
              color: activeStrokeColor,
              weight: 12,
              opacity: 0.22,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
          <Polyline
            positions={selectedRoute.coords}
            pathOptions={{
              color: activeStrokeColor,
              weight: 5.5,
              opacity: 0.98,
              dashArray: selectedRoute.fallback ? '10 8' : undefined,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          >
            <Tooltip sticky>
              <div className="text-xs font-sans">
                <strong>
                  {selectedRoute.isShortest && selectedRoute.isSafest
                    ? '★ Tối ưu kép: Ngắn nhất & An toàn nhất'
                    : priorityMode === 'shortest' && selectedRoute.isShortest
                    ? '⚡ Đường ngắn nhất (Chuẩn bản đồ)'
                    : selectedRoute.isSafest
                    ? '🛡 Lộ trình ít nguy hiểm nhất'
                    : 'Phương án đang chọn'}
                </strong>{' '}
                · {selectedRoute.distanceKm} km (~{selectedRoute.durationMin} phút) · An toàn{' '}
                <strong>{selectedRoute.safetyScore}/100</strong>
              </div>
            </Tooltip>
          </Polyline>
        </>
      )}

      {/* 3. Các điểm lưu ý cua gấp, vòng xuyến, đoạn đi chậm, đường hẹp, nhập làn dọc theo tuyến */}
      {selectedRoute?.cautionPoints?.map((pt, idx) => {
        const meta = CAUTION_ADVICE[pt.kind] || CAUTION_ADVICE.sharp;
        return (
          <Marker key={`caution-${idx}`} position={[pt.lat, pt.lng]} icon={createCautionIcon(pt.kind)}>
            <Popup className="premium-popup">
              <div className="text-xs font-sans min-w-[190px]">
                <div className={`font-bold mb-0.5 ${meta.titleCls}`}>⚠ {pt.type}</div>
                <div className="text-slate-700">{pt.detail}</div>
                <div className="text-[10px] text-slate-400 mt-1">{meta.hint}</div>
              </div>
            </Popup>
          </Marker>
        );
      })}

      {/* 4. Ghim Điểm xuất phát (A) */}
      {origin && typeof origin.lat === 'number' && typeof origin.lng === 'number' && (
        <Marker
          position={[origin.lat, origin.lng]}
          icon={routeOriginIcon}
          draggable={true}
          eventHandlers={{
            dragend: (e) => {
              const p = e.target.getLatLng();
              onDragOrigin?.(p.lat, p.lng);
            },
          }}
        >
          <Popup className="premium-popup">
            <div className="text-xs font-sans min-w-[200px]">
              <div className="font-bold text-emerald-700">Điểm xuất phát (A)</div>
              <div className="text-slate-700 mt-0.5">{origin.address}</div>
              <div className="font-mono text-[10px] text-slate-400 mt-1">
                {origin.lat.toFixed(5)}, {origin.lng.toFixed(5)} · Kéo ghim để dời vị trí
              </div>
            </div>
          </Popup>
        </Marker>
      )}

      {/* 5. Ghim Điểm cuối (B) */}
      {destination && typeof destination.lat === 'number' && typeof destination.lng === 'number' && (
        <Marker
          position={[destination.lat, destination.lng]}
          icon={routeDestIcon}
          draggable={true}
          eventHandlers={{
            dragend: (e) => {
              const p = e.target.getLatLng();
              onDragDestination?.(p.lat, p.lng);
            },
          }}
        >
          <Popup className="premium-popup">
            <div className="text-xs font-sans min-w-[200px]">
              <div className="font-bold text-rose-600">Điểm đích (B)</div>
              <div className="text-slate-700 mt-0.5">{destination.address}</div>
              <div className="font-mono text-[10px] text-slate-400 mt-1">
                {destination.lat.toFixed(5)}, {destination.lng.toFixed(5)} · Kéo ghim để dời vị trí
              </div>
            </div>
          </Popup>
        </Marker>
      )}
    </>
  );
}
