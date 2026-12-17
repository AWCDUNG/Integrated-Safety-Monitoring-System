// src/pages/dashboard/components/MapComponents.jsx
// Tiện ích điều khiển bản đồ Leaflet & Popup phương tiện chuẩn công nghiệp
import React, { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { Truck, Route, MessageCircle, Gauge, Thermometer, Droplets, Flame } from 'lucide-react';
import { isSampleTelemetry } from '../../../lib/telemetry';

/* ────────────────────────────────────────────────────────────
 * 1. Map Controller — flyTo + fitBounds + invalidateSize khi đổi fullscreen
 * ──────────────────────────────────────────────────────────── */
export function MapController({ flyTo, routeCoords, isFullscreen }) {
  const map = useMap();

  useEffect(() => {
    if (flyTo) map.flyTo(flyTo, 16, { duration: 1.2, easeLinearity: 0.25 });
  }, [flyTo, map]);

  useEffect(() => {
    if (routeCoords && routeCoords.length > 1) {
      const bounds = L.latLngBounds(routeCoords);
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15, duration: 1 });
    }
  }, [routeCoords, map]);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 180);
    return () => clearTimeout(timer);
  }, [isFullscreen, map]);

  return null;
}

/* ────────────────────────────────────────────────────────────
 * 2. Fit All Markers — auto-zoom to show all vehicles
 * ──────────────────────────────────────────────────────────── */
export function FitAllMarkers({ allDevicesData, trigger }) {
  const map = useMap();
  const devicesRef = useRef(allDevicesData);
  useEffect(() => {
    devicesRef.current = allDevicesData;
  }, [allDevicesData]);

  useEffect(() => {
    const list = devicesRef.current;
    if (!trigger || !list?.length) return;
    const points = list
      .filter(({ data: d }) => d?.latitude && d?.longitude)
      .map(({ data: d }) => [d.latitude, d.longitude]);
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [50, 50], maxZoom: 14, duration: 1 });
    } else if (points.length === 1) {
      map.flyTo(points[0], 14, { duration: 1 });
    }
  }, [trigger, map]);
  return null;
}

/* ────────────────────────────────────────────────────────────
 * 3. Enhanced Popup (Vector icons + tabular-nums)
 * ──────────────────────────────────────────────────────────── */
export function EnhancedPopup({ container, data: d, onRoute, onChat }) {
  const isDanger =
    d?.flameDetected ||
    d?.shockDetected ||
    d?.mq2_alert === 'NGUY_HIEM' ||
    d?.mq7_danger === 'NGUY_HIEM';
  const isWarning =
    d?.mq2_alert === 'CANH_BAO' ||
    d?.mq7_danger === 'CANH_BAO' ||
    d?.lightLeakDetected;
  const statusColor = isDanger ? '#ef4444' : isWarning ? '#f59e0b' : '#10b981';
  const statusLabel = isDanger ? 'Nguy hiểm' : isWarning ? 'Cảnh báo' : 'An toàn';
  const statusBg = isDanger ? '#fef2f2' : isWarning ? '#fffbeb' : '#ecfdf5';

  return (
    <div style={{ minWidth: 264, maxWidth: 304, fontFamily: 'Manrope, system-ui, sans-serif' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            background: statusBg,
            border: `1.5px solid ${statusColor}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: statusColor,
            flexShrink: 0,
          }}
        >
          <Truck size={18} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 800, fontSize: 14, color: '#0f172a', letterSpacing: '-0.02em' }}>
            {container.code}
          </div>
          <div style={{ fontSize: 11, color: '#64748b' }}>{container.name}</div>
        </div>
        <div
          style={{
            padding: '2px 8px',
            borderRadius: 20,
            fontSize: 10,
            fontWeight: 700,
            color: statusColor,
            background: statusBg,
            border: `1px solid ${statusColor}33`,
            whiteSpace: 'nowrap',
          }}
        >
          ● {statusLabel}
        </div>
      </div>

      {/* Info rows */}
      <div style={{ background: '#f8fafc', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr', gap: '4px 10px', fontSize: 11 }}>
          {container.licensePlate && (
            <>
              <span style={{ color: '#94a3b8' }}>Biển số</span>
              <span style={{ fontWeight: 600, color: '#334155' }}>{container.licensePlate}</span>
            </>
          )}
          <span style={{ color: '#94a3b8' }}>Tài xế</span>
          <span style={{ fontWeight: 600, color: '#334155' }}>
            {container.assignedDriver?.name || '—'}
          </span>
          <span style={{ color: '#94a3b8' }}>Tọa độ</span>
          <span style={{ fontWeight: 600, color: '#475569', fontFamily: 'Space Mono, monospace', fontSize: 10 }}>
            {d?.latitude?.toFixed(5)}, {d?.longitude?.toFixed(5)}
          </span>
          <span style={{ color: '#94a3b8' }}>Nguồn</span>
          <span style={{ fontWeight: 700, color: isSampleTelemetry(d) ? '#4338ca' : '#047857' }}>
            {isSampleTelemetry(d) ? 'Dữ liệu mẫu' : 'Mạch ESP32 thật'}
          </span>
        </div>
      </div>

      {/* Metrics row */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <MetricChip
          Icon={Gauge}
          value={`${d?.speed?.toFixed(0) ?? '—'}`}
          unit="km/h"
          color={d?.speed > 80 ? '#ef4444' : d?.speed > 60 ? '#f59e0b' : '#10b981'}
        />
        <MetricChip
          Icon={Thermometer}
          value={`${d?.temperatureIndoor?.toFixed(0) ?? '—'}`}
          unit="°C"
          color={d?.temperatureIndoor > 40 ? '#ef4444' : d?.temperatureIndoor > 30 ? '#f59e0b' : '#2563eb'}
        />
        <MetricChip
          Icon={Droplets}
          value={`${d?.humidity?.toFixed(0) ?? '—'}`}
          unit="%"
          color={d?.humidity > 80 ? '#ef4444' : '#2563eb'}
        />
        {d?.lpgGas > 0 && (
          <MetricChip
            Icon={Flame}
            value={`${d?.lpgGas?.toFixed(0)}`}
            unit="ppm"
            color={d?.mq2_alert === 'NGUY_HIEM' ? '#ef4444' : d?.mq2_alert === 'CANH_BAO' ? '#f59e0b' : '#10b981'}
          />
        )}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          onClick={() => onRoute(container)}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            padding: '6px 0',
            fontSize: 11,
            fontWeight: 700,
            background: '#2563eb',
            color: 'white',
            borderRadius: 8,
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <Route size={13} />
          Chỉ đường
        </button>
        <button
          type="button"
          onClick={() => onChat(container)}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            padding: '6px 0',
            fontSize: 11,
            fontWeight: 700,
            background: '#4f46e5',
            color: 'white',
            borderRadius: 8,
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <MessageCircle size={13} />
          Nhắn tin
        </button>
      </div>
    </div>
  );
}

function MetricChip({ Icon, value, unit, color }) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        padding: '6px 2px',
        borderRadius: 8,
        background: `${color}10`,
        border: `1px solid ${color}25`,
      }}
    >
      <Icon size={12} color={color} />
      <span style={{ fontSize: 12, fontWeight: 800, color, lineHeight: 1.2, fontFamily: 'Space Mono, monospace' }}>
        {value}
      </span>
      <span style={{ fontSize: 9, color: '#94a3b8', fontWeight: 600 }}>{unit}</span>
    </div>
  );
}
