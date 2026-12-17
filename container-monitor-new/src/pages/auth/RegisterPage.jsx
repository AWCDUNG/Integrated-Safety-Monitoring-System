// src/pages/auth/RegisterPage.jsx
// Luồng: Nhập thông tin (tên, email, mật khẩu, vai trò) → Gửi OTP → Xác nhận OTP
// Luồng: Thông tin + vai trò → Gửi OTP → Xác nhận OTP
// Luồng: Thông tin + vai trò → Gửi OTP → Xác nhận OTP
import { useState, useEffect } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  Compass, Truck, Mail, Lock, User, ArrowLeft, ArrowRight, RotateCw, CheckCircle2,
  AlertCircle, Check, Eye, EyeOff, Activity, ShieldCheck, BellRing, MapPinned,
} from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';

// Bảo mật: cho phép tự đăng ký Tài xế (Driver) hoặc Khách (Guest - Chỉ xem); khóa riêng vai trò Admin cao nhất
const REGISTER_ROLES = [
  { key: 'Driver', label: 'Tài xế', desc: 'Theo dõi phương tiện & chuyến hàng được phân công', icon: Truck },
  { key: 'Guest', label: 'Khách (Chỉ xem)', desc: 'Xem trực tuyến bản đồ, cảm biến & nhắn tin hỗ trợ', icon: Compass },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STEPS = ['Thông tin', 'Xác thực OTP'];
const PERKS = [
  [MapPinned, 'Theo dõi vị trí xe theo thời gian thực'],
  [BellRing, 'Nhận cảnh báo khí gas, cháy, va đập tức thì'],
  [ShieldCheck, 'Phân quyền rõ ràng, dữ liệu được bảo vệ'],
];

const inputCls =
  'h-12 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10';
const iconCls = 'pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-400';
const ghostBtn =
  'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

// Độ mạnh mật khẩu: 0–4
const strengthOf = (p) =>
  [p.length >= 8, /[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;
const STRENGTH = [
  { t: 'Rất yếu', c: 'bg-rose-500', x: 'text-rose-600' },
  { t: 'Yếu', c: 'bg-rose-500', x: 'text-rose-600' },
  { t: 'Trung bình', c: 'bg-amber-500', x: 'text-amber-600' },
  { t: 'Khá', c: 'bg-lime-500', x: 'text-lime-600' },
  { t: 'Mạnh', c: 'bg-emerald-500', x: 'text-emerald-600' },
];

const Showcase = () => (
  <section className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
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
      <h1 className="max-w-lg text-5xl font-extrabold leading-[1.1] tracking-tight">
        Bắt đầu giám sát<br />
        <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-cyan-300 bg-clip-text text-transparent">
          chỉ trong 2 bước.
        </span>
      </h1>
      <ul className="mt-10 max-w-md space-y-3">
        {PERKS.map(([Icon, text]) => (
          <li key={text} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-500/20 text-blue-300"><Icon className="size-5" /></span>
            <span className="text-sm text-slate-200">{text}</span>
          </li>
        ))}
      </ul>
    </div>

    <p className="relative text-xs text-slate-500">Mã OTP được gửi qua email để xác minh tài khoản của bạn.</p>
  </section>
);

const getInitialRegisterRole = () => {
  if (typeof window === 'undefined') return 'Driver';
  const q = new URLSearchParams(window.location.search).get('role');
  return q === 'Guest' ? 'Guest' : 'Driver';
};

const RegisterPage = () => {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => ({
    name: '',
    email: '',
    password: '',
    roleName: getInitialRegisterRole(),
  }));
  const [otp, setOtp] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const navigate = useNavigate();

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const cleanEmail = form.email.trim().toLowerCase();
  const role = REGISTER_ROLES.find((r) => r.key === form.roleName) || REGISTER_ROLES[0];
  const roleIndex = REGISTER_ROLES.findIndex((r) => r.key === role.key);
  const strength = strengthOf(form.password);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => navigate({ to: '/login', search: { role: form.roleName } }), 1500);
    return () => clearTimeout(t);
  }, [done, navigate, form.roleName]);

  const validate = () => {
    if (!form.name.trim()) return 'Vui lòng nhập họ tên';
    if (!EMAIL_RE.test(cleanEmail)) return 'Địa chỉ email không hợp lệ';
    if (form.password.length < 8 || form.password.length > 72) return 'Mật khẩu phải từ 8 đến 72 ký tự';
    return '';
  };

  const reset = () => { setError(''); setSuccess(''); };
  const backToStep1 = () => { setStep(1); reset(); };

  const requestOtp = async (e) => {
    e?.preventDefault();
    if (loading) return;
    reset();
    const msg = validate();
    if (msg) return setError(msg);

    setLoading(true);
    try {
      const res = await api.post('/auth/otp', { email: cleanEmail });
      setSuccess(res.data.message || 'Mã OTP đã được gửi đến email của bạn!');
      if (res.data.otp) setOtp(res.data.otp); // chỉ có ở chế độ dev
      setStep(2);
      setCountdown(60);
    } catch (err) {
      setError(
        err.code === 'ECONNABORTED'
          ? 'Máy chủ phản hồi quá lâu. Nếu đã nhận được mã, bấm "Đã có mã OTP" để tiếp tục.'
          : getErrorMessage(err, 'Gửi OTP thất bại. Vui lòng thử lại sau.'),
      );
    } finally {
      setLoading(false);
    }
  };

  const skipToOtp = () => {
    const msg = validate();
    if (msg) return setError(msg);
    reset();
    setStep(2);
  };

  const register = async (e) => {
    e.preventDefault();
    if (loading) return;
    reset();
    if (otp.length !== 8) return setError('Mã OTP gồm 8 ký tự');

    setLoading(true);
    try {
      await api.post('/auth/register', {
        name: form.name.trim(), email: cleanEmail, password: form.password, otp, roleName: form.roleName,
      });
      setSuccess('Đăng ký thành công! Đang chuyển đến trang đăng nhập...');
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Đăng ký thất bại. Vui lòng kiểm tra lại mã OTP.'));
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

          <h2 className="text-3xl font-bold tracking-tight text-slate-900">Tạo tài khoản</h2>
          <p className="mb-6 mt-2 text-sm text-slate-500">Đăng ký để theo dõi xe và nhận cảnh báo</p>

          {/* Tiến trình */}
          <div className="mb-6 flex items-center gap-3">
            {STEPS.map((label, i) => {
              const n = i + 1;
              const isDone = step > n;
              const active = step === n;
              return (
                <div key={label} className="flex flex-1 items-center gap-3 last:flex-none">
                  <div className="flex items-center gap-2">
                    <span className={`grid size-7 place-items-center rounded-full text-xs font-bold transition-colors ${
                      isDone ? 'bg-emerald-500 text-white' : active ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30' : 'bg-slate-200 text-slate-500'
                    }`}>
                      {isDone ? <Check className="size-4" /> : n}
                    </span>
                    <span className={`text-xs font-medium ${active || isDone ? 'text-slate-800' : 'text-slate-400'}`}>{label}</span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div className="h-0.5 flex-1 overflow-hidden rounded bg-slate-200">
                      <div className={`h-full bg-emerald-500 transition-all duration-500 ${isDone ? 'w-full' : 'w-0'}`} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-3 empty:hidden">
            {error && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0" /><span>{error}</span>
              </div>
            )}
            {success && (
              <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" /><span>{success}</span>
              </div>
            )}
          </div>

          {step === 1 ? (
            <form onSubmit={requestOtp} className="mt-5 space-y-5">
              {/* Chọn vai trò đăng ký: Tài xế (Driver) hoặc Khách (Guest) */}
              <div>
                <span className="mb-2 block text-sm font-medium text-slate-700">Đăng ký với vai trò</span>
                <div className="relative grid grid-cols-2 rounded-2xl bg-slate-100 p-1" role="radiogroup" aria-label="Vai trò đăng ký">
                  <span
                    aria-hidden
                    className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/2)] rounded-xl bg-white shadow-md shadow-slate-300/50 transition-transform duration-300 ease-out"
                    style={{ transform: `translateX(${roleIndex * 100}%)` }}
                  />
                  {REGISTER_ROLES.map(({ key, label, icon: Icon }) => {
                    const active = form.roleName === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setForm((f) => ({ ...f, roleName: key }))}
                        className={`relative z-10 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors ${
                          active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        <Icon className="size-4" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-slate-400">{role.desc} · Riêng quyền Admin do hệ thống cấp.</p>
              </div>

              <div>
                <label htmlFor="reg-name" className="mb-1.5 block text-sm font-medium text-slate-700">Họ tên</label>
                <div className="relative">
                  <User className={iconCls} />
                  <input id="reg-name" value={form.name} onChange={set('name')} placeholder="Nguyễn Văn A"
                    maxLength={100} autoComplete="name" required className={inputCls} />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
                <div className="relative">
                  <Mail className={iconCls} />
                  <input id="reg-email" type="email" value={form.email} onChange={set('email')} placeholder="ten@email.com"
                    autoComplete="email" required className={inputCls} />
                </div>
              </div>

              <div>
                <label htmlFor="reg-password" className="mb-1.5 block text-sm font-medium text-slate-700">Mật khẩu</label>
                <div className="relative">
                  <Lock className={iconCls} />
                  <input id="reg-password" type={showPw ? 'text' : 'password'} value={form.password} onChange={set('password')}
                    placeholder="8 – 72 ký tự" maxLength={72} autoComplete="new-password" required className={`${inputCls} pr-12`} />
                  <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {form.password && (
                  <div className="mt-2 flex items-center gap-3">
                    <div className="grid flex-1 grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((n) => (
                        <span key={n} className={`h-1.5 rounded-full transition-colors ${n <= strength ? STRENGTH[strength].c : 'bg-slate-200'}`} />
                      ))}
                    </div>
                    <span className={`w-20 text-right text-xs font-medium ${STRENGTH[strength].x}`}>{STRENGTH[strength].t}</span>
                  </div>
                )}
              </div>

              <button type="submit" disabled={loading}
                className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-blue-600/40 active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60">
                {loading
                  ? <><RotateCw className="size-4 animate-spin" />Đang gửi mã OTP...</>
                  : <>Tiếp tục — Nhận mã OTP<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></>}
              </button>

              <div className="text-center">
                <button type="button" onClick={skipToOtp} className="text-xs font-medium text-blue-600 hover:underline">
                  Đã có mã OTP? Nhập mã →
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={register} className="mt-5 space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 text-xs text-slate-400">
                  <span>Thông tin tài khoản</span>
                  <button type="button" onClick={backToStep1} className="font-medium text-blue-600 hover:underline">Sửa</button>
                </div>
                <dl className="grid grid-cols-[4.5rem_1fr] gap-y-1.5 text-slate-700">
                  <dt className="text-slate-400">Vai trò</dt><dd className="font-semibold">{role.label}</dd>
                  <dt className="text-slate-400">Họ tên</dt><dd className="truncate font-semibold">{form.name}</dd>
                  <dt className="text-slate-400">Email</dt><dd className="truncate font-semibold">{cleanEmail}</dd>
                </dl>
              </div>

              <div>
                <label htmlFor="reg-otp" className="mb-2 block text-sm font-medium text-slate-700">Mã OTP (8 chữ số)</label>
                {/* 8 ô hiển thị + 1 input trong suốt phủ lên (dán mã có khoảng trắng vẫn tự tách gọn) */}
                <div className="relative">
                  <div className="grid grid-cols-8 gap-1.5" aria-hidden>
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i}
                        className={`grid h-12 place-items-center rounded-lg border font-mono text-lg font-bold transition ${
                          i === otp.length
                            ? 'border-blue-500 bg-white ring-4 ring-blue-500/10'
                            : otp[i]
                              ? 'border-slate-300 bg-white text-slate-900'
                              : 'border-slate-200 bg-slate-50'
                        }`}>
                        {otp[i] || ''}
                      </div>
                    ))}
                  </div>
                  <input
                    id="reg-otp" value={otp} maxLength={16} inputMode="numeric" autoFocus required autoComplete="one-time-code"
                    aria-label="Mã OTP 8 chữ số"
                    onChange={(e) => setOtp(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8))}
                    className="absolute inset-0 h-full w-full cursor-text opacity-0"
                  />
                </div>
                <p className="mt-2.5 text-center text-xs text-slate-400">
                  Kiểm tra hộp thư (cả mục Spam / Quảng cáo) của <strong className="text-slate-600">{cleanEmail}</strong>
                </p>
              </div>

              <button type="submit" disabled={loading || otp.length !== 8}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-sm font-semibold text-white shadow-lg shadow-emerald-600/30 transition hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50">
                {loading
                  ? <><RotateCw className="size-4 animate-spin" />Đang tạo tài khoản...</>
                  : <><CheckCircle2 className="size-4" />Xác nhận & hoàn tất</>}
              </button>

              <div className="flex gap-2">
                <button type="button" disabled={loading || countdown > 0} onClick={requestOtp} className={ghostBtn}>
                  {countdown > 0 ? `Gửi lại sau ${countdown}s` : 'Gửi lại mã OTP'}
                </button>
                <button type="button" onClick={backToStep1} className={ghostBtn}>
                  <ArrowLeft className="size-3.5" />Quay lại
                </button>
              </div>
            </form>
          )}

          <p className="mt-8 text-center text-sm text-slate-500">
            Đã có tài khoản? <Link to="/login" className="font-semibold text-blue-600 hover:underline">Đăng nhập</Link>
          </p>
        </div>
      </section>
    </main>
  );
};

export default RegisterPage;
