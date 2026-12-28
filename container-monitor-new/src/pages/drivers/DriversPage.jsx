// src/pages/drivers/DriversPage.jsx
// Quản lý đội Tài xế — Trạng thái online, xe đang chạy, GPLX/chứng chỉ hàng nguy hiểm, chat & gán xe nhanh
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import toast from 'react-hot-toast';
import {
  Truck, Search, MessageCircle, FileBadge, Phone, ShieldAlert,
  Pencil, UserPlus, UserMinus, X, CheckCircle2,
} from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { invalidateContainersCache } from '../../hooks/useSensorData';
import useEscapeKey from '../../hooks/useEscapeKey';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';
import { toLocalDateInput } from '../../lib/date';

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'assigned', label: 'Đang phụ trách xe' },
  { key: 'free', label: 'Đang rảnh' },
  { key: 'expiring', label: 'GPLX / Chứng chỉ sắp hết hạn' },
];

const toDateInput = (iso) => toLocalDateInput(iso);

function getExpiryStatus(dateVal, nowMs) {
  if (!dateVal) return null;
  const diffDays = Math.ceil((new Date(dateVal).getTime() - nowMs) / 86400000);
  if (diffDays < 0) return { type: 'expired', label: 'Đã hết hạn', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  if (diffDays <= 30) return { type: 'soon', label: `Còn ${diffDays} ngày`, cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  return { type: 'ok', label: new Date(dateVal).toLocaleDateString('vi-VN'), cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
}

const DriversPage = () => {
  const { isAdmin } = useAuth();
  const admin = isAdmin();
  const navigate = useNavigate();

  const [drivers, setDrivers] = useState([]);
  const [containers, setContainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [nowMs] = useState(() => Date.now());

  // Modal hồ sơ GPLX
  const [editingDriver, setEditingDriver] = useState(null);
  const [profileForm, setProfileForm] = useState({
    name: '', phone: '', licenseNumber: '', licenseClass: 'FC',
    licenseExpiry: '', hazmatCertNumber: '', hazmatCertExpiry: '',
    emergencyContact: '', notes: '', isActive: true,
  });

  // Modal gán xe nhanh
  const [assignDriver, setAssignDriver] = useState(null);
  const [selectedContainerId, setSelectedContainerId] = useState('');
  const [saving, setSaving] = useState(false);

  useEscapeKey(Boolean(editingDriver || assignDriver), () => {
    if (assignDriver) setAssignDriver(null);
    else if (editingDriver) setEditingDriver(null);
  });

  const fetchAll = useCallback(async () => {
    const [dRes, cRes] = await Promise.all([
      api.get('/drivers'),
      api.get('/containers'),
    ]);
    setDrivers(dRes.data.data || []);
    setContainers(cRes.data.data || []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get('/drivers'), api.get('/containers')])
      .then(([dRes, cRes]) => {
        if (cancelled) return;
        setDrivers(dRes.data.data || []);
        setContainers(cRes.data.data || []);
      })
      .catch((err) => {
        if (!cancelled) toast.error(getErrorMessage(err, 'Không tải được danh sách tài xế'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const freeContainers = useMemo(
    () => containers.filter((c) => !c.assignedDriver),
    [containers]
  );

  const isExpiringOrExpired = useCallback((d) => {
    const lic = getExpiryStatus(d.driverProfile?.licenseExpiry, nowMs);
    const haz = getExpiryStatus(d.driverProfile?.hazmatCertExpiry, nowMs);
    return lic?.type === 'expired' || lic?.type === 'soon' || haz?.type === 'expired' || haz?.type === 'soon';
  }, [nowMs]);

  const stats = useMemo(() => ({
    total: drivers.length,
    online: drivers.filter((d) => d.isOnline).length,
    assigned: drivers.filter((d) => Boolean(d.assignedContainer)).length,
    expiring: drivers.filter(isExpiringOrExpired).length,
  }), [drivers, isExpiringOrExpired]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drivers.filter((d) => {
      if (filter === 'assigned' && !d.assignedContainer) return false;
      if (filter === 'free' && d.assignedContainer) return false;
      if (filter === 'expiring' && !isExpiringOrExpired(d)) return false;
      if (!q) return true;
      return (
        d.name?.toLowerCase().includes(q) ||
        d.email?.toLowerCase().includes(q) ||
        d.driverProfile?.phone?.toLowerCase().includes(q) ||
        d.driverProfile?.licenseNumber?.toLowerCase().includes(q) ||
        d.assignedContainer?.code?.toLowerCase().includes(q)
      );
    });
  }, [drivers, filter, search, isExpiringOrExpired]);

  const openProfileModal = (d) => {
    const p = d.driverProfile || {};
    setEditingDriver(d);
    setProfileForm({
      name: d.name || '',
      phone: p.phone || '',
      licenseNumber: p.licenseNumber || '',
      licenseClass: p.licenseClass || 'FC',
      licenseExpiry: toDateInput(p.licenseExpiry),
      hazmatCertNumber: p.hazmatCertNumber || '',
      hazmatCertExpiry: toDateInput(p.hazmatCertExpiry),
      emergencyContact: p.emergencyContact || '',
      notes: p.notes || '',
      isActive: Boolean(d.isActive),
    });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!editingDriver || saving) return;
    setSaving(true);
    try {
      const { name, isActive, ...driverProfile } = profileForm;
      const res = await api.patch(`/drivers/${editingDriver._id}`, { name, isActive, driverProfile });
      toast.success(res.data.message);
      setEditingDriver(null);
      await fetchAll();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Cập nhật hồ sơ thất bại'));
    } finally {
      setSaving(false);
    }
  };

  const handleAssignVehicle = async (e) => {
    e.preventDefault();
    if (!assignDriver || !selectedContainerId || saving) return;
    setSaving(true);
    try {
      const res = await api.patch(`/containers/${selectedContainerId}/assign-driver`, { driverId: assignDriver._id });
      toast.success(res.data.message);
      invalidateContainersCache();
      setAssignDriver(null);
      setSelectedContainerId('');
      await fetchAll();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gán xe thất bại'));
    } finally {
      setSaving(false);
    }
  };

  const handleUnassignVehicle = async (d) => {
    if (!d.assignedContainer) return;
    try {
      const res = await api.patch(`/containers/${d.assignedContainer._id}/unassign-driver`);
      toast.success(res.data.message);
      invalidateContainersCache();
      await fetchAll();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gỡ xe thất bại'));
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-400 animate-pulse">Đang tải danh sách tài xế...</div>;
  }

  const inputCls = 'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20';

  return (
    <div className="space-y-5">
      <PageHeader icon={<Truck />} title="Quản lý Tài xế" description="Hồ sơ GPLX, chứng chỉ hàng nguy hiểm, xe đang phụ trách & liên hệ nhanh" />

      {/* Thẻ KPI đồng bộ SummaryCard */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          icon={Truck}
          tone="blue"
          label="Tổng tài xế"
          value={stats.total}
          active={filter === 'all'}
          onClick={() => setFilter('all')}
        />
        <SummaryCard
          icon={CheckCircle2}
          tone="emerald"
          label="Đang trực tuyến"
          value={stats.online}
          subtitle="Kết nối Socket.IO"
        />
        <SummaryCard
          icon={FileBadge}
          tone="indigo"
          label="Đã gán phương tiện"
          value={stats.assigned}
          unit={`/ ${stats.total}`}
          active={filter === 'assigned'}
          onClick={() => setFilter(filter === 'assigned' ? 'all' : 'assigned')}
        />
        <SummaryCard
          icon={ShieldAlert}
          tone={stats.expiring > 0 ? 'amber' : 'slate'}
          label="Giấy tờ sắp hết hạn"
          value={stats.expiring}
          active={filter === 'expiring'}
          onClick={() => setFilter(filter === 'expiring' ? 'all' : 'expiring')}
        />
      </div>

      {/* Bộ lọc đồng bộ Segmented Control */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                filter === f.key
                  ? 'bg-white text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 lg:w-72">
          <Search className="size-4 text-slate-400 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên, SĐT, GPLX, mã xe..."
            className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Danh sách thẻ tài xế */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((d) => {
          const p = d.driverProfile || {};
          const licExp = getExpiryStatus(p.licenseExpiry, nowMs);
          const hazExp = getExpiryStatus(p.hazmatCertExpiry, nowMs);

          return (
            <div key={d._id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="space-y-3">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative grid size-11 shrink-0 place-items-center rounded-full bg-blue-600 text-base font-bold text-white">
                      {d.name?.charAt(0)?.toUpperCase() || '?'}
                      <span
                        title={d.isOnline ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                        className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-white ${
                          d.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-base font-bold text-slate-900">{d.name}</div>
                      <div className="truncate text-xs text-slate-500">{d.email}</div>
                    </div>
                  </div>
                  <StatusBadge value={d.isActive ? 'active' : 'inactive'} customLabel={d.isActive ? 'Hoạt động' : 'Đã khóa'} />
                </div>

                {/* Xe đang lái & Cảnh báo */}
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Xe đang phụ trách</span>
                    {d.assignedContainer ? (
                      <span className="rounded bg-blue-50 px-2 py-0.5 font-mono font-bold text-blue-700 border border-blue-200">
                        {d.assignedContainer.code} {d.assignedContainer.licensePlate ? `· ${d.assignedContainer.licensePlate}` : ''}
                      </span>
                    ) : (
                      <span className="italic text-slate-400">Chưa gán xe</span>
                    )}
                  </div>
                  {d.assignedContainer && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Cảnh báo xe đang chạy</span>
                      {d.activeAlerts > 0 ? (
                        <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                          <ShieldAlert className="size-3.5" /> {d.activeAlerts} chưa xử lý
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                          <CheckCircle2 className="size-3.5" /> An toàn ({d.totalAlerts} lịch sử)
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Hồ sơ GPLX & Liên hệ */}
                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-slate-400"><Phone className="size-3.5" /> Điện thoại</span>
                    <span className="font-medium text-slate-800">{p.phone || 'Chưa cập nhật'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-slate-400"><FileBadge className="size-3.5" /> GPLX</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-semibold text-slate-800">
                        {p.licenseNumber ? `${p.licenseClass || ''} ${p.licenseNumber}`.trim() : 'Chưa cập nhật'}
                      </span>
                      {licExp && <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${licExp.cls}`}>{licExp.label}</span>}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Chứng chỉ hàng NH</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-slate-700">{p.hazmatCertNumber || 'Chưa có'}</span>
                      {hazExp && <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${hazExp.cls}`}>{hazExp.label}</span>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                <button
                  onClick={() => navigate({ to: '/messages', search: { targetUserId: String(d._id) } })}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <MessageCircle className="size-3.5" /> Nhắn tin
                </button>
                {admin && (
                  <>
                    {d.assignedContainer ? (
                      <button
                        onClick={() => handleUnassignVehicle(d)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                      >
                        <UserMinus className="size-3.5" /> Gỡ xe
                      </button>
                    ) : (
                      <button
                        onClick={() => { setAssignDriver(d); setSelectedContainerId(''); }}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <UserPlus className="size-3.5" /> Gán xe
                      </button>
                    )}
                    <button
                      onClick={() => openProfileModal(d)}
                      title="Cập nhật hồ sơ GPLX"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      <Pencil className="size-3.5" /> Hồ sơ
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
            Không có tài xế nào khớp bộ lọc.
          </div>
        )}
      </div>

      {/* Modal cập nhật hồ sơ GPLX tài xế */}
      {editingDriver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleSaveProfile} className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Hồ sơ Tài xế — {editingDriver.name}</h3>
              <button type="button" onClick={() => setEditingDriver(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="size-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Họ tên *</label>
                <input required maxLength={100} value={profileForm.name}
                  onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Số điện thoại</label>
                <input maxLength={20} value={profileForm.phone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))} placeholder="09xx..." className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Số GPLX</label>
                <input maxLength={40} value={profileForm.licenseNumber}
                  onChange={(e) => setProfileForm((f) => ({ ...f, licenseNumber: e.target.value }))} placeholder="7901xxxx" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Hạng bằng</label>
                <select value={profileForm.licenseClass}
                  onChange={(e) => setProfileForm((f) => ({ ...f, licenseClass: e.target.value }))} className={inputCls}>
                  <option value="C">Hạng C</option>
                  <option value="FC">Hạng FC (Đầu kéo container)</option>
                  <option value="D">Hạng D</option>
                  <option value="E">Hạng E</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Ngày hết hạn GPLX</label>
                <input type="date" value={profileForm.licenseExpiry}
                  onChange={(e) => setProfileForm((f) => ({ ...f, licenseExpiry: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Số chứng chỉ hàng nguy hiểm</label>
                <input maxLength={40} value={profileForm.hazmatCertNumber}
                  onChange={(e) => setProfileForm((f) => ({ ...f, hazmatCertNumber: e.target.value }))} placeholder="ADR / PCCC..." className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Hạn chứng chỉ hàng nguy hiểm</label>
                <input type="date" value={profileForm.hazmatCertExpiry}
                  onChange={(e) => setProfileForm((f) => ({ ...f, hazmatCertExpiry: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Liên hệ khẩn cấp</label>
                <input maxLength={100} value={profileForm.emergencyContact}
                  onChange={(e) => setProfileForm((f) => ({ ...f, emergencyContact: e.target.value }))} placeholder="Tên + SĐT người thân" className={inputCls} />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Ghi chú</label>
              <textarea rows={2} maxLength={300} value={profileForm.notes}
                onChange={(e) => setProfileForm((f) => ({ ...f, notes: e.target.value }))} className={inputCls} />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={profileForm.isActive}
                onChange={(e) => setProfileForm((f) => ({ ...f, isActive: e.target.checked }))} />
              Cho phép tài khoản hoạt động
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingDriver(null)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Hủy</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal gán xe cho tài xế */}
      {assignDriver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleAssignVehicle} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Gán xe cho tài xế {assignDriver.name}</h3>
            {freeContainers.length === 0 ? (
              <p className="text-sm text-amber-600">Hiện tất cả container đã có tài xế phụ trách!</p>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Chọn container đang trống</label>
                <select required value={selectedContainerId} onChange={(e) => setSelectedContainerId(e.target.value)} className={inputCls}>
                  <option value="">-- Chọn xe --</option>
                  {freeContainers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.code} {c.licensePlate ? `— ${c.licensePlate}` : ''} ({c.deviceId})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignDriver(null)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Đóng</button>
              {freeContainers.length > 0 && (
                <button type="submit" disabled={!selectedContainerId || saving}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  {saving ? 'Đang gán...' : 'Xác nhận gán'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default DriversPage;
