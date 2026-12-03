// src/pages/alerts/AlertsPage.jsx
// Trung tâm Cảnh báo sự cố — Real-time Socket.IO + Lưu DB + Xác nhận xử lý
import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Bell, AlertTriangle, CheckCircle2, Clock, Search, CheckCheck,
  MapPin, Volume2, VolumeX, X, RefreshCw,
} from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import { useSocket } from '../../contexts/SocketContext';
import { usePersistentState } from '../../hooks/usePersistentState';
import useEscapeKey from '../../hooks/useEscapeKey';
import { beep } from '../../lib/beep';
import PageHeader from '../../components/ui/PageHeader';

const STATUS_TABS = [
  { key: 'active', label: 'Chưa xử lý' },
  { key: 'acknowledged', label: 'Đã tiếp nhận' },
  { key: 'resolved', label: 'Đã xử lý' },
  { key: 'all', label: 'Tất cả' },
];

const TYPE_LABELS = {
  flame: 'Lửa / Cháy',
  shock: 'Va đập',
  gas_lpg: 'Khí LPG',
  gas_co: 'Khí CO',
  light_leak: 'Rò sáng',
  tilt: 'Nghiêng xe',
  temperature: 'Nhiệt độ',
  speed: 'Tốc độ',
};

const STATUS_BADGES = {
  active: { label: 'Chưa xử lý', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  acknowledged: { label: 'Đã tiếp nhận', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  resolved: { label: 'Đã xử lý', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN') : '—');

const AlertsPage = () => {
  const { socket } = useSocket();
  const [alerts, setAlerts] = useState([]);
  const [summary, setSummary] = useState({ active: 0, critical: 0, acknowledged: 0, resolved: 0 });
  const [containers, setContainers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [deviceFilter, setDeviceFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [alarmOn, setAlarmOn] = usePersistentState('alerts:alarmOn', false);

  // Modal ghi chú xử lý
  const [actionModal, setActionModal] = useState(null); // null | { alert, targetStatus }
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEscapeKey(Boolean(actionModal), () => setActionModal(null));

  const fetchAlertsAndSummary = useCallback(async () => {
    const params = { limit: 100 };
    if (statusFilter !== 'all') params.status = statusFilter;
    if (severityFilter !== 'all') params.severity = severityFilter;
    if (deviceFilter !== 'all') params.deviceId = deviceFilter;
    if (search.trim()) params.search = search.trim();

    const [alertsRes, summaryRes] = await Promise.all([
      api.get('/alerts', { params }),
      api.get('/alerts/summary'),
    ]);
    setAlerts(alertsRes.data.data || []);
    setSummary(summaryRes.data.data || { active: 0, critical: 0, acknowledged: 0, resolved: 0 });
  }, [statusFilter, severityFilter, deviceFilter, search]);

  useEffect(() => {
    let cancelled = false;
    api.get('/containers')
      .then((res) => { if (!cancelled) setContainers(res.data.data || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchAlertsAndSummary()
        .catch((err) => { if (!cancelled) toast.error(getErrorMessage(err, 'Không tải được cảnh báo')); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [fetchAlertsAndSummary]);

  // Real-time Socket.IO
  useEffect(() => {
    if (!socket) return;

    const handleNewAlert = (newAlert) => {
      if (alarmOn && newAlert?.severity === 'critical') beep();
      setSummary((prev) => ({
        ...prev,
        active: prev.active + 1,
        critical: newAlert?.severity === 'critical' ? prev.critical + 1 : prev.critical,
      }));
      const matchesStatus = statusFilter === 'all' || statusFilter === 'active';
      const matchesSev = severityFilter === 'all' || severityFilter === newAlert.severity;
      const matchesDev = deviceFilter === 'all' || deviceFilter === newAlert.deviceId;
      if (matchesStatus && matchesSev && matchesDev) {
        setAlerts((prev) => (prev.some((a) => a._id === newAlert._id) ? prev : [newAlert, ...prev].slice(0, 100)));
      }
    };

    const handleUpdatedAlert = () => {
      fetchAlertsAndSummary().catch(() => {});
    };

    socket.on('alert:new', handleNewAlert);
    socket.on('alert:updated', handleUpdatedAlert);
    return () => {
      socket.off('alert:new', handleNewAlert);
      socket.off('alert:updated', handleUpdatedAlert);
    };
  }, [socket, alarmOn, statusFilter, severityFilter, deviceFilter, fetchAlertsAndSummary]);

  const openActionModal = (alert, targetStatus) => {
    setNote(alert.note || '');
    setActionModal({ alert, targetStatus });
  };

  const handleConfirmStatus = async (e) => {
    e.preventDefault();
    if (!actionModal || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.patch(`/alerts/${actionModal.alert._id}/acknowledge`, {
        status: actionModal.targetStatus,
        note,
      });
      toast.success(res.data.message);
      setActionModal(null);
      await fetchAlertsAndSummary();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Cập nhật thất bại'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAckAll = async () => {
    try {
      const res = await api.patch('/alerts/acknowledge-all', { deviceId: deviceFilter });
      toast.success(res.data.message);
      await fetchAlertsAndSummary();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Thao tác thất bại'));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader icon={<Bell />} title="Trung tâm Cảnh báo" description="Theo dõi, tiếp nhận và lưu vết sự cố từ các container">
        <button
          onClick={() => setAlarmOn((v) => { if (!v) beep(); return !v; })}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            alarmOn ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          {alarmOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          Còi cảnh báo: {alarmOn ? 'Bật' : 'Tắt'}
        </button>
        {summary.active > 0 && (
          <button
            onClick={handleAckAll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <CheckCheck className="size-4" /> Tiếp nhận tất cả ({summary.active})
          </button>
        )}
      </PageHeader>

      {/* Thẻ KPI tổng hợp */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
            <span>CHƯA XỬ LÝ</span><Bell className="size-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-800">{summary.active}</div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-700">
            <span>NGUY HIỂM (ACTIVE)</span><AlertTriangle className="size-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-800">{summary.critical}</div>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-blue-700">
            <span>ĐÃ TIẾP NHẬN</span><Clock className="size-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-blue-800">{summary.acknowledged}</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>ĐÃ KHẮC PHỤC</span><CheckCircle2 className="size-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-800">{summary.resolved}</div>
        </div>
      </div>

      {/* Bộ lọc */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setStatusFilter(t.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === t.key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="all">Tất cả xe</option>
            {containers.map((c) => (
              <option key={c.deviceId} value={c.deviceId}>{c.code} — {c.deviceId}</option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="all">Mọi mức độ</option>
            <option value="critical">Nguy hiểm (Critical)</option>
            <option value="warning">Cảnh báo (Warning)</option>
          </select>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <Search className="size-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm sự cố, ghi chú..."
              className="w-36 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
            />
          </div>

          <button
            onClick={() => fetchAlertsAndSummary()}
            title="Làm mới"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      {/* Danh sách sự cố */}
      <div className="space-y-3">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400 animate-pulse">
            Đang tải lịch sử cảnh báo...
          </div>
        ) : alerts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center">
            <CheckCircle2 className="mx-auto mb-3 size-12 text-emerald-400" />
            <h3 className="text-base font-semibold text-slate-700">Không có cảnh báo phù hợp</h3>
            <p className="mt-1 text-sm text-slate-400">Hệ thống sẽ tự động ghi nhận ngay khi cảm biến vượt ngưỡng.</p>
          </div>
        ) : (
          alerts.map((a) => {
            const isCrit = a.severity === 'critical';
            const st = STATUS_BADGES[a.status] || STATUS_BADGES.active;
            return (
              <div
                key={a._id}
                className={`rounded-2xl border bg-white p-4 shadow-xs transition-all ${
                  a.status === 'active'
                    ? isCrit
                      ? 'border-rose-300 bg-rose-50/30'
                      : 'border-amber-300 bg-amber-50/20'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                          isCrit
                            ? 'bg-rose-100 text-rose-800 border-rose-200'
                            : 'bg-amber-100 text-amber-800 border-amber-200'
                        }`}
                      >
                        {isCrit ? '🚨 NGUY HIỂM' : '⚠️ CẢNH BÁO'}
                      </span>
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700">
                        {a.containerCode || a.deviceId}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {TYPE_LABELS[a.type] || a.type}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                      <span className="text-xs text-slate-400">{fmtDate(a.createdAt)}</span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900">{a.title}</h3>
                    <p className="text-sm text-slate-600">{a.message}</p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                      {a.location?.lat && a.location?.lng && (
                        <a
                          href={`https://maps.google.com/?q=${a.location.lat},${a.location.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                        >
                          <MapPin className="size-3.5" />
                          {a.location.lat.toFixed(5)}, {a.location.lng.toFixed(5)}
                        </a>
                      )}
                      {a.acknowledgedBy && (
                        <span>
                          Tiếp nhận: <strong>{a.acknowledgedBy.name}</strong> ({fmtDate(a.acknowledgedAt)})
                        </span>
                      )}
                      {a.resolvedBy && (
                        <span>
                          Hoàn tất: <strong>{a.resolvedBy.name}</strong> ({fmtDate(a.resolvedAt)})
                        </span>
                      )}
                    </div>

                    {a.note && (
                      <div className="mt-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                        📝 Ghi chú xử lý: {a.note}
                      </div>
                    )}
                  </div>

                  {/* Nút thao tác */}
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {a.status === 'active' && (
                      <button
                        onClick={() => openActionModal(a, 'acknowledged')}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Tiếp nhận
                      </button>
                    )}
                    {a.status !== 'resolved' && (
                      <button
                        onClick={() => openActionModal(a, 'resolved')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 shadow-xs"
                      >
                        Đánh dấu đã xử lý
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal cập nhật trạng thái & ghi chú */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleConfirmStatus} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {actionModal.targetStatus === 'resolved' ? 'Xác nhận đã khắc phục sự cố' : 'Tiếp nhận xử lý cảnh báo'}
              </h3>
              <button type="button" onClick={() => setActionModal(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="size-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
              <div className="font-bold text-slate-800">{actionModal.alert.containerCode} — {actionModal.alert.title}</div>
              <div>{actionModal.alert.message}</div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Ghi chú xử lý (tùy chọn)</label>
              <textarea
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Đã liên hệ tài xế dừng xe kiểm tra van an toàn..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActionModal(null)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? 'Đang lưu...' : 'Xác nhận'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AlertsPage;
