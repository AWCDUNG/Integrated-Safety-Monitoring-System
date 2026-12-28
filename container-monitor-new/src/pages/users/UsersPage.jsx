// src/pages/users/UsersPage.jsx
// Quản lý tài khoản Người dùng (Admin only) — Tạo Manager/Driver/Admin, phân quyền, khóa/mở khóa, reset MK
import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import {
  Users, UserPlus, Search, ShieldCheck, KeyRound, Lock, Unlock,
  Pencil, Trash2, X, Eye, EyeOff,
} from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import useEscapeKey from '../../hooks/useEscapeKey';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';

const ROLE_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'Admin', label: 'Admin cao nhất' },
  { key: 'Driver', label: 'Tài xế (Driver)' },
  { key: 'Guest', label: 'Khách (Guest)' },
];

const ROLE_BADGE = {
  Admin: 'bg-purple-50 text-purple-700 border-purple-200',
  Driver: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Guest: 'bg-blue-50 text-blue-700 border-blue-200',
};

const ROLE_NAME_LABEL = {
  Admin: 'Admin cao nhất',
  Driver: 'Tài xế (Driver)',
  Guest: 'Khách (Chỉ xem)',
};

const EMPTY_CREATE = { name: '', email: '', password: '', roleName: 'Driver', isActive: true };

