// src/pages/profile/ProfilePage.jsx
// Trang hồ sơ cá nhân + Đổi mật khẩu — gọi GET /api/auth/me & PATCH /api/auth/change-password
import { useState, useEffect } from 'react';
import api, { getErrorMessage } from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import { User, Lock, Eye, EyeOff, KeyRound, Truck, Compass } from 'lucide-react';
import toast from 'react-hot-toast';

const ROLE_DISPLAY = {
  Admin: 'Admin cao nhất',
  Driver: 'Tài xế (Driver)',
  Guest: 'Khách (Chỉ xem)',
};

const ProfilePage = () => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form đổi mật khẩu
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.get('/auth/me')
      .then((res) => { if (!cancelled) setProfile(res.data.data); })
      .catch((err) => { if (!cancelled) setError(getErrorMessage(err, 'Lỗi khi lấy thông tin')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword) return toast.error('Vui lòng nhập mật khẩu hiện tại!');
    if (newPassword.length < 8) return toast.error('Mật khẩu mới phải từ 8 đến 72 ký tự!');
    if (newPassword !== confirmPassword) return toast.error('Mật khẩu xác nhận không khớp!');

    setSavingPw(true);
    try {
      const res = await api.patch('/auth/change-password', { currentPassword, newPassword });
      toast.success(res.data?.message || 'Đã đổi mật khẩu thành công!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Đổi mật khẩu thất bại'));
    } finally {
      setSavingPw(false);
    }
  };

  if (loading) {
    return <div className="text-slate-400 animate-pulse p-8 text-center">Đang tải...</div>;
  }

  if (error) {
    return <div className="text-rose-600 p-8 text-center">{error}</div>;
  }

  return (
    <div className="space-y-5">
      <PageHeader icon={<User />} title="Hồ sơ cá nhân" description="Thông tin tài khoản, phương tiện phụ trách và bảo mật mật khẩu" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Card Thông tin cá nhân */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="h-1 w-full bg-blue-600" />
          <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center gap-4">
            <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-blue-600/10 text-blue-600 dark:text-blue-400 ring-1 ring-inset ring-blue-500/20 text-xl font-bold">
              {profile?.name?.charAt(0)?.toUpperCase() || '?'}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 truncate">{profile?.name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 dark:text-blue-300 border border-blue-200/80">
                  <span className="size-1.5 rounded-full bg-blue-500" />
                  {ROLE_DISPLAY[profile?.role] || profile?.role}
                </span>
                <StatusBadge value={profile?.isActive ? 'active' : 'inactive'} />
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-3.5">
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <span className="text-xs font-medium text-slate-500">Email đăng nhập</span>
              <span className="font-mono text-xs font-semibold text-slate-800">{profile?.email}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <span className="text-xs font-medium text-slate-500">Vai trò hệ thống</span>
              <span className="text-xs font-semibold text-slate-800">{ROLE_DISPLAY[profile?.role] || profile?.role}</span>
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="text-xs font-medium text-slate-500">Ngày khởi tạo</span>
              <span className="font-mono text-xs font-semibold text-slate-800">
                {profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString('vi-VN') : '—'}
              </span>
            </div>

            {profile?.role === 'Driver' && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-700">
                  <Truck className="size-4" /> Hồ sơ tài xế & phương tiện
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Container phụ trách</span>
                  <span className="font-semibold text-slate-800">
                    {profile.assignedContainer
                      ? `${profile.assignedContainer.code} (${profile.assignedContainer.deviceId})`
                      : 'Chưa phân công'}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Số điện thoại</span>
                  <span className="font-medium text-slate-800">{profile.driverProfile?.phone || '—'}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">GPLX</span>
                  <span className="font-medium text-slate-800">
                    {profile.driverProfile?.licenseNumber
                      ? `${profile.driverProfile.licenseNumber} (${profile.driverProfile.licenseClass || 'FC'})`
                      : '—'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Card Đổi mật khẩu (Ẩn form trên tài khoản Khách dùng chung guest@container.local) */}
        {profile?.isDemoGuest || profile?.email === 'guest@container.local' ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col justify-center">
            <div className="grid size-12 place-items-center rounded-2xl bg-blue-50 text-blue-600 mb-4">
              <Compass className="size-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">Phiên Khách Trải Nghiệm Nhanh</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Bạn đang sử dụng tài khoản <strong>Khách dùng thử công cộng (Chỉ xem)</strong> để tham quan hệ thống trực tiếp mà không cần mật khẩu.
            </p>
            <p className="mt-3 text-xs text-slate-500">
              Nếu bạn muốn có mật khẩu cá nhân hoặc cần Quản trị viên nâng quyền thành <strong>Tài xế (Driver)</strong>, vui lòng Đăng xuất và tạo tài khoản bằng Email riêng tại trang Đăng ký.
            </p>
          </div>
        ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="grid size-10 place-items-center rounded-xl bg-blue-50 text-blue-600">
                <KeyRound className="size-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Đổi mật khẩu</h2>
                <p className="text-xs text-slate-500">Khuyến nghị dùng mật khẩu tối thiểu 8 ký tự</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPw((s) => !s)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>

          <form onSubmit={handleChangePassword} className="p-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Mật khẩu hiện tại</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Nhập mật khẩu đang dùng"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Mật khẩu mới (8–72 ký tự)</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={72}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Xác nhận mật khẩu mới</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={72}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPw}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 shadow-sm disabled:opacity-50"
            >
              {savingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
            </button>
          </form>
        </div>
        )}
      </div>
    </div>
  );
};

export default ProfilePage;
