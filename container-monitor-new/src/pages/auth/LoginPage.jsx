// src/pages/auth/LoginPage.jsx
import { useEffect, useState } from 'react';
import { useNavigate, Link } from '@tanstack/react-router';
import {
  Activity, Compass, ShieldCheck, Truck, Mail, Lock, Eye, EyeOff,
  LogIn, RotateCw, AlertCircle, Thermometer, Flame, Gauge, MapPin, KeyRound, CheckCircle2, X, Sparkles,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import useEscapeKey from '../../hooks/useEscapeKey';
import api, { getErrorMessage } from '../../services/api';
import toast from 'react-hot-toast';

const ROLES = [
  { key: 'Driver', label: 'Tài xế', desc: 'Theo dõi phương tiện & chuyến hàng được phân công', icon: Truck },
  { key: 'Guest', label: 'Khách', desc: 'Xem trực tuyến bản đồ, cảm biến & nhắn tin hỗ trợ (Chỉ đọc)', icon: Compass },
  { key: 'Admin', label: 'Admin', desc: 'Quản trị viên cao nhất — Toàn quyền điều hành hệ thống', icon: ShieldCheck },
];

const inputCls =
  'h-12 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10';
const iconCls = 'pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-400';

const Showcase = () => (
  <section className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
    <style>{`
      @keyframes cm-dash { to { stroke-dashoffset: -24; } }
      @keyframes cm-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
    `}</style>
    <div
      aria-hidden
      className="absolute inset-0 opacity-[0.06]"
      style={{
        backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
        backgroundSize: '48px 48px',
      }}
    />
    <div aria-hidden className="absolute -left-32 -top-32 size-[30rem] rounded-full bg-blue-600/30 blur-3xl" />
    <div aria-hidden className="absolute -bottom-40 -right-24 size-[32rem] rounded-full bg-indigo-600/25 blur-3xl" />

    <div className="relative flex items-center gap-3">
      <div className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-600/40">
        <Activity className="size-5" />
      </div>
      <div className="leading-tight">
        <strong className="block text-sm">Container Monitor</strong>
        <span className="text-xs text-slate-400">Trung tâm vận hành</span>
      </div>
    </div>

    <div className="relative">
      <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300 backdrop-blur">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
        </span>
        Giám sát trực tuyến 24/7
      </span>
      <h1 className="mt-6 max-w-lg text-5xl font-extrabold leading-[1.1] tracking-tight">
        Kiểm soát hành trình.<br />
        <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-cyan-300 bg-clip-text text-transparent">
          Bảo vệ hàng hóa.
        </span>
      </h1>

      {/* Thẻ xe mô phỏng */}
      <div
        className="mt-10 max-w-md rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-md"
        style={{ animation: 'cm-float 6s ease-in-out infinite' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-blue-500/20 text-blue-300"><Truck className="size-5" /></div>
            <div className="leading-tight">
              <strong className="block text-sm">EEE01 · 30A-11536</strong>
              <span className="flex items-center gap-1 text-xs text-slate-400"><MapPin className="size-3" />Hà Nội → Hưng Yên</span>
            </div>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">Đang chạy</span>
        </div>

        <svg viewBox="0 0 320 70" className="mt-4 h-16 w-full" fill="none" aria-hidden>
          <path d="M8 55 C 60 55, 70 15, 120 25 S 200 60, 240 30 S 296 10, 312 14"
            stroke="rgba(148,163,184,.35)" strokeWidth="2" strokeLinecap="round" />
          <path d="M8 55 C 60 55, 70 15, 120 25 S 200 60, 240 30 S 296 10, 312 14"
            stroke="url(#cm-g)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="6 6"
            style={{ animation: 'cm-dash 1.2s linear infinite' }} />
          <defs>
            <linearGradient id="cm-g" x1="0" x2="1">
              <stop offset="0" stopColor="#60a5fa" /><stop offset="1" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
          <circle cx="312" cy="14" r="5" fill="#22d3ee" />
          <circle cx="312" cy="14" r="10" fill="#22d3ee" opacity=".25" className="animate-ping" style={{ transformOrigin: '312px 14px' }} />
        </svg>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            [Thermometer, '28.4°C', 'Nhiệt độ'],
            [Flame, '0.8 ppm', 'Khí gas'],
            [Gauge, '52 km/h', 'Tốc độ'],
          ].map(([Icon, v, l]) => (
            <div key={l} className="rounded-xl bg-white/5 p-3">
              <Icon className="mb-1.5 size-4 text-blue-300" />
              <strong className="block text-sm">{v}</strong>
              <span className="text-[11px] text-slate-400">{l}</span>
            </div>
          ))}
        </div>
      </div>
    </div>

    <p className="relative text-xs text-slate-500">Vị trí · Môi trường · Khí gas · An ninh — trong một màn hình.</p>
  </section>
);

const getInitialLoginRole = () => {
  if (typeof window === 'undefined') return 'Driver';
  const q = new URLSearchParams(window.location.search).get('role');
  return ROLES.some((r) => r.key === q) ? q : 'Driver';
};

const LoginPage = () => {
  const [role, setRole] = useState(getInitialLoginRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  // Quên mật khẩu qua OTP
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetMsg, setResetMsg] = useState({ type: '', text: '' });
  const [resetBusy, setResetBusy] = useState(false);
  const [resetShowPw, setResetShowPw] = useState(false);
  const [resetCountdown, setResetCountdown] = useState(0);

  useEffect(() => {
    if (resetCountdown <= 0) return undefined;
    const t = setTimeout(() => setResetCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resetCountdown]);

  const { login, loginAsGuest, logout } = useAuth();
  const navigate = useNavigate();

  const handleQuickGuest = async () => {
    if (loading || guestLoading) return;
    setError('');
    setGuestLoading(true);
    try {
      await loginAsGuest();
      toast.success('Đã vào chế độ Khách tham quan (Chỉ xem)!');
      navigate({ to: '/dashboard' });
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể khởi tạo phiên Khách lúc này'));
    } finally {
      setGuestLoading(false);
    }
  };

  useEscapeKey(resetOpen, () => setResetOpen(false));

  const openResetModal = () => {
    setResetEmail(email || '');
    setResetOtp('');
    setResetPassword('');
    setResetShowPw(false);
    setResetCountdown(0);
    setResetMsg({ type: '', text: '' });
    setResetStep(1);
    setResetOpen(true);
  };

  const handleRequestResetOtp = async (e) => {
    e?.preventDefault();
    if (resetBusy) return;
    setResetMsg({ type: '', text: '' });
    setResetBusy(true);
    try {
      const clean = resetEmail.trim().toLowerCase();
      const res = await api.post('/auth/forgot-password', { email: clean });
      const devOtp = res.data?.otp ? ` (OTP dev: ${res.data.otp})` : '';
      if (res.data?.otp) setResetOtp(res.data.otp);
      setResetMsg({ type: 'ok', text: `${res.data?.message || 'Đã gửi mã OTP!'}${devOtp}` });
      setResetStep(2);
      setResetCountdown(60);
    } catch (err) {
      setResetMsg({ type: 'err', text: getErrorMessage(err, 'Không gửi được OTP') });
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (resetBusy) return;
    if (resetPassword.length < 8) {
      setResetMsg({ type: 'err', text: 'Mật khẩu mới phải từ 8 ký tự trở lên!' });
      return;
    }
    setResetMsg({ type: '', text: '' });
    setResetBusy(true);
    try {
      const clean = resetEmail.trim().toLowerCase();
      const res = await api.post('/auth/reset-password', {
        email: clean,
        otp: resetOtp.trim(),
        newPassword: resetPassword,
      });
      setEmail(clean);
      setPassword('');
      setResetOpen(false);
      setError('');
      toast.success(res.data?.message || 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.');
    } catch (err) {
      setResetMsg({ type: 'err', text: getErrorMessage(err, 'Đặt lại mật khẩu thất bại') });
    } finally {
      setResetBusy(false);
    }
  };

  const roleIndex = ROLES.findIndex((r) => r.key === role);

  const pickRole = (key) => {
    setRole(key);
    setError('');
    if (key === 'Admin' && !email) setEmail('admin@container.local');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const data = await login(email.trim().toLowerCase(), password);
      // Vai trò thật do server quyết định: chọn sai thì từ chối
      if (data.user.role !== role) {
        const actual = ROLES.find((r) => r.key === data.user.role)?.label || data.user.role;
        logout();
        setError(`Tài khoản này là "${actual}". Hãy chọn đúng vai trò.`);
        return;
      }
      navigate({ to: '/dashboard' });
    } catch (err) {
      setError(
        err.code === 'ECONNABORTED'
          ? 'Quá thời gian kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.'
          : getErrorMessage(err, 'Đăng nhập thất bại'),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1.1fr_1fr]">
      <Showcase />

      <section className="flex min-h-screen items-center justify-center bg-gradient-to-b from-white to-slate-50 p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-600/30">
              <Activity className="size-5" />
            </div>
            <span className="font-semibold text-slate-900">Container Monitor</span>
          </div>

          <h2 className="text-3xl font-bold tracking-tight text-slate-900">Chào mừng trở lại</h2>
          <p className="mb-7 mt-2 text-sm text-slate-500">Đăng nhập để vào trung tâm vận hành</p>

          {error && (
            <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 size-4 shrink-0" /><span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Chọn vai trò — thanh trượt */}
            <div>
              <span className="mb-2 block text-sm font-medium text-slate-700">Vai trò</span>
              <div className="relative grid grid-cols-3 rounded-2xl bg-slate-100 p-1" role="radiogroup" aria-label="Vai trò">
                <span
                  aria-hidden
                  className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-xl bg-white shadow-md shadow-slate-300/50 transition-transform duration-300 ease-out"
                  style={{ transform: `translateX(${roleIndex * 100}%)` }}
                />
                {ROLES.map(({ key, label, icon: Icon }) => {
                  const active = role === key;
                  return (
                    <button
                      key={key} type="button" role="radio" aria-checked={active}
                      onClick={() => pickRole(key)}
                      className={`relative z-10 flex flex-col items-center gap-1 rounded-xl py-2.5 text-xs font-semibold transition-colors ${
                        active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Icon className="size-[18px]" />{label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-400">{ROLES[roleIndex].desc}</p>
            </div>

            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
              <div className="relative">
                <Mail className={iconCls} />
                <input
                  id="login-email" type="email" autoComplete="email" required
                  value={email} onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === 'Admin' ? 'admin@container.local' : 'ten@email.com'}
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">Mật khẩu</label>
                <button
                  type="button"
                  onClick={openResetModal}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Quên mật khẩu?
                </button>
              </div>
              <div className="relative">
                <Lock className={iconCls} />
                <input
                  id="login-password" type={showPw ? 'text' : 'password'} autoComplete="current-password" required maxLength={72}
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu" className={`${inputCls} pr-12`}
                />
                <button
                  type="button" onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit" disabled={loading || guestLoading}
              className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-blue-600/40 active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? <><RotateCw className="size-4 animate-spin" />Đang đăng nhập...</>
                : <><LogIn className="size-4 transition-transform group-hover:translate-x-0.5" />Đăng nhập</>}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Trải nghiệm ngay</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            disabled={loading || guestLoading}
            onClick={handleQuickGuest}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 text-xs font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100/70 disabled:opacity-60"
          >
            {guestLoading ? (
              <><RotateCw className="size-4 animate-spin" />Đang mở chế độ Khách...</>
            ) : (
              <><Sparkles className="size-4 text-blue-600" />Vào xem nhanh với tư cách Khách (Không cần mật khẩu)</>
            )}
          </button>

          <p className="mt-6 text-center text-sm text-slate-500">
            {role === 'Admin' ? (
              'Admin cao nhất dùng tài khoản quản trị hệ thống'
            ) : (
              <>
                Chưa có tài khoản {role === 'Driver' ? 'Tài xế' : 'Khách'}?{' '}
                <Link
                  to="/register"
                  search={{ role }}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Đăng ký ngay
                </Link>
              </>
            )}
          </p>
        </div>
      </section>

      {resetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="size-5 text-blue-600" />
                <h3 className="text-lg font-bold text-slate-900">Quên mật khẩu</h3>
              </div>
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-5" />
              </button>
            </div>

            {resetMsg.text && (
              <div
                className={`mb-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                  resetMsg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-rose-200 bg-rose-50 text-rose-700'
                }`}
              >
                {resetMsg.type === 'ok' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
                <span>{resetMsg.text}</span>
              </div>
            )}

            {resetStep === 1 ? (
              <form onSubmit={handleRequestResetOtp} className="space-y-4">
                <p className="text-xs text-slate-500">
                  Nhập email tài khoản của bạn. Hệ thống sẽ gửi mã OTP có hiệu lực trong 5 phút để đặt lại mật khẩu.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Email *</label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="ten@email.com"
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setResetOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={resetBusy}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {resetBusy ? 'Đang gửi...' : 'Gửi mã OTP'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Mã OTP (8 chữ số) *</label>
                  <input
                    required
                    maxLength={16}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8))}
                    placeholder="Nhập mã OTP từ email"
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-center text-base font-mono font-bold uppercase tracking-[0.25em] outline-none focus:border-blue-500"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Kiểm tra hộp thư (cả mục Spam / Quảng cáo) của <strong className="text-slate-600">{resetEmail.trim().toLowerCase()}</strong>
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Mật khẩu mới (8–72 ký tự) *</label>
                  <div className="relative">
                    <input
                      type={resetShowPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={72}
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder="Tối thiểu 8 ký tự"
                      className="h-11 w-full rounded-xl border border-slate-200 pl-3 pr-10 text-sm outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setResetShowPw((v) => !v)}
                      aria-label={resetShowPw ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {resetShowPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setResetStep(1)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      ← Đổi email
                    </button>
                    <button
                      type="button"
                      disabled={resetBusy || resetCountdown > 0}
                      onClick={() => handleRequestResetOtp()}
                      className="text-xs font-semibold text-blue-600 hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                    >
                      {resetCountdown > 0 ? `Gửi lại (${resetCountdown}s)` : 'Gửi lại OTP'}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={resetBusy || resetOtp.length !== 8}
                    className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    {resetBusy ? 'Đang lưu...' : 'Đổi mật khẩu'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
};

export default LoginPage;