const UsersPage = () => {
  const { user: currentUser } = useAuth();
  const myId = currentUser?.id;

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE);
  const [showCreatePw, setShowCreatePw] = useState(false);

  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', roleName: 'Driver', isActive: true });

  const [pwUser, setPwUser] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  useEscapeKey(Boolean(createOpen || editUser || pwUser || deleteTarget), () => {
    if (deleteTarget) setDeleteTarget(null);
    else if (pwUser) setPwUser(null);
    else if (editUser) setEditUser(null);
    else if (createOpen) setCreateOpen(false);
  });

  const fetchUsers = useCallback(async () => {
    const res = await api.get('/users');
    setUsers(res.data.data || []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.get('/users')
      .then((res) => { if (!cancelled) setUsers(res.data.data || []); })
      .catch((err) => { if (!cancelled) toast.error(getErrorMessage(err, 'Không tải được danh sách người dùng')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const stats = useMemo(() => ({
    total: users.length,
    admins: users.filter((u) => u.roleName === 'Admin').length,
    drivers: users.filter((u) => u.roleName === 'Driver').length,
    guests: users.filter((u) => u.roleName === 'Guest').length,
  }), [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.roleName !== roleFilter) return false;
      if (!q) return true;
      return u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
    });
  }, [users, roleFilter, search]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await api.post('/users', createForm);
      toast.success(res.data.message);
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE);
      await fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Tạo tài khoản thất bại'));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (u) => {
    setEditUser(u);
    setEditForm({ name: u.name || '', roleName: u.roleName || 'Driver', isActive: Boolean(u.isActive) });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editUser || saving) return;
    setSaving(true);
    try {
      const res = await api.patch(`/users/${editUser._id}`, editForm);
      toast.success(res.data.message);
      setEditUser(null);
      await fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Cập nhật tài khoản thất bại'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u) => {
    try {
      const res = await api.patch(`/users/${u._id}`, { isActive: !u.isActive });
      toast.success(res.data.message);
      await fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể thay đổi trạng thái'));
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!pwUser || saving) return;
    setSaving(true);
    try {
      const res = await api.patch(`/users/${pwUser._id}/password`, { password: newPassword });
      toast.success(res.data.message);
      setPwUser(null);
      setNewPassword('');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Đặt lại mật khẩu thất bại'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    try {
      const res = await api.delete(`/users/${deleteTarget._id}`);
      toast.success(res.data.message);
      setDeleteTarget(null);
      await fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Xóa tài khoản thất bại'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-400 animate-pulse">Đang tải danh sách người dùng...</div>;
  }

  const inputCls = 'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20';

  return (
    <div className="space-y-5">
      <PageHeader icon={<Users />} title="Quản lý Người dùng" description="Phân quyền 3 cấp độ: Admin cao nhất · Tài xế (Driver) · Khách (Guest - Chỉ xem)">
        <button
          onClick={() => { setCreateForm(EMPTY_CREATE); setCreateOpen(true); }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <UserPlus className="size-4" /> Thêm tài khoản
        </button>
      </PageHeader>

      {/* Thẻ KPI đồng bộ SummaryCard */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          icon={Users}
          tone="blue"
          label="Tổng tài khoản"
          value={stats.total}
          active={roleFilter === 'all'}
          onClick={() => setRoleFilter('all')}
        />
        <SummaryCard
          icon={ShieldCheck}
          tone="purple"
          label="Admin cao nhất"
          value={stats.admins}
          active={roleFilter === 'Admin'}
          onClick={() => setRoleFilter(roleFilter === 'Admin' ? 'all' : 'Admin')}
        />
        <SummaryCard
          icon={KeyRound}
          tone="emerald"
          label="Tài xế (Driver)"
          value={stats.drivers}
          active={roleFilter === 'Driver'}
          onClick={() => setRoleFilter(roleFilter === 'Driver' ? 'all' : 'Driver')}
        />
        <SummaryCard
          icon={Eye}
          tone="indigo"
          label="Khách (Guest)"
          value={stats.guests}
          active={roleFilter === 'Guest'}
          onClick={() => setRoleFilter(roleFilter === 'Guest' ? 'all' : 'Guest')}
        />
      </div>

      {/* Bộ lọc đồng bộ Segmented Control */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
          {ROLE_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setRoleFilter(t.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                roleFilter === t.key
                  ? 'bg-white text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 sm:w-64">
          <Search className="size-4 text-slate-400 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên, email..."
            className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Bảng tài khoản */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Người dùng</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Vai trò</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Xe được gán</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Trạng thái</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Ngày tạo</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => {
                const isSelf = String(u._id) === String(myId);
                return (
                  <tr key={u._id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-bold text-slate-700">
                          {u.name?.charAt(0)?.toUpperCase() || '?'}
                          {u.isOnline && <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-emerald-500" title="Đang trực tuyến" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                            {u.name}
                            {isSelf && <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">Bạn</span>}
                          </div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE[u.roleName] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                        <ShieldCheck className="size-3" /> {ROLE_NAME_LABEL[u.roleName] || u.roleName}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.assignedContainer ? (
                        <span className="rounded bg-blue-50 px-2 py-0.5 font-mono font-semibold text-blue-700">
                          {u.assignedContainer.code}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={u.isActive ? 'active' : 'inactive'} customLabel={u.isActive ? 'Hoạt động' : 'Đã khóa'} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString('vi-VN') : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => openEdit(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                        >
                          <Pencil className="size-3.5" /> Sửa
                        </button>
                        <button
                          onClick={() => { setPwUser(u); setNewPassword(''); setShowResetPw(false); }}
                          title="Đặt lại mật khẩu"
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                        >
                          <KeyRound className="size-3.5" />
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              onClick={() => toggleActive(u)}
                              title={u.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium ${
                                u.isActive
                                  ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {u.isActive ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
                            </button>
                            <button
                              onClick={() => setDeleteTarget(u)}
                              title="Xóa tài khoản"
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                    Không tìm thấy người dùng phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal tạo user mới */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleCreate} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Tạo tài khoản mới</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="size-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Họ tên *</label>
              <input required maxLength={100} value={createForm.name}
                onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Nguyễn Văn A" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Email *</label>
              <input required type="email" value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="admin@container.local" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Mật khẩu (8–72 ký tự) *</label>
              <div className="relative">
                <input required minLength={8} maxLength={72} type={showCreatePw ? 'text' : 'password'}
                  value={createForm.password} onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="••••••••" className={`${inputCls} pr-10`} />
                <button type="button" onClick={() => setShowCreatePw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
                  {showCreatePw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Vai trò *</label>
              <select value={createForm.roleName} onChange={(e) => setCreateForm((f) => ({ ...f, roleName: e.target.value }))} className={inputCls}>
                <option value="Driver">Tài xế (Driver)</option>
                <option value="Guest">Khách tham quan (Guest - Chỉ xem)</option>
                <option value="Admin">Quản trị viên cao nhất (Admin)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Hủy</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Đang tạo...' : 'Tạo tài khoản'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal sửa user */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleUpdate} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Sửa thông tin tài khoản</h3>
              <button type="button" onClick={() => setEditUser(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="size-5" />
              </button>
            </div>
            <div className="text-xs text-slate-500">{editUser.email}</div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Họ tên *</label>
              <input required maxLength={100} value={editForm.name}
                onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Vai trò</label>
              <select value={editForm.roleName} disabled={String(editUser._id) === String(myId) || editUser.email === 'guest@container.local'}
                onChange={(e) => setEditForm((f) => ({ ...f, roleName: e.target.value }))} className={`${inputCls} disabled:opacity-60`}>
                <option value="Guest">Khách tham quan (Guest - Chỉ xem)</option>
                <option value="Driver">Tài xế (Driver)</option>
                <option value="Admin">Quản trị viên cao nhất (Admin)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={editForm.isActive} disabled={String(editUser._id) === String(myId)}
                onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))} />
              Tài khoản đang hoạt động (bỏ chọn để khóa)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditUser(null)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Hủy</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal đặt lại mật khẩu */}
      {pwUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleResetPassword} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Đặt lại mật khẩu</h3>
            <p className="text-xs text-slate-500">Tài khoản: <strong>{pwUser.name}</strong> ({pwUser.email})</p>
            <div className="relative">
              <input required minLength={8} maxLength={72} type={showResetPw ? 'text' : 'password'}
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu mới (8–72 ký tự)" className={`${inputCls} pr-10`} />
              <button type="button" onClick={() => setShowResetPw((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
                {showResetPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPwUser(null)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Hủy</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal xác nhận xóa */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Xác nhận xóa tài khoản</h3>
            <p className="text-sm text-slate-600">
              Bạn có chắc muốn xóa tài khoản <strong>{deleteTarget.name}</strong> ({deleteTarget.email})? Nếu tài xế đang được gán xe, hệ thống sẽ tự gỡ gán.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Hủy</button>
              <button onClick={handleDelete} disabled={saving} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">
                {saving ? 'Đang xóa...' : 'Xóa tài khoản'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UsersPage;
