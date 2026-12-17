// src/components/map/RoutePlannerPanel.jsx
// Bảng Lập lộ trình A → B — Chuyển đổi tức thì giữa "Đường ngắn nhất (Như Google Maps)" & "Lộ trình ít nguy hiểm nhất"
import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  ArrowUpDown,
  Truck,
  LocateFixed,
  RotateCcw,
  X,
  Search,
  ChevronDown,
  ChevronUp,
  LoaderCircle,
  MapPin,
  Sparkles,
  Navigation,
  ExternalLink,
} from 'lucide-react';
import { HAZMAT_PRESETS, searchPlacesVN } from '../../lib/safeRouting';

function PlaceInput({
  badge,
  badgeCls,
  placeholder,
  value,
  onSelectPlace,
  isPicking,
  onTogglePick,
}) {
  const [text, setText] = useState(value?.address || '');
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const wrapRef = useRef(null);
  const focusedRef = useRef(false);

  const extAddr = value?.address || '';
  useEffect(() => {
    if (focusedRef.current) return;
    queueMicrotask(() => setText(extAddr));
  }, [extAddr]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        focusedRef.current = false;
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('touchstart', onDocClick);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('touchstart', onDocClick);
    };
  }, []);

  useEffect(() => {
    if (!focused) return;
    const q = text.trim();
    if (q.length < 2 || q === extAddr) {
      queueMicrotask(() => setSuggestions([]));
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      searchPlacesVN(q, ctrl.signal)
        .then((list) => setSuggestions(list))
        .finally(() => setSearching(false));
    }, 350);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [text, focused, extAddr]);

  const applyItem = (item) => {
    if (!item) return;
    onSelectPlace({ address: item.address || item.name, lat: item.lat, lng: item.lng });
    setText(item.address || item.name);
    focusedRef.current = false;
    setFocused(false);
  };

  const handleKeyDown = async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (suggestions.length > 0) {
      applyItem(suggestions[0]);
      return;
    }
    const q = text.trim();
    if (q.length < 2) return;
    setSearching(true);
    try {
      const list = await searchPlacesVN(q);
      if (list.length > 0) applyItem(list[0]);
      else setSuggestions([]);
    } finally {
      setSearching(false);
    }
  };

  const showDropdown = focused && (suggestions.length > 0 || text.trim().length < 2);

  return (
    <div ref={wrapRef} className="relative">
      <div
        className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition-colors ${
          isPicking
            ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20'
            : 'border-slate-200 bg-slate-50 focus-within:border-blue-500 focus-within:bg-white'
        }`}
      >
        <span className={`grid size-5 shrink-0 place-items-center rounded-md text-[10px] font-extrabold text-white ${badgeCls}`}>
          {badge}
        </span>

        <input
          value={text}
          onFocus={() => {
            focusedRef.current = true;
            setFocused(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            if (!next.trim() && value) onSelectPlace(null);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-800 outline-none placeholder:text-slate-400"
        />

        {searching ? (
          <LoaderCircle className="size-3.5 shrink-0 animate-spin text-blue-500" />
        ) : text ? (
          <button
            type="button"
            onClick={() => {
              setText('');
              onSelectPlace(null);
            }}
            title="Xóa điểm này"
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        ) : (
          <Search className="size-3.5 shrink-0 text-slate-400" />
        )}

        <button
          type="button"
          onClick={onTogglePick}
          title="Chấm vị trí trực tiếp trên bản đồ"
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
            isPicking
              ? 'bg-blue-600 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-400 hover:text-blue-600'
          }`}
        >
          <Crosshair className="size-3" />
          <span>{isPicking ? 'Đang chấm' : 'Chấm BĐ'}</span>
        </button>
      </div>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 space-y-0.5 scrollbar-thin">
          {suggestions.length > 0 ? (
            suggestions.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => applyItem(item)}
                className="w-full flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-blue-50 transition-colors cursor-pointer"
              >
                <MapPin className="size-3.5 text-blue-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-800 truncate">{item.name}</div>
                  <div className="text-[10px] text-slate-500 truncate">{item.address}</div>
                </div>
              </button>
            ))
          ) : (
            <>
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Điểm Cảng / KCN mẫu (hoặc gõ tìm địa chỉ bất kỳ)
              </div>
              {HAZMAT_PRESETS.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyItem({ address: p.address, lat: p.lat, lng: p.lng })}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-slate-700 truncate">{p.label}</span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">Chọn</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function RoutePlannerPanel({
  planner,
  vehicleLabel,
  hasVehicleGps = false,
}) {
  const {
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
    selectedRoute,
    setSelectedRouteId,
    selectRoute,
    calculating,
    setFitSeq,
    recalculate,
    useVehicleAsOrigin,
    useMyLocationAsOrigin,
    swapEndpoints,
    clearPlanner,
  } = planner;

  const [expandedStepsId, setExpandedStepsId] = useState(null);

  const googleMapsUrl =
    origin && destination
      ? `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=driving`
      : null;

  return (
    <>
      {pickMode && (
        <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-[1002] flex items-center gap-2.5 rounded-full border border-blue-500 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
          <span
            className={`size-2.5 rounded-full animate-ping ${
              pickMode === 'origin' ? 'bg-emerald-400' : 'bg-rose-400'
            }`}
          />
          <span>
            {pickMode === 'origin'
              ? 'Nhấp vào vị trí bất kỳ trên bản đồ để đặt Điểm xuất phát (A)'
              : 'Nhấp vào vị trí bất kỳ trên bản đồ để đặt Điểm đích (B)'}
          </span>
          <button
            type="button"
            onClick={() => setPickMode(null)}
            className="ml-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px] hover:bg-white/25 cursor-pointer"
          >
            Hủy (Esc)
          </button>
        </div>
      )}

      {isOpen && (
        <aside
          className={`absolute right-3.5 bottom-3.5 z-[1001] w-[calc(100%-1.75rem)] sm:w-[405px] rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden animate-in sm:top-3.5 sm:max-h-none ${
            routes.length > 0 ? 'top-auto max-h-[55%]' : 'top-3.5'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200">
                <ShieldCheck className="size-4.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-slate-900 truncate">Định tuyến đường đi (A → B)</h3>
                <p className="text-[10px] text-slate-500 truncate">
                  So sánh Đường ngắn nhất (chuẩn bản đồ) & Tuyến ít nguy hiểm
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {(origin || destination) && (
                <button
                  type="button"
                  onClick={clearPlanner}
                  title="Xóa toàn bộ lộ trình"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  <RotateCcw className="size-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPickMode(null);
                  setIsOpen(false);
                }}
                title="Thu gọn bảng định tuyến"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 scrollbar-thin">
            {/* Khung nhập Điểm A & Điểm B */}
            <div className="space-y-2">
              <PlaceInput
                badge="A"
                badgeCls="bg-emerald-600"
                placeholder="Điểm xuất phát (gõ địa chỉ hoặc chấm BĐ)..."
                value={origin}
                onSelectPlace={setOrigin}
                isPicking={pickMode === 'origin'}
                onTogglePick={() => setPickMode((m) => (m === 'origin' ? null : 'origin'))}
              />

              <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={useVehicleAsOrigin}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      hasVehicleGps
                        ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                    }`}
                    title="Lấy tọa độ GPS hiện tại của xe đang chọn làm điểm xuất phát A"
                  >
                    <Truck className="size-3" />
                    <span>{vehicleLabel ? `Từ xe ${vehicleLabel}` : 'Từ vị trí xe'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={useMyLocationAsOrigin}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Lấy vị trí hiện tại của bạn làm điểm xuất phát A"
                  >
                    <LocateFixed className="size-3" />
                    <span>Vị trí tôi</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={swapEndpoints}
                  disabled={!origin && !destination}
                  title="Đảo chiều Điểm A ⇄ Điểm B"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowUpDown className="size-3" />
                  <span>Đảo chiều</span>
                </button>
              </div>

              <PlaceInput
                badge="B"
                badgeCls="bg-rose-600"
                placeholder="Điểm cuối / nơi giao hàng..."
                value={destination}
                onSelectPlace={setDestination}
                isPicking={pickMode === 'destination'}
                onTogglePick={() => setPickMode((m) => (m === 'destination' ? null : 'destination'))}
              />
            </div>

            {/* Bộ chuyển 2 chế độ: "Ít nguy hiểm nhất" vs "Đường ngắn nhất (Như Google Maps)" */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => changePriorityMode('shortest')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-bold transition-all cursor-pointer ${
                  priorityMode === 'shortest'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Navigation className="size-3.5" />
                <span>Đường ngắn nhất</span>
              </button>

              <button
                type="button"
                onClick={() => changePriorityMode('safest')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-bold transition-all cursor-pointer ${
                  priorityMode === 'safest'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="size-3.5" />
                <span>Ít nguy hiểm nhất</span>
              </button>
            </div>

            {/* Danh sách lộ trình */}
            {calculating && routes.length === 0 ? (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex items-center gap-3 text-xs font-medium text-blue-700">
                <LoaderCircle className="size-4 shrink-0 animate-spin text-blue-600" />
                <span>Đang tính đường ngắn nhất & chấm điểm mức độ an toàn...</span>
              </div>
            ) : routes.length > 0 ? (
              <div className="space-y-2.5">
                {calculating && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 flex items-center gap-2 text-[11px] font-medium text-blue-700">
                    <LoaderCircle className="size-3.5 shrink-0 animate-spin text-blue-600" />
                    <span>Đang cập nhật tuyến mới...</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {routes.length} lộ trình khả dụng
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setFitSeq((s) => s + 1)}
                      className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Khớp khung
                    </button>
                    {recalculate && (
                      <button
                        type="button"
                        onClick={recalculate}
                        title="Tính lại đường từ điểm A đến B"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-blue-600 cursor-pointer"
                      >
                        <RotateCcw className="size-3" />
                        <span>Tính lại</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      className="sm:hidden rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                    >
                      Xem bản đồ
                    </button>
                    {googleMapsUrl && (
                      <a
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-blue-600"
                        title="Đối chiếu trực tiếp lộ trình này trên Google Maps"
                      >
                        <span>Google Maps</span>
                        <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                </div>

                {routes.map((r, index) => {
                  const active = selectedRoute?.id === r.id;
                  const showSteps = expandedStepsId === r.id;
                  const scoreBadgeCls =
                    r.riskLevel === 'low'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : r.riskLevel === 'medium'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200';

                  const activeCardCls =
                    priorityMode === 'shortest'
                      ? 'border-blue-600 bg-blue-50/35 ring-2 ring-blue-600/15 shadow-xs'
                      : r.riskLevel === 'low'
                      ? 'border-emerald-500 bg-emerald-50/35 ring-2 ring-emerald-500/15 shadow-xs'
                      : 'border-amber-500 bg-amber-50/35 ring-2 ring-amber-500/15 shadow-xs';

                  return (
                    <div
                      key={r.id}
                      onClick={() => (selectRoute ? selectRoute(r.id) : setSelectedRouteId(r.id))}
                      className={`rounded-xl border p-3 transition-all cursor-pointer ${
                        active ? activeCardCls : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Nhãn phân loại rõ ràng: Ngắn nhất / Ít nguy hiểm nhất / Tối ưu kép */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {r.isShortest && r.isSafest ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              <Sparkles className="size-3" />
                              Ngắn nhất & Ít nguy hiểm nhất
                            </span>
                          ) : (
                            <>
                              {r.isShortest && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  <Navigation className="size-2.5" />
                                  Đường ngắn nhất
                                </span>
                              )}
                              {r.isSafest && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  <ShieldCheck className="size-3" />
                                  Ít nguy hiểm nhất
                                </span>
                              )}
                              {!r.isShortest && !r.isSafest && (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  Tuyến thay thế #{index + 1}
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${scoreBadgeCls}`}>
                          An toàn {r.safetyScore}/100
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">{r.viaSummary}</span>
                        {r.extraKm > 0 && (
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            +{r.extraKm} km
                          </span>
                        )}
                      </div>

                      {(r.roadHazardCount > 0 || r.slowPct >= 20 || r.mergeRamps >= 2) && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {r.roadHazardCount > 0 && (
                            <span className="inline-flex items-center rounded-md bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              {r.roadHazardCount} sự cố trên tuyến
                            </span>
                          )}
                          {r.slowPct >= 20 && (
                            <span className="inline-flex items-center rounded-md bg-orange-50 border border-orange-200 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
                              ~{r.slowPct}% đoạn đi chậm
                            </span>
                          )}
                          {r.mergeRamps >= 2 && (
                            <span className="inline-flex items-center rounded-md bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                              {r.mergeRamps} điểm nhập/tách làn
                            </span>
                          )}
                        </div>
                      )}

                      {/* 4 Chỉ số kỹ thuật */}
                      <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2 py-1.5 text-center">
                        <div>
                          <div className="text-[9px] text-slate-400">Quãng đường</div>
                          <div className="font-mono text-[11px] font-bold text-slate-900">{r.distanceKm} km</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-400">Thời gian</div>
                          <div className="font-mono text-[11px] font-bold text-slate-900">~{r.durationMin}p</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-400">Trục chính</div>
                          <div className="font-mono text-[11px] font-bold text-blue-600">{r.highwayPct}%</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-400">Cua gấp</div>
                          <div
                            className={`font-mono text-[11px] font-bold ${
                              r.sharpTurns > 2 ? 'text-rose-600' : 'text-emerald-600'
                            }`}
                          >
                            {r.sharpTurns}
                          </div>
                        </div>
                      </div>

                      {/* Ưu điểm & Cảnh báo */}
                      <div className="mt-2 space-y-1">
                        {r.pros.slice(0, 2).map((p, i) => (
                          <div key={`p-${i}`} className="flex items-start gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="size-3.5 shrink-0 mt-0.5" />
                            <span>{p}</span>
                          </div>
                        ))}
                        {r.warnings.map((w, i) => (
                          <div key={`w-${i}`} className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                            <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>

                      {/* Chỉ dẫn từng chặng */}
                      {r.steps.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-200/70">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedStepsId((cur) => (cur === r.id ? null : r.id));
                            }}
                            className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-blue-600 cursor-pointer"
                          >
                            <span>Chỉ dẫn từng bước ({r.steps.length} chặng)</span>
                            {showSteps ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                          </button>

                          {showSteps && (
                            <ol className="mt-2 max-h-44 overflow-y-auto space-y-1.5 pr-1 text-[11px] scrollbar-thin">
                              {r.steps.map((st, si) => (
                                <li
                                  key={si}
                                  className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"
                                >
                                  <div className="min-w-0">
                                    <span className="text-slate-700">{st.instruction}</span>
                                    {st.isRisky && (
                                      <span className="ml-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.2 text-[9px] font-bold text-amber-800">
                                        ⚠ {st.riskTag}
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                    {st.distanceText}
                                  </span>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 p-4 text-center space-y-2">
                <ShieldCheck className="size-6 text-emerald-600 mx-auto" />
                <div className="text-xs font-bold text-slate-800">Chọn Điểm xuất phát (A) và Điểm đích (B)</div>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Hỗ trợ chuyển đổi 1 chạm giữa <strong>Đường ngắn nhất</strong> (đi thẳng trực tiếp như Google Maps) và <strong>Ít nguy hiểm nhất</strong> (ưu tiên trục lớn, hạn chế cua gấp).
                </p>
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
