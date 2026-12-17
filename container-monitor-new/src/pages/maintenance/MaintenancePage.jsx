// src/pages/maintenance/MaintenancePage.jsx
// Quản lý lịch bảo trì xe & hiệu chuẩn cảm biến IoT — tự động đồng bộ trạng thái container
import { useState, useEffect, useCallback, useMemo } from 'react';
import api, { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { invalidateContainersCache } from '../../hooks/useSensorData';
import useEscapeKey from '../../hooks/useEscapeKey';
import PageHeader from '../../components/ui/PageHeader';
import { toLocalDateInput } from '../../lib/date';
import {
  Wrench, Plus, Search, Play, CheckCircle2, XCircle, Pencil, Trash2,
  Clock, AlertTriangle, Cpu, Calendar, DollarSign, X, RotateCw,
} from 'lucide-react';
import toast from 'react-hot-toast';

const TYPE_META = {
  sensor_calibration: { label: 'Hiệu chuẩn cảm biến', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  routine: { label: 'Bảo dưỡng định kỳ', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  repair: { label: 'Sửa chữa', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  inspection: { label: 'Đăng kiểm / An toàn', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

const STATUS_META = {
  scheduled: { label: 'Đã lên lịch', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  in_progress: { label: 'Đang bảo trì', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  completed: { label: 'Hoàn thành', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Đã hủy', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const IOT_SENSORS = ['MQ-2', 'MQ-7', 'DHT11', 'MPU6050', 'Flame', 'Light', 'GPS'];

const toDateInput = (v) => toLocalDateInput(v);

const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('vi-VN') : '—');
const fmtCurrency = (v) => `${Number(v || 0).toLocaleString('vi-VN')} đ`;

const makeEmptyForm = () => ({
  containerId: '',
  type: 'sensor_calibration',
  title: '',
  description: '',
  sensors: ['MQ-2', 'MQ-7'],
  scheduledDate: toDateInput(new Date()),
  nextDueDate: '',
  cost: '',
  performedBy: '',
  notes: '',
  status: 'scheduled',
});

export default function MaintenancePage() {
  const { isAdmin } = useAuth();
  const admin = isAdmin();

  const [items, setItems] = useState([]);
  const [containers, setContainers] = useState([]);
  const [summary, setSummary] = useState({
    scheduled: 0, inProgress: 0, completed: 0, overdue: 0, dueSoon: 0, totalCost: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ status: 'all', type: 'all', containerId: 'all', search: '' });

  // Modal tạo / sửa phiếu
  const [formModal, setFormModal] = useState(null); // null | { mode: 'create' | 'edit', id?: string }
  const [form, setForm] = useState(makeEmptyForm);
  const [saving, setSaving] = useState(false);

  // Modal hoàn tất phiếu (nhập chi phí thực tế + lịch hẹn kỳ tới)
  const [completeTarget, setCompleteTarget] = useState(null);
  const [completeForm, setCompleteForm] = useState({ cost: '', nextDueDate: '', performedBy: '', notes: '' });

  // Modal xác nhận xóa
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEscapeKey(Boolean(formModal || completeTarget || deleteTarget), () => {
    if (deleteTarget) setDeleteTarget(null);
    else if (completeTarget) setCompleteTarget(null);
    else if (formModal) setFormModal(null);
  });

  const loadData = useCallback(async (f) => {
    const params = { limit: 100 };
    if (f.status !== 'all') params.status = f.status;
    if (f.type !== 'all') params.type = f.type;
    if (f.containerId !== 'all') params.containerId = f.containerId;
    if (f.search.trim()) params.search = f.search.trim();

    const [mRes, cRes] = await Promise.all([
      api.get('/maintenance', { params }),
      api.get('/containers'),
    ]);
    setItems(mRes.data.data || []);
    setSummary(mRes.data.summary || { scheduled: 0, inProgress: 0, completed: 0, overdue: 0, dueSoon: 0, totalCost: 0 });
    setContainers(cRes.data.data || []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      const params = { limit: 100 };
      if (filters.status !== 'all') params.status = filters.status;
      if (filters.type !== 'all') params.type = filters.type;
      if (filters.containerId !== 'all') params.containerId = filters.containerId;
      if (filters.search.trim()) params.search = filters.search.trim();

      Promise.all([
        api.get('/maintenance', { params }),
        api.get('/containers'),
      ])
        .then(([mRes, cRes]) => {
          if (cancelled) return;
          setItems(mRes.data.data || []);
          setSummary(mRes.data.summary || { scheduled: 0, inProgress: 0, completed: 0, overdue: 0, dueSoon: 0, totalCost: 0 });
          setContainers(cRes.data.data || []);
        })
        .catch((err) => {
          if (!cancelled) toast.error(getErrorMessage(err, 'Không tải được dữ liệu bảo trì'));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [filters]);

  const nowTs = useMemo(() => new Date().setHours(0, 0, 0, 0), []);
  const soonTs = nowTs + 14 * 86400000;

  const openCreate = () => {
    const base = makeEmptyForm();
    base.containerId = containers[0]?._id || '';
    setForm(base);
    setFormModal({ mode: 'create' });
  };

  const openEdit = (item) => {
    setForm({
      containerId: item.container?._id || item.container || '',
      type: item.type || 'routine',
      title: item.title || '',
      description: item.description || '',
      sensors: Array.isArray(item.sensors) ? item.sensors : [],
      scheduledDate: toDateInput(item.scheduledDate),
      nextDueDate: toDateInput(item.nextDueDate),
      cost: item.cost ? String(item.cost) : '',
      performedBy: item.performedBy || '',
      notes: item.notes || '',
      status: item.status || 'scheduled',
    });
    setFormModal({ mode: 'edit', id: item._id, origStatus: item.status || 'scheduled' });
  };

  const toggleSensor = (sensor) => {
    setForm((prev) => ({
      ...prev,
      sensors: prev.sensors.includes(sensor)
        ? prev.sensors.filter((s) => s !== sensor)
        : [...prev.sensors, sensor],
    }));
  };

  const submitForm = async (e) => {
    e.preventDefault();
    if (!form.containerId) return toast.error('Vui lòng chọn container!');
    if (!form.title.trim()) return toast.error('Vui lòng nhập tiêu đề phiếu bảo trì!');
    setSaving(true);
    try {
      const payload = {
        containerId: form.containerId,
        type: form.type,
        title: form.title.trim(),
        description: form.description.trim(),
        sensors: form.type === 'sensor_calibration' ? form.sensors : [],
        scheduledDate: form.scheduledDate || undefined,
        nextDueDate: form.nextDueDate || null,
        cost: form.cost === '' ? 0 : Number(form.cost),
        performedBy: form.performedBy.trim(),
        notes: form.notes.trim(),
      };
      if (formModal.mode === 'create' || form.status !== formModal.origStatus) {
        payload.status = form.status;
      }
      if (formModal.mode === 'create') {
        const res = await api.post('/maintenance', payload);
        toast.success(res.data.message || 'Đã tạo phiếu bảo trì');
      } else {
        const res = await api.patch(`/maintenance/${formModal.id}`, payload);
        toast.success(res.data.message || 'Đã cập nhật phiếu bảo trì');
      }
      invalidateContainersCache();
      setFormModal(null);
      await loadData(filters);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không lưu được phiếu bảo trì'));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (item, nextStatus, extra = {}) => {
    setSaving(true);
    try {
      const res = await api.patch(`/maintenance/${item._id}`, { status: nextStatus, ...extra });
      toast.success(res.data.message || 'Đã cập nhật trạng thái');
      invalidateContainersCache();
      setCompleteTarget(null);
      await loadData(filters);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Cập nhật thất bại'));
    } finally {
      setSaving(false);
    }
  };

  const openCompleteModal = (item) => {
    const defaultNext = new Date(Date.now() + 90 * 86400000);
    setCompleteForm({
      cost: item.cost ? String(item.cost) : '0',
      nextDueDate: toDateInput(item.nextDueDate || defaultNext),
      performedBy: item.performedBy || '',
      notes: item.notes || '',
    });
    setCompleteTarget(item);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await api.delete(`/maintenance/${deleteTarget._id}`);
      toast.success(res.data.message || 'Đã xóa phiếu bảo trì');
      invalidateContainersCache();
      setDeleteTarget(null);
      await loadData(filters);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Xóa phiếu thất bại'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Wrench />}
        title="Bảo trì & Hiệu chuẩn cảm biến"
        description="Quản lý bảo dưỡng phương tiện, hiệu chuẩn cảm biến MQ/MPU6050 và tự động đồng bộ trạng thái Container"
      >
        <button
          onClick={() => loadData(filters).catch(() => {})}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
        >
          <RotateCw className="size-3.5" /> Làm mới
        </button>
        <button
          onClick={openCreate}
          disabled={containers.length === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-sm disabled:opacity-50"
        >
          <Plus className="size-4" /> Tạo phiếu bảo trì
        </button>
      </PageHeader>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-700 uppercase">
            <span>Đang thực hiện</span>
            <Wrench className="size-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{summary.inProgress}</div>
          <p className="mt-1 text-xs text-slate-500">Xe tự động chuyển sang trạng thái Bảo trì</p>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-blue-700 uppercase">
            <span>Đã lên lịch</span>
            <Clock className="size-4" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{summary.scheduled}</span>
            {summary.overdue > 0 && (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                {summary.overdue} quá hạn
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">Lịch chờ kỹ thuật viên xử lý</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 uppercase">
            <span>Đã hoàn thành</span>
            <CheckCircle2 className="size-4" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{summary.completed}</span>
            {summary.dueSoon > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                {summary.dueSoon} sắp đến kỳ
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">Phiếu đã nghiệm thu vận hành</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Tổng chi phí</span>
            <DollarSign className="size-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{fmtCurrency(summary.totalCost)}</div>
          <p className="mt-1 text-xs text-slate-500">Không tính các phiếu đã hủy</p>
        </div>
      </div>

      {/* Bộ lọc */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all', label: 'Tất cả' },
            { key: 'in_progress', label: 'Đang bảo trì' },
            { key: 'scheduled', label: 'Đã lên lịch' },
            { key: 'completed', label: 'Hoàn thành' },
            { key: 'cancelled', label: 'Đã hủy' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilters((p) => ({ ...p, status: tab.key }))}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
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
            value={filters.type}
            onChange={(e) => setFilters((p) => ({ ...p, type: e.target.value }))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="all">Mọi loại công việc</option>
            {Object.entries(TYPE_META).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>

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

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={filters.search}
              onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              placeholder="Tìm tiêu đề, mã xe..."
              className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Danh sách phiếu */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 animate-pulse">Đang tải lịch bảo trì...</div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center shadow-sm">
          <Wrench className="mx-auto mb-3 size-12 text-slate-300" />
          <h3 className="text-base font-semibold text-slate-700">Chưa có phiếu bảo trì phù hợp</h3>
          <p className="mt-1 text-sm text-slate-400">
            Tạo phiếu hiệu chuẩn cảm biến MQ-2/MQ-7 hoặc bảo dưỡng định kỳ cho đội xe của bạn.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const typeMeta = TYPE_META[item.type] || TYPE_META.routine;
            const stMeta = STATUS_META[item.status] || STATUS_META.scheduled;
            const c = item.container;
            const schedTs = item.scheduledDate ? new Date(item.scheduledDate).setHours(0, 0, 0, 0) : null;
            const nextTs = item.nextDueDate ? new Date(item.nextDueDate).setHours(0, 0, 0, 0) : null;
            const isOverdue = item.status === 'scheduled' && schedTs !== null && schedTs < nowTs;
            const isDueSoon = item.status === 'completed' && nextTs !== null && nextTs <= soonTs;

            return (
              <div
                key={item._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                        {c?.code || item.containerCode || '—'}
                      </span>
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${typeMeta.cls}`}>
                        {typeMeta.label}
                      </span>
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${stMeta.cls}`}>
                        {stMeta.label}
                      </span>
                      {isOverdue && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 border border-rose-200">
                          <AlertTriangle className="size-3" /> Quá hạn thực hiện
                        </span>
                      )}
                      {isDueSoon && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200">
                          <Calendar className="size-3" /> Sắp đến kỳ tiếp theo ({fmtDate(item.nextDueDate)})
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                    {item.description && <p className="text-sm text-slate-600">{item.description}</p>}

                    {item.sensors?.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                          <Cpu className="size-3.5" /> Cảm biến:
                        </span>
                        {item.sensors.map((s) => (
                          <span key={s} className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-mono font-semibold text-indigo-700 border border-indigo-100">
                            {s}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-xs text-slate-500">
                      <span>📅 Dự kiến: <strong className="text-slate-700">{fmtDate(item.scheduledDate)}</strong></span>
                      {item.completedDate && (
                        <span>✅ Xong: <strong className="text-slate-700">{fmtDate(item.completedDate)}</strong></span>
                      )}
                      {item.nextDueDate && (
                        <span>🔁 Kỳ tới: <strong className="text-slate-700">{fmtDate(item.nextDueDate)}</strong></span>
                      )}
                      <span>💰 Chi phí: <strong className="text-slate-700">{fmtCurrency(item.cost)}</strong></span>
                      {item.performedBy && (
                        <span>👷 Kỹ thuật: <strong className="text-slate-700">{item.performedBy}</strong></span>
                      )}
                    </div>

                    {item.notes && (
                      <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 border border-slate-100">
                        Ghi chú: {item.notes}
                      </div>
                    )}
                  </div>

                  {/* Hành động nhanh */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status === 'scheduled' && (
                      <button
                        onClick={() => changeStatus(item, 'in_progress')}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 shadow-2xs"
                      >
                        <Play className="size-3.5" /> Bắt đầu bảo trì
                      </button>
                    )}
                    {item.status === 'in_progress' && (
                      <button
                        onClick={() => openCompleteModal(item)}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 shadow-2xs"
                      >
                        <CheckCircle2 className="size-3.5" /> Hoàn tất & vận hành lại
                      </button>
                    )}
                    {(item.status === 'scheduled' || item.status === 'in_progress') && (
                      <button
                        onClick={() => changeStatus(item, 'cancelled')}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <XCircle className="size-3.5" /> Hủy
                      </button>
                    )}
                    <button
                      onClick={() => openEdit(item)}
                      className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                      title="Sửa phiếu"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    {admin && (
                      <button
                        onClick={() => setDeleteTarget(item)}
                        className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                        title="Xóa phiếu"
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

      {/* Modal Tạo / Sửa phiếu bảo trì */}
      {formModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {formModal.mode === 'create' ? 'Tạo phiếu bảo trì mới' : 'Chỉnh sửa phiếu bảo trì'}
              </h3>
              <button onClick={() => setFormModal(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={submitForm} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Container *</label>
                  <select
                    value={form.containerId}
                    disabled={formModal.mode === 'edit'}
                    onChange={(e) => setForm((p) => ({ ...p, containerId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-100"
                  >
                    <option value="">-- Chọn xe --</option>
                    {containers.map((c) => (
                      <option key={c._id} value={c._id}>{c.code} ({c.deviceId})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Loại bảo trì</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                  >
                    {Object.entries(TYPE_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Tiêu đề *</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  maxLength={140}
                  placeholder="VD: Hiệu chuẩn cảm biến khí MQ-2 & MQ-7 định kỳ"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              {form.type === 'sensor_calibration' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">Cảm biến cần kiểm tra / hiệu chuẩn</label>
                  <div className="flex flex-wrap gap-2">
                    {IOT_SENSORS.map((s) => {
                      const active = form.sensors.includes(s);
                      return (
                        <button
                          type="button"
                          key={s}
                          onClick={() => toggleSensor(s)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-mono font-semibold transition ${
                            active
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {s}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Mô tả hạng mục</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Chi tiết công việc kiểm tra, thay thế linh kiện..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Ngày dự kiến</label>
                  <input
                    type="date"
                    value={form.scheduledDate}
                    onChange={(e) => setForm((p) => ({ ...p, scheduledDate: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Hẹn kỳ tiếp theo</label>
                  <input
                    type="date"
                    value={form.nextDueDate}
                    onChange={(e) => setForm((p) => ({ ...p, nextDueDate: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Chi phí (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.cost}
                    onChange={(e) => setForm((p) => ({ ...p, cost: e.target.value }))}
                    placeholder="0"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Kỹ thuật viên / Gara</label>
                  <input
                    value={form.performedBy}
                    onChange={(e) => setForm((p) => ({ ...p, performedBy: e.target.value }))}
                    maxLength={100}
                    placeholder="Tên kỹ thuật viên hoặc đơn vị"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                  />
                </div>

                {formModal.mode === 'create' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Trạng thái ban đầu</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                    >
                      <option value="scheduled">Lên lịch trước</option>
                      <option value="in_progress">Bắt đầu bảo trì ngay (khóa xe)</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Ghi chú kỹ thuật</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Ghi chú tình trạng thiết bị, vật tư thay thế..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : formModal.mode === 'create' ? 'Tạo phiếu' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Hoàn tất bảo trì */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Nghiệm thu & vận hành lại xe</h3>
            <p className="mt-1 text-xs text-slate-500">
              Sau khi hoàn tất, container <strong>{completeTarget.containerCode}</strong> sẽ tự động quay về trạng thái hoạt động (nếu không còn phiếu bảo trì nào khác đang chạy).
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Chi phí thực tế (VNĐ)</label>
                <input
                  type="number"
                  min={0}
                  value={completeForm.cost}
                  onChange={(e) => setCompleteForm((p) => ({ ...p, cost: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Ngày hẹn kiểm tra kỳ tới</label>
                <input
                  type="date"
                  value={completeForm.nextDueDate}
                  onChange={(e) => setCompleteForm((p) => ({ ...p, nextDueDate: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Kỹ thuật viên nghiệm thu</label>
                <input
                  value={completeForm.performedBy}
                  onChange={(e) => setCompleteForm((p) => ({ ...p, performedBy: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Biên bản / Ghi chú</label>
                <textarea
                  rows={2}
                  value={completeForm.notes}
                  onChange={(e) => setCompleteForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Kết quả hiệu chuẩn, ghi nhận sau bảo trì..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setCompleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                disabled={saving}
                onClick={() =>
                  changeStatus(completeTarget, 'completed', {
                    cost: Number(completeForm.cost || 0),
                    nextDueDate: completeForm.nextDueDate || null,
                    performedBy: completeForm.performedBy,
                    notes: completeForm.notes,
                  })
                }
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Đang lưu...' : 'Xác nhận hoàn tất'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Xóa phiếu bảo trì?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Bạn chắc chắn muốn xóa phiếu <strong>&ldquo;{deleteTarget.title}&rdquo;</strong> của xe <strong>{deleteTarget.containerCode}</strong>?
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
                Xóa phiếu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
