// src/components/map/RoadHazardsLayer.jsx
// Lớp hiển thị điểm sự cố giao thông cộng đồng (Mức 2) & bắt sự kiện chấm tọa độ báo sự cố
import React, { useEffect, useState } from 'react';
import { Circle, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import { AlertOctagon, CheckCircle2, Clock } from 'lucide-react';
import { createRoadHazardIcon } from '../../pages/dashboard/components/mapIcons';
import { ROAD_HAZARD_META } from '../../lib/roadHazardMeta';

function formatRemaining(expiresAt) {
  if (!expiresAt) return '';
  const diffMin = Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60000));
  if (diffMin < 60) return `Còn ~${diffMin} phút`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m > 0 ? `Còn ~${h}g${m}p` : `Còn ~${h} giờ`;
}

export default function RoadHazardsLayer({
  hazards = [],
  reportPickMode = false,
  onPickLocation,
  canResolveHazard,
  onResolveHazard,
}) {
  const map = useMap();
  const [resolvingId, setResolvingId] = useState(null);

  useEffect(() => {
    const container = map.getContainer();
    if (!container || !reportPickMode) return undefined;
    container.style.cursor = 'crosshair';
    return () => {
      container.style.cursor = '';
    };
  }, [reportPickMode, map]);

  useMapEvents({
    click(e) {
      if (reportPickMode && onPickLocation) {
        onPickLocation(e.latlng.lat, e.latlng.lng);
      }
    },
  });

  const handleResolve = async (id) => {
    if (!onResolveHazard || resolvingId === id) return;
    setResolvingId(id);
    try {
      await onResolveHazard(id);
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <>
      {hazards.map((h) => {
        const meta = ROAD_HAZARD_META[h.category] || ROAD_HAZARD_META.congestion;
        const color = meta?.color || '#ea580c';
        const isDanger = h.severity === 'danger';
        const radiusM = (Number(h.radiusKm) || 0.6) * 1000;
        const canResolve = canResolveHazard ? canResolveHazard(h) : false;

        return (
          <React.Fragment key={h._id}>
            <Circle
              center={[h.latitude, h.longitude]}
              radius={radiusM}
              interactive={false}
              pathOptions={{
                color,
                fillColor: color,
                fillOpacity: isDanger ? 0.14 : 0.08,
                weight: 1.5,
                dashArray: '5, 5',
              }}
            />

            <Marker
              position={[h.latitude, h.longitude]}
              icon={createRoadHazardIcon(h.severity, h.category)}
            >
              <Popup className="premium-popup">
                <div className="min-w-[220px] max-w-[260px] font-sans text-xs">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ background: color }}
                    >
                      <AlertOctagon className="size-3" />
                      {meta?.short || 'Sự cố'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isDanger
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {isDanger ? 'Tránh đi qua' : 'Cần chú ý'}
                    </span>
                  </div>

                  <div className="font-bold text-slate-900 text-sm leading-snug">{h.title}</div>
                  {h.note && (
                    <p className="mt-1 text-slate-600 leading-relaxed whitespace-pre-line">{h.note}</p>
                  )}

                  <div className="mt-2 pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-500">
                    <div className="flex items-center justify-between gap-2">
                      <span>Bán kính ảnh hưởng</span>
                      <span className="font-mono font-semibold text-slate-700">{h.radiusKm} km</span>
                    </div>
                    {h.expiresAt && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          Hiệu lực
                        </span>
                        <span className="font-medium text-slate-700">{formatRemaining(h.expiresAt)}</span>
                      </div>
                    )}
                    {h.reporterName && (
                      <div className="flex items-center justify-between gap-2">
                        <span>Người báo</span>
                        <span className="font-medium text-slate-700 truncate max-w-[140px]">
                          {h.reporterName}
                          {h.reporterRole ? ` (${h.reporterRole === 'Admin' ? 'Admin' : 'Tài xế'})` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  {canResolve && (
                    <button
                      type="button"
                      disabled={resolvingId === h._id}
                      onClick={() => handleResolve(h._id)}
                      className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white transition cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="size-3.5" />
                      <span>{resolvingId === h._id ? 'Đang cập nhật...' : 'Đã thông đường'}</span>
                    </button>
                  )}
                </div>
              </Popup>
            </Marker>
          </React.Fragment>
        );
      })}
    </>
  );
}
