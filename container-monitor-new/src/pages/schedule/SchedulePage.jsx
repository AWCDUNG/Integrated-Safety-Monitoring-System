// src/pages/schedule/SchedulePage.jsx
// Điều phối lịch trình chuyến vận chuyển hàng hóa nguy hiểm + tính lộ trình OSRM
import { useState, useEffect, useCallback } from 'react';
import api, { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import useEscapeKey from '../../hooks/useEscapeKey';
import PageHeader from '../../components/ui/PageHeader';
import {
  Calendar, Plus, Search, MapPin, Navigation, Play, CheckCircle2,
  XCircle, Pencil, Trash2, Clock, Truck, AlertTriangle, X, RotateCw, Route,
} from 'lucide-react';
import toast from 'react-hot-toast';

const HAZARD_META = {
  flammable_gas: { label: 'Class 2.1 · Khí dễ cháy (LPG/CNG)', short: 'Khí dễ cháy', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  toxic_gas: { label: 'Class 2.3 · Khí độc (CO/NH3)', short: 'Khí độc', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  flammable_liquid: { label: 'Class 3 · Chất lỏng dễ cháy', short: 'Chất lỏng dễ cháy', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  corrosive: { label: 'Class 8 · Chất ăn mòn', short: 'Ăn mòn', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  oxidizer: { label: 'Class 5 · Chất oxy hóa', short: 'Oxy hóa', cls: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
  other: { label: 'Hàng đặc biệt khác', short: 'Khác', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const STATUS_META = {
  planned: { label: 'Đã lên lịch', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  in_progress: { label: 'Đang chạy', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  completed: { label: 'Hoàn thành', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  cancelled: { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-600 border-rose-200' },
};

const LOCATION_PRESETS = [
  { label: 'Cảng Hải Phòng', address: 'Cảng Đình Vũ, Hải Phòng', lat: 20.8449, lng: 106.7623 },
  { label: 'KCN Bắc Thăng Long (HN)', address: 'KCN Bắc Thăng Long, Đông Anh, Hà Nội', lat: 21.1235, lng: 105.7745 },
  { label: 'KCN Yên Mỹ (Hưng Yên)', address: 'KCN Yên Mỹ II, Hưng Yên', lat: 20.8883, lng: 106.0315 },
  { label: 'Cảng Cát Lái (TP.HCM)', address: 'Cảng Cát Lái, TP. Thủ Đức, TP.HCM', lat: 10.7599, lng: 106.7905 },
  { label: 'KCN Sóng Thần (BD)', address: 'KCN Sóng Thần, Dĩ An, Bình Dương', lat: 10.8926, lng: 106.7421 },
  { label: 'Lọc dầu Dung Quất', address: 'KKT Dung Quất, Bình Sơn, Quảng Ngãi', lat: 15.3885, lng: 108.7867 },
];

const toLocalDatetimeInput = (v) => {
  const d = v ? new Date(v) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const fmtDateTime = (v) =>
  v ? new Date(v).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const fmtDuration = (mins) => {
  if (!mins && mins !== 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}g ${m}p` : `${m} phút`;
};

const makeEmptyForm = () => ({
  tripCode: '',
  containerId: '',
  driverId: '',
  cargoName: '',
  hazardClass: 'flammable_gas',
  cargoWeightKg: '',
  originAddress: LOCATION_PRESETS[0].address,
  originLat: String(LOCATION_PRESETS[0].lat),
  originLng: String(LOCATION_PRESETS[0].lng),
  destAddress: LOCATION_PRESETS[2].address,
  destLat: String(LOCATION_PRESETS[2].lat),
  destLng: String(LOCATION_PRESETS[2].lng),
  distanceKm: '',
  estimatedMinutes: '',
  departureTime: toLocalDatetimeInput(new Date()),
  eta: '',
  status: 'planned',
  notes: '',
});

export default function SchedulePage() {
  const { isAdmin, isManager } = useAuth();
  const { socket } = useSocket();
  const admin = isAdmin();
  const staff = admin || isManager();

  const [trips, setTrips] = useState([]);
  const [containers, setContainers] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [summary, setSummary] = useState({ planned: 0, inProgress: 0, completed: 0, cancelled: 0 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ status: 'all', hazardClass: 'all', containerId: 'all', search: '' });

  // Modal tạo / sửa chuyến
  const [formModal, setFormModal] = useState(null); // null | { mode: 'create' | 'edit', id?: string }
  const [form, setForm] = useState(makeEmptyForm);
  const [saving, setSaving] = useState(false);
  const [routingOsrm, setRoutingOsrm] = useState(false);

  // Modal xóa
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEscapeKey(Boolean(formModal || deleteTarget), () => {
    if (deleteTarget) setDeleteTarget(null);
    else if (formModal) setFormModal(null);
  });

  const loadData = useCallback(async (f) => {
    const params = { limit: 100 };
    if (f.status !== 'all') params.status = f.status;
    if (f.hazardClass !== 'all') params.hazardClass = f.hazardClass;
    if (f.containerId !== 'all') params.containerId = f.containerId;
    if (f.search.trim()) params.search = f.search.trim();

    const [tRes, cRes, dRes] = await Promise.all([
      api.get('/schedules', { params }),
      staff ? api.get('/containers') : Promise.resolve({ data: { data: [] } }),
      staff ? api.get('/drivers') : Promise.resolve({ data: { data: [] } }),
    ]);

    setTrips(tRes.data.data || []);
    setSummary(tRes.data.summary || { planned: 0, inProgress: 0, completed: 0, cancelled: 0 });
    if (staff) {
      setContainers(cRes.data.data || []);
      setDrivers((dRes.data.data || []).filter((d) => d.isActive));
    }
  }, [staff]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      loadData(filters)
        .catch((err) => {
          if (!cancelled) toast.error(getErrorMessage(err, 'Không tải được lịch trình'));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [filters, loadData]);

  useEffect(() => {
    if (!socket) return;
    const onUpdate = () => loadData(filters).catch(() => {});
    socket.on('schedule:updated', onUpdate);
    return () => socket.off('schedule:updated', onUpdate);
  }, [socket, filters, loadData]);

  const openCreate = () => {
    const first = containers.find((c) => c.status === 'active') || containers[0];
    const base = makeEmptyForm();
    base.containerId = first?._id || '';
    base.driverId = first?.assignedDriver?._id || first?.assignedDriver || '';
    setForm(base);
    setFormModal({ mode: 'create' });
  };

  const openEdit = (trip) => {
    setForm({
      tripCode: trip.tripCode || '',
      containerId: trip.container?._id || trip.container || '',
      driverId: trip.driver?._id || trip.driver || '',
      cargoName: trip.cargoName || '',
      hazardClass: trip.hazardClass || 'flammable_gas',
      cargoWeightKg: trip.cargoWeightKg ? String(trip.cargoWeightKg) : '',
      originAddress: trip.origin?.address || '',
      originLat: trip.origin?.lat ?? '',
      originLng: trip.origin?.lng ?? '',
      destAddress: trip.destination?.address || '',
      destLat: trip.destination?.lat ?? '',
      destLng: trip.destination?.lng ?? '',
      distanceKm: trip.distanceKm ?? '',
      estimatedMinutes: trip.estimatedMinutes ?? '',
      departureTime: toLocalDatetimeInput(trip.departureTime),
      eta: trip.eta ? toLocalDatetimeInput(trip.eta) : '',
      status: trip.status || 'planned',
      notes: trip.notes || '',
    });
    setFormModal({ mode: 'edit', id: trip._id });
  };

  const applyPreset = (target, address) => {
    const p = LOCATION_PRESETS.find((item) => item.address === address);
    if (!p) return;
    if (target === 'origin') {
      setForm((prev) => ({
        ...prev,
        originAddress: p.address,
        originLat: String(p.lat),
        originLng: String(p.lng),
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        destAddress: p.address,
        destLat: String(p.lat),
        destLng: String(p.lng),
      }));
    }
  };

  const calculateOsrmRoute = async () => {
    const oLat = Number(form.originLat);
    const oLng = Number(form.originLng);
    const dLat = Number(form.destLat);
    const dLng = Number(form.destLng);
    if (![oLat, oLng, dLat, dLng].every((n) => Number.isFinite(n) && n !== 0)) {
      return toast.error('Vui lòng chọn trạm mẫu hoặc nhập đủ tọa độ Lat/Lng!');
    }

    setRoutingOsrm(true);
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=false`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const json = await res.json();
      const route = json?.routes?.[0];
      if (!route) throw new Error('Không tìm thấy tuyến');

      const km = Math.round((route.distance / 1000) * 10) / 10;
      const mins = Math.max(10, Math.round(route.duration / 60));
      const dep = form.departureTime ? new Date(form.departureTime) : new Date();
      const etaDate = new Date(dep.getTime() + mins * 60000);

      setForm((p) => ({
        ...p,
        distanceKm: String(km),
        estimatedMinutes: String(mins),
        eta: toLocalDatetimeInput(etaDate),
      }));
      toast.success(`Đã tính lộ trình OSRM: ${km} km · ${fmtDuration(mins)}`);
    } catch {
      toast('Không gọi được OSRM — backend sẽ tự ước lượng khoảng cách khi lưu.', { icon: 'ℹ️' });
    } finally {
      setRoutingOsrm(false);
    }
  };

  const onSelectContainer = (cid) => {
    const found = containers.find((c) => c._id === cid);
    setForm((p) => ({
      ...p,
      containerId: cid,
      driverId: found?.assignedDriver?._id || found?.assignedDriver || p.driverId,
    }));
  };

  const submitForm = async (e) => {
    e.preventDefault();
    if (!form.containerId) return toast.error('Vui lòng chọn container!');
    if (!form.cargoName.trim()) return toast.error('Vui lòng nhập tên hàng hóa!');
    if (!form.originAddress.trim() || !form.destAddress.trim()) {
      return toast.error('Vui lòng nhập điểm xuất phát và điểm đến!');
    }

    setSaving(true);
    try {
      const payload = {
        containerId: form.containerId,
        driverId: form.driverId || null,
        cargoName: form.cargoName.trim(),
        hazardClass: form.hazardClass,
        cargoWeightKg: form.cargoWeightKg ? Number(form.cargoWeightKg) : null,
        origin: {
          address: form.originAddress.trim(),
          lat: form.originLat === '' ? null : Number(form.originLat),
          lng: form.originLng === '' ? null : Number(form.originLng),
        },
        destination: {
          address: form.destAddress.trim(),
          lat: form.destLat === '' ? null : Number(form.destLat),
          lng: form.destLng === '' ? null : Number(form.destLng),
        },
        distanceKm: form.distanceKm === '' ? null : Number(form.distanceKm),
        estimatedMinutes: form.estimatedMinutes === '' ? null : Number(form.estimatedMinutes),
        departureTime: form.departureTime ? new Date(form.departureTime).toISOString() : new Date().toISOString(),
        eta: form.eta ? new Date(form.eta).toISOString() : null,
        notes: form.notes.trim(),
      };

      if (formModal.mode === 'create') {
        if (form.tripCode.trim()) payload.tripCode = form.tripCode.trim().toUpperCase();
        payload.status = form.status;
        const res = await api.post('/schedules', payload);
        toast.success(res.data.message || 'Đã tạo lịch trình');
      } else {
        const res = await api.patch(`/schedules/${formModal.id}`, payload);
        toast.success(res.data.message || 'Đã cập nhật lịch trình');
      }

      setFormModal(null);
      await loadData(filters);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không lưu được lịch trình'));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (trip, nextStatus) => {
    setSaving(true);
    try {
      const res = await api.patch(`/schedules/${trip._id}/status`, { status: nextStatus });
      toast.success(res.data.message || 'Đã cập nhật trạng thái chuyến');
      await loadData(filters);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Cập nhật thất bại'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await api.delete(`/schedules/${deleteTarget._id}`);
      toast.success(res.data.message || 'Đã xóa lịch trình');
      setDeleteTarget(null);
      await loadData(filters);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Xóa thất bại'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Calendar />}
        title="Lịch trình & Điều phối chuyến"
        description="Quản lý tuyến vận chuyển hàng hóa nguy hiểm, kiểm tra xung đột lịch xe/tài xế và ước lượng ETA qua OSRM"
      >
        <button
          onClick={() => loadData(filters).catch(() => {})}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
        >
          <RotateCw className="size-3.5" /> Làm mới
        </button>
        {staff && (
          <button
            onClick={openCreate}
            disabled={containers.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-sm disabled:opacity-50"
          >
            <Plus className="size-4" /> Tạo lịch trình
          </button>
        )}
      </PageHeader>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 uppercase">
            <span>Đang chạy</span>
            <Truck className="size-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{summary.inProgress}</div>
          <p className="mt-1 text-xs text-slate-500">Chuyến xe đang trên lộ trình</p>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-blue-700 uppercase">
            <span>Đã lên lịch</span>
            <Clock className="size-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{summary.planned}</div>
          <p className="mt-1 text-xs text-slate-500">Chờ giờ xuất phát</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Hoàn thành</span>
            <CheckCircle2 className="size-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{summary.completed}</div>
          <p className="mt-1 text-xs text-slate-500">Chuyến giao nhận an toàn</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Đã hủy</span>
            <XCircle className="size-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{summary.cancelled}</div>
          <p className="mt-1 text-xs text-slate-500">Lịch trình hủy bỏ</p>
        </div>
      </div>

      {/* Bộ lọc */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all', label: 'Tất cả' },
            { key: 'in_progress', label: 'Đang chạy' },
            { key: 'planned', label: 'Đã lên lịch' },
            { key: 'completed', label: 'Hoàn thành' },
            { key: 'cancelled', label: 'Đã hủy' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilters((p) => ({ ...p, status: tab.key }))}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                filters.status === tab.key
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filters.hazardClass}
            onChange={(e) => setFilters((p) => ({ ...p, hazardClass: e.target.value }))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="all">Mọi nhóm hàng</option>
            {Object.entries(HAZARD_META).map(([k, v]) => (
              <option key={k} value={k}>{v.short}</option>
            ))}
          </select>

          {staff && (
            <select
              value={filters.containerId}
              onChange={(e) => setFilters((p) => ({ ...p, containerId: e.target.value }))}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="all">Tất cả container</option>
              {containers.map((c) => (
                <option key={c._id} value={c._id}>{c.code} — {c.deviceId}</option>
              ))}
            </select>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={filters.search}
              onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              placeholder="Tìm mã chuyến, hàng, tuyến..."
              className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Danh sách chuyến */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 animate-pulse">Đang tải lịch trình...</div>
      ) : trips.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center shadow-sm">
          <Calendar className="mx-auto mb-3 size-12 text-slate-300" />
          <h3 className="text-base font-semibold text-slate-700">Chưa có chuyến vận chuyển nào</h3>
          <p className="mt-1 text-sm text-slate-400">
            Tạo lịch trình điều phối container và theo dõi loại hàng nguy hiểm đang vận chuyển.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {trips.map((trip) => {
            const hMeta = HAZARD_META[trip.hazardClass] || HAZARD_META.other;
            const sMeta = STATUS_META[trip.status] || STATUS_META.planned;
            return (
              <div
                key={trip._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-mono font-bold text-white">
                        {trip.tripCode}
                      </span>
                      <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 border border-blue-200">
                        🚛 {trip.container?.code || trip.containerCode}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${hMeta.cls}`}>
                        <AlertTriangle className="size-3" /> {hMeta.short}
                      </span>
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sMeta.cls}`}>
                        {sMeta.label}
                      </span>
                    </div>

                    <div className="text-base font-bold text-slate-900">
                      {trip.cargoName}
                      {trip.cargoWeightKg ? (
                        <span className="ml-2 text-xs font-medium text-slate-500">
                          ({Number(trip.cargoWeightKg).toLocaleString('vi-VN')} kg)
                        </span>
                      ) : null}
                    </div>

                    {/* Tuyến đi -> đến */}
                    <div className="flex flex-col gap-1.5 rounded-xl bg-slate-50 p-3 text-xs border border-slate-100 sm:flex-row sm:items-center sm:gap-4">
                      <div className="flex items-start gap-1.5 text-slate-700">
                        <MapPin className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                        <span><strong>Xuất phát:</strong> {trip.origin?.address}</span>
                      </div>
                      <span className="hidden sm:inline text-slate-300">→</span>
                      <div className="flex items-start gap-1.5 text-slate-700">
                        <Navigation className="mt-0.5 size-3.5 shrink-0 text-rose-600" />
                        <span><strong>Đích:</strong> {trip.destination?.address}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                      <span>👤 Tài xế: <strong className="text-slate-700">{trip.driver?.name || 'Chưa phân công'}</strong></span>
                      <span>🕒 Khởi hành: <strong className="text-slate-700">{fmtDateTime(trip.departureTime)}</strong></span>
                      {trip.eta && <span>🏁 ETA: <strong className="text-slate-700">{fmtDateTime(trip.eta)}</strong></span>}
                      {trip.distanceKm && <span>📏 Quãng đường: <strong className="text-slate-700">{trip.distanceKm} km</strong></span>}
                      {trip.estimatedMinutes && <span>⏱️ Dự kiến: <strong className="text-slate-700">{fmtDuration(trip.estimatedMinutes)}</strong></span>}
                    </div>

                    {trip.notes && (
                      <div className="text-xs text-slate-500 italic">Ghi chú: {trip.notes}</div>
                    )}
                  </div>

                  {/* Thao tác */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {trip.status === 'planned' && (
                      <button
                        onClick={() => changeStatus(trip, 'in_progress')}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 shadow-2xs"
                      >
                        <Play className="size-3.5" /> Xuất phát
                      </button>
                    )}
                    {trip.status === 'in_progress' && (
                      <button
                        onClick={() => changeStatus(trip, 'completed')}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 shadow-2xs"
                      >
                        <CheckCircle2 className="size-3.5" /> Hoàn thành chuyến
                      </button>
                    )}
                    {(trip.status === 'planned' || trip.status === 'in_progress') && staff && (
                      <button
                        onClick={() => changeStatus(trip, 'cancelled')}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <XCircle className="size-3.5" /> Hủy
                      </button>
                    )}
                    {staff && trip.status !== 'completed' && (
                      <button
                        onClick={() => openEdit(trip)}
                        className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                        title="Sửa chuyến"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    )}
                    {admin && (
                      <button
                        onClick={() => setDeleteTarget(trip)}
                        className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                        title="Xóa chuyến"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tạo / Sửa chuyến */}
      {formModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {formModal.mode === 'create' ? 'Tạo lịch trình vận chuyển' : `Cập nhật chuyến ${form.tripCode}`}
              </h3>
              <button onClick={() => setFormModal(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={submitForm} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Container *</label>
                  <select
                    value={form.containerId}
                    disabled={formModal.mode === 'edit'}
                    onChange={(e) => onSelectContainer(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-100"
                  >
                    <option value="">-- Chọn xe --</option>
                    {containers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.code} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Tài xế phụ trách</label>
                  <select
                    value={form.driverId}
                    onChange={(e) => setForm((p) => ({ ...p, driverId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                  >
                    <option value="">-- Theo xe / Chọn sau --</option>
                    {drivers.map((d) => (
                      <option key={d._id} value={d._id}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Mã chuyến (tự sinh nếu trống)</label>
                  <input
                    value={form.tripCode}
                    disabled={formModal.mode === 'edit'}
                    onChange={(e) => setForm((p) => ({ ...p, tripCode: e.target.value.toUpperCase() }))}
                    placeholder="VD: TR-LPG-01"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono outline-none focus:border-blue-500 disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Nhóm hàng nguy hiểm</label>
                  <select
                    value={form.hazardClass}
                    onChange={(e) => setForm((p) => ({ ...p, hazardClass: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    {Object.entries(HAZARD_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Tên hàng hóa *</label>
                  <input
                    value={form.cargoName}
                    onChange={(e) => setForm((p) => ({ ...p, cargoName: e.target.value }))}
                    placeholder="VD: Khí hóa lỏng LPG"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Khối lượng (kg)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.cargoWeightKg}
                    onChange={(e) => setForm((p) => ({ ...p, cargoWeightKg: e.target.value }))}
                    placeholder="VD: 12000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Điểm đi */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">📍 Điểm xuất phát *</span>
                  <select
                    value=""
                    onChange={(e) => applyPreset('origin', e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
                  >
                    <option value="">Chọn kho/cảng mẫu...</option>
                    {LOCATION_PRESETS.map((p) => (
                      <option key={p.address} value={p.address}>{p.label}</option>
                    ))}
                  </select>
                </div>
                <input
                  value={form.originAddress}
                  onChange={(e) => setForm((p) => ({ ...p, originAddress: e.target.value }))}
                  placeholder="Địa chỉ xuất phát"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-blue-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={form.originLat}
                    onChange={(e) => setForm((p) => ({ ...p, originLat: e.target.value }))}
                    placeholder="Vĩ độ (Lat)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono outline-none"
                  />
                  <input
                    value={form.originLng}
                    onChange={(e) => setForm((p) => ({ ...p, originLng: e.target.value }))}
                    placeholder="Kinh độ (Lng)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono outline-none"
                  />
                </div>
              </div>

              {/* Điểm đến */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">🏁 Điểm đến *</span>
                  <select
                    value=""
                    onChange={(e) => applyPreset('dest', e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
                  >
                    <option value="">Chọn kho/cảng mẫu...</option>
                    {LOCATION_PRESETS.map((p) => (
                      <option key={p.address} value={p.address}>{p.label}</option>
                    ))}
                  </select>
                </div>
                <input
                  value={form.destAddress}
                  onChange={(e) => setForm((p) => ({ ...p, destAddress: e.target.value }))}
                  placeholder="Địa chỉ điểm đến"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-blue-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={form.destLat}
                    onChange={(e) => setForm((p) => ({ ...p, destLat: e.target.value }))}
                    placeholder="Vĩ độ (Lat)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono outline-none"
                  />
                  <input
                    value={form.destLng}
                    onChange={(e) => setForm((p) => ({ ...p, destLng: e.target.value }))}
                    placeholder="Kinh độ (Lng)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2">
                <span className="text-xs text-blue-800">
                  Tự tính quãng đường thực tế & ETA qua OSRM từ tọa độ điểm đi/đến:
                </span>
                <button
                  type="button"
                  disabled={routingOsrm}
                  onClick={calculateOsrmRoute}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Route className="size-3.5" /> {routingOsrm ? 'Đang tính...' : 'Tính km & ETA'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Quãng đường (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={form.distanceKm}
                    onChange={(e) => setForm((p) => ({ ...p, distanceKm: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Thời gian (phút)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.estimatedMinutes}
                    onChange={(e) => setForm((p) => ({ ...p, estimatedMinutes: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Giờ khởi hành</label>
                  <input
                    type="datetime-local"
                    value={form.departureTime}
                    onChange={(e) => setForm((p) => ({ ...p, departureTime: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">ETA dự kiến</label>
                  <input
                    type="datetime-local"
                    value={form.eta}
                    onChange={(e) => setForm((p) => ({ ...p, eta: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {formModal.mode === 'create' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Trạng thái ban đầu</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                    >
                      <option value="planned">Đã lên lịch</option>
                      <option value="in_progress">Xuất phát ngay</option>
                    </select>
                  </div>
                )}
                <div className={formModal.mode === 'create' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Ghi chú điều phối</label>
                  <input
                    value={form.notes}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Yêu cầu an toàn, tuyến tránh nội đô..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : formModal.mode === 'create' ? 'Lưu lịch trình' : 'Cập nhật'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Xóa lịch trình?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Bạn chắc chắn muốn xóa chuyến <strong>{deleteTarget.tripCode}</strong> ({deleteTarget.cargoName})?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                disabled={saving}
                onClick={confirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Xóa chuyến
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
