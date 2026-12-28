// src/pages/dashboard/components/VehicleStrip.jsx
// Thanh điều hướng nhanh Đội xe — thẻ gọn hiện đại, lọc nhanh trạng thái & tìm kiếm
import React, { useState, useMemo } from 'react';
import { Truck, Search, X, Locate, Route, AlertTriangle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import TelemetrySourceBadge from '../../../components/ui/TelemetrySourceBadge';
import { getVehicleAlertInfo } from '../../../lib/thresholds';

const DOT_COLOR = {
  danger: 'bg-rose-500 ring-4 ring-rose-500/20',
  warning: 'bg-amber-500 ring-4 ring-amber-500/20',
  ok: 'bg-emerald-500',
  unknown: 'bg-slate-300',
};

export default function VehicleStrip({
  containers,
  allDevicesData,
  selectedContainer,
  onSelect,
  onLocate,
  onRoute,
}) {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('all'); // all | alert | ok

  const dataByContainerId = useMemo(() => {
    const map = new Map();
    for (const item of allDevicesData) {
      if (item.container?._id) map.set(item.container._id, item.data || null);
    }
    return map;
  }, [allDevicesData]);

  const counts = useMemo(() => {
    const out = { all: containers.length, ok: 0, alert: 0, danger: 0, warning: 0 };
    containers.forEach((c) => {
      const level = getVehicleAlertInfo(dataByContainerId.get(c._id)).level;
      if (level === 'danger') {
        out.danger += 1;
        out.alert += 1;
      } else if (level === 'warning') {
        out.warning += 1;
        out.alert += 1;
      } else if (level === 'ok') {
        out.ok += 1;
      }
    });
    return out;
  }, [containers, dataByContainerId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return containers.filter((c) => {
      const level = getVehicleAlertInfo(dataByContainerId.get(c._id)).level;
      if (levelFilter === 'alert' && level !== 'danger' && level !== 'warning') return false;
      if (levelFilter === 'ok' && level !== 'ok') return false;
      if (!q) return true;
      return (
        c.code?.toLowerCase().includes(q) ||
        c.name?.toLowerCase().includes(q) ||
        c.deviceId?.toLowerCase().includes(q) ||
        c.licensePlate?.toLowerCase().includes(q) ||
        c.assignedDriver?.name?.toLowerCase().includes(q)
      );
    });
  }, [containers, dataByContainerId, search, levelFilter]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      {/* Toolbar lọc đội xe */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 mr-1">
            <Truck className="size-4 text-blue-600" />
            <span>Đội xe ({containers.length})</span>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            {[
              { key: 'all', label: `Tất cả (${counts.all})` },
              { key: 'alert', label: `Cần chú ý (${counts.alert})`, alert: counts.alert > 0 },
              { key: 'ok', label: `An toàn (${counts.ok})` },
            ].map((tab) => {
              const active = levelFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setLevelFilter(tab.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-blue-600 dark:text-blue-400 shadow-2xs'
                      : tab.alert
                      ? 'text-rose-600 dark:text-rose-400 hover:bg-white/60'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 sm:w-64">
          <Search className="size-3.5 text-slate-400 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã xe, biển số, tài xế..."
            className="w-full bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-600">
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Horizontal vehicle strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-thin">
        {filtered.map((c) => {
          const d = dataByContainerId.get(c._id);
          const level = getVehicleAlertInfo(d).level;
          const isSelected = selectedContainer?._id === c._id;
          const hasGps = Boolean(d?.latitude && d?.longitude);

          return (
            <div
              key={c._id}
              onClick={() => {
                onSelect(c);
                if (hasGps) onLocate(c);
              }}
              className={`group shrink-0 w-56 cursor-pointer rounded-xl border p-3 transition-all duration-150 ${
                isSelected
                  ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-600/15 shadow-xs'
                  : level === 'danger'
                  ? 'border-rose-300 bg-rose-50/50 hover:border-rose-400'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={`size-2.5 rounded-full shrink-0 ${DOT_COLOR[level] || DOT_COLOR.unknown}`} />
                  <span className="text-xs font-bold text-slate-900 truncate">{c.code}</span>
                  <TelemetrySourceBadge data={d} compact />
                </div>
                {c.status === 'maintenance' ? (
                  <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Bảo trì
                  </span>
                ) : level === 'danger' ? (
                  <ShieldAlert className="size-3.5 text-rose-600 shrink-0" />
                ) : level === 'warning' ? (
                  <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />
                ) : (
                  <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                )}
              </div>

              <div className="mt-1 truncate text-[11px] text-slate-500">
                {c.licensePlate ? `${c.licensePlate} · ` : ''}{c.assignedDriver?.name || 'Chưa gán tài xế'}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
                {d ? (
                  <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                    {d.speed?.toFixed(0) ?? 0} km/h · {typeof d.temperatureIndoor === 'number' ? `${d.temperatureIndoor.toFixed(1)}°C` : '—'}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">Chờ tín hiệu</span>
                )}

                {hasGps && (
                  <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onLocate(c); }}
                      title="Định vị"
                      className="rounded-md p-1 text-slate-500 hover:bg-blue-100 hover:text-blue-700"
                    >
                      <Locate className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onRoute(c); }}
                      title="Chỉ đường"
                      className="rounded-md p-1 text-slate-500 hover:bg-blue-100 hover:text-blue-700"
                    >
                      <Route className="size-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="w-full py-4 text-center text-xs text-slate-400">
            Không có container nào khớp bộ lọc hiện tại.
          </div>
        )}
      </div>
    </section>
  );
}
