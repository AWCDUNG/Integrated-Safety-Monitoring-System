// src/pages/containers/ContainersPage.jsx
// Quản lý Xe chở hàng — Admin/Manager xem & lọc danh sách, Admin thêm/sửa/xóa & gán/gỡ tài xế
import { useState, useEffect, useCallback, useMemo } from 'react';
import api, { getErrorMessage } from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';
import DataTable from '../../components/ui/DataTable';
import { Package, Plus, Pencil, Trash2, Search, UserPlus, UserMinus, X, CheckCircle2, Wrench, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { invalidateContainersCache } from '../../hooks/useSensorData';
import useEscapeKey from '../../hooks/useEscapeKey';
import toast from 'react-hot-toast';

const EMPTY_FORM = { code: '', name: '', deviceId: '', licensePlate: '', trackingNumber: '', status: 'active' };
const STATUS_FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'active', label: 'Hoạt động' },
  { key: 'maintenance', label: 'Bảo trì' },
  { key: 'inactive', label: 'Ngưng' },
];

const ContainersPage = () => {
  const { isAdmin } = useAuth();
  const admin = isAdmin();

  const [containers, setContainers] = useState([]);
  const [unassignedDrivers, setUnassignedDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modal gán tài xế
  const [assigningId, setAssigningId] = useState(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');

  // Modal tạo / sửa container
  const [formModal, setFormModal] = useState(null); // null | { mode: 'create' | 'edit', id?: string }
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Modal xác nhận gỡ tài xế / xóa container
  const [confirmModal, setConfirmModal] = useState(null); // null | { type: 'unassign' | 'delete', container }

  useEscapeKey(Boolean(confirmModal || formModal || assigningId), () => {
    if (confirmModal) setConfirmModal(null);
    else if (formModal) setFormModal(null);
    else if (assigningId) setAssigningId(null);
  });

  const refreshList = useCallback(async () => {
    const res = await api.get('/containers');
    setContainers(res.data.data || []);
    if (admin) {
      const driversRes = await api.get('/containers/unassigned-drivers');
      setUnassignedDrivers(driversRes.data.data || []);
    }
  }, [admin]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get('/containers'),
      admin ? api.get('/containers/unassigned-drivers') : Promise.resolve({ data: { data: [] } }),
    ])
      .then(([cRes, dRes]) => {
        if (cancelled) return;
        setContainers(cRes.data.data || []);
        setUnassignedDrivers(dRes.data.data || []);
      })
      .catch((error) => {
        if (!cancelled) toast.error(getErrorMessage(error, 'Lỗi khi tải danh sách xe'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [admin]);

  const counts = useMemo(() => ({
    all: containers.length,
    active: containers.filter((c) => c.status === 'active').length,
    maintenance: containers.filter((c) => c.status === 'maintenance').length,
    inactive: containers.filter((c) => c.status === 'inactive').length,
    assigned: containers.filter((c) => Boolean(c.assignedDriver)).length,
  }), [containers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return containers.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.code?.toLowerCase().includes(q) ||
        c.name?.toLowerCase().includes(q) ||
        c.deviceId?.toLowerCase().includes(q) ||
        c.licensePlate?.toLowerCase().includes(q) ||
        c.assignedDriver?.name?.toLowerCase().includes(q)
      );
    });
  }, [containers, search, statusFilter]);

  const openCreateModal = useCallback(() => {
    setForm(EMPTY_FORM);
    setFormModal({ mode: 'create' });
  }, []);

  const openEditModal = useCallback((c) => {
    setForm({
      code: c.code || '',
      name: c.name || '',
      deviceId: c.deviceId || '',
      licensePlate: c.licensePlate || '',
      trackingNumber: c.trackingNumber || '',
      status: c.status || 'active',
    });
    setFormModal({ mode: 'edit', id: c._id });
  }, []);

  const tableColumns = useMemo(() => {
    const cols = [
      {
        accessorKey: 'code',
        header: 'Mã xe',
        cell: ({ row }) => (
          <span className="text-sm text-blue-700 font-semibold">{row.original.code}</span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Tên',
        cell: ({ row }) => (
          <span className="text-sm text-slate-700">{row.original.name || '—'}</span>
        ),
      },
      {
        accessorKey: 'deviceId',
        header: 'Device ID',
        cell: ({ row }) => (
          <span className="text-xs text-slate-500 font-mono">{row.original.deviceId}</span>
        ),
      },
      {
        accessorKey: 'licensePlate',
        header: 'Biển số',
        cell: ({ row }) => (
          <span className="text-sm text-amber-600 font-medium">{row.original.licensePlate || '—'}</span>
        ),
      },
      {
        id: 'driverName',
        accessorFn: (row) => row.assignedDriver?.name || '',
        header: 'Tài xế',
        cell: ({ row }) => {
          const d = row.original.assignedDriver;
          return d ? (
            <div>
              <div className="text-sm text-slate-800 font-medium">{d.name}</div>
              <div className="text-xs text-slate-400">{d.email}</div>
            </div>
          ) : (
            <span className="text-sm text-slate-400 italic">Chưa gán</span>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => <StatusBadge value={row.original.status} />,
      },
    ];

    if (admin) {
      cols.push({
        id: 'actions',
        header: 'Thao tác',
        enableSorting: false,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {c.assignedDriver ? (
                <button
                  onClick={() => setConfirmModal({ type: 'unassign', container: c })}
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors font-medium cursor-pointer"
                >
                  <UserMinus className="size-3.5" /> Gỡ tài xế
                </button>
              ) : (
                <button
                  onClick={() => { setAssigningId(c._id); setSelectedDriverId(''); }}
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors font-medium cursor-pointer"
                >
                  <UserPlus className="size-3.5" /> Gán tài xế
                </button>
              )}
              <button
                onClick={() => openEditModal(c)}
                title="Chỉnh sửa thông tin"
                className="inline-flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors font-medium cursor-pointer"
              >
                <Pencil className="size-3.5" /> Sửa
              </button>
              <button
                onClick={() => setConfirmModal({ type: 'delete', container: c })}
                title="Xóa container"
                className="inline-flex items-center gap-1 text-xs px-2 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors font-medium cursor-pointer"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          );
        },
      });
    }

    return cols;
  }, [admin, openEditModal]);

  const handleSaveContainer = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      if (formModal.mode === 'create') {
        const res = await api.post('/containers', form);
        toast.success(res.data.message);
      } else {
        const res = await api.patch(`/containers/${formModal.id}`, form);
        toast.success(res.data.message);
      }
      invalidateContainersCache();
      setFormModal(null);
      await refreshList();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Lưu container thất bại'));
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async (containerId) => {
    if (!selectedDriverId) {
      toast.error('Vui lòng chọn tài xế!');
      return;
    }
    try {
      const res = await api.patch(`/containers/${containerId}/assign-driver`, { driverId: selectedDriverId });
      toast.success(res.data.message);
      invalidateContainersCache();
      setAssigningId(null);
      setSelectedDriverId('');
      await refreshList();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Gán tài xế thất bại'));
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmModal || saving) return;
    const { type, container } = confirmModal;
    setSaving(true);
    try {
      const res =
        type === 'unassign'
          ? await api.patch(`/containers/${container._id}/unassign-driver`)
          : await api.delete(`/containers/${container._id}`);
      toast.success(res.data.message);
      invalidateContainersCache();
      setConfirmModal(null);
      await refreshList();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Thao tác thất bại'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-slate-400 animate-pulse p-8 text-center">Đang tải...</div>;
  }

  const inputCls = 'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20';

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Package />}
        title="Quản lý Xe chở hàng"
        description={`Đội xe ${containers.length} container vận chuyển hàng hóa đặc biệt`}
      >
        {admin && (
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="size-4" /> Thêm Container
          </button>
        )}
      </PageHeader>

      {/* Thẻ tổng quan đội xe */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          icon={Package}
          tone="blue"
          label="Tổng số Container"
          value={counts.all}
          unit="xe"
          active={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
        />
        <SummaryCard
          icon={CheckCircle2}
          tone="emerald"
          label="Đang hoạt động"
          value={counts.active}
          unit="xe"
          active={statusFilter === 'active'}
          onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
        />
        <SummaryCard
          icon={Wrench}
          tone="amber"
          label="Đang bảo trì"
          value={counts.maintenance}
          unit="xe"
          active={statusFilter === 'maintenance'}
          onClick={() => setStatusFilter(statusFilter === 'maintenance' ? 'all' : 'maintenance')}
        />
        <SummaryCard
          icon={Users}
          tone="indigo"
          label="Đã gán tài xế"
          value={counts.assigned}
          unit={`/ ${counts.all}`}
          subtitle={`${counts.all - counts.assigned} xe chưa có tài xế`}
        />
      </div>

      {/* Thanh tìm kiếm & lọc trạng thái đồng bộ */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setStatusFilter(f.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === f.key
                  ? 'bg-white text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label} ({counts[f.key]})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 sm:w-64">
          <Search className="size-4 text-slate-400 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã xe, biển số, tài xế..."
            className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
          />
          {search && (
            <button onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-600">
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Bảng danh sách (TanStack Table v9: sắp xếp cột & phân trang) */}
      <DataTable
        data={filtered}
        columns={tableColumns}
        defaultSorting={[{ id: 'code', desc: false }]}
        defaultPageSize={10}
        getRowId={(row) => row._id}
        emptyText="Không tìm thấy container nào phù hợp."
      />

      {/* Modal gán tài xế */}
      {assigningId && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900 mb-2">Gán tài xế vào xe</h3>
            <p className="text-sm text-slate-500 mb-3">
              Xe: <span className="text-blue-700 font-semibold">{containers.find(c => c._id === assigningId)?.code}</span>
              {' '}— <span className="text-amber-600 font-medium">{containers.find(c => c._id === assigningId)?.licensePlate || 'Chưa có biển số'}</span>
            </p>

            {unassignedDrivers.length === 0 ? (
              <p className="text-amber-600 text-sm my-4">Không còn tài xế nào chưa được gán!</p>
            ) : (
              <div className="my-4">
                <label className="block text-sm text-slate-600 font-medium mb-1">Chọn tài xế</label>
                <select value={selectedDriverId} onChange={(e) => setSelectedDriverId(e.target.value)} className={inputCls}>
                  <option value="">-- Chọn tài xế --</option>
                  {unassignedDrivers.map((d) => (
                    <option key={d._id} value={d._id}>{d.name} ({d.email})</option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setAssigningId(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">
                Hủy
              </button>
              <button
                onClick={() => handleAssign(assigningId)}
                disabled={!selectedDriverId}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-semibold shadow-sm"
              >
                Xác nhận gán
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal tạo / sửa container */}
      {formModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form onSubmit={handleSaveContainer} className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-lg shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {formModal.mode === 'create' ? 'Thêm Container mới' : 'Chỉnh sửa Container'}
              </h3>
              <button type="button" onClick={() => setFormModal(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="size-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mã xe (Code) *</label>
                <input required maxLength={32} value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="VD: EEE07" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Device ID (ESP32) *</label>
                <input required maxLength={64} value={form.deviceId}
                  onChange={(e) => setForm((f) => ({ ...f, deviceId: e.target.value }))}
                  placeholder="VD: EEE07" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tên mô tả</label>
                <input maxLength={120} value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="VD: Xe chở hàng #7" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Biển số xe</label>
                <input maxLength={32} value={form.licensePlate}
                  onChange={(e) => setForm((f) => ({ ...f, licensePlate: e.target.value }))}
                  placeholder="VD: 51C-999.99" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mã theo dõi</label>
                <input maxLength={64} value={form.trackingNumber}
                  onChange={(e) => setForm((f) => ({ ...f, trackingNumber: e.target.value }))}
                  placeholder="VD: 888888" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Trạng thái</label>
                <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className={inputCls}>
                  <option value="active">Hoạt động (Active)</option>
                  <option value="maintenance">Bảo trì (Maintenance)</option>
                  <option value="inactive">Ngưng (Inactive)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFormModal(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">
                Hủy
              </button>
              <button type="submit" disabled={saving}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-semibold shadow-sm">
                {saving ? 'Đang lưu...' : formModal.mode === 'create' ? 'Tạo Container' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal xác nhận gỡ tài xế / xóa */}
      {confirmModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              {confirmModal.type === 'unassign' ? 'Xác nhận gỡ tài xế' : 'Xác nhận xóa Container'}
            </h3>
            <p className="text-sm text-slate-600">
              {confirmModal.type === 'unassign'
                ? `Bạn có chắc muốn gỡ tài xế khỏi xe "${confirmModal.container.code}"?`
                : `Thao tác này sẽ xóa vĩnh viễn xe "${confirmModal.container.code}" (${confirmModal.container.deviceId}).`}
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmModal(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">
                Hủy
              </button>
              <button onClick={handleConfirmAction} disabled={saving}
                className={`px-4 py-2 text-sm text-white rounded-lg disabled:opacity-50 font-semibold shadow-sm ${
                  confirmModal.type === 'delete' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700'
                }`}>
                {saving ? 'Đang xử lý...' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ContainersPage;
