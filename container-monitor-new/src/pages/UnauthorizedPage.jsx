// src/pages/UnauthorizedPage.jsx
// Hiển thị khi user cố vào trang không đúng vai trò
import { Link } from '@tanstack/react-router';
import { ShieldAlert, ArrowLeft, Gauge } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const UnauthorizedPage = () => {
  const { user } = useAuth();

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
          <ShieldAlert className="size-7" />
        </div>
        <p className="text-xs font-bold uppercase tracking-widest text-rose-600">Lỗi phân quyền · 403</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Không có quyền truy cập</h1>
        <p className="mt-2 text-sm text-slate-500">
          Tài khoản vai trò{' '}
          <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200">
            {user?.role || 'Khách'}
          </span>{' '}
          của bạn không được phép mở chức năng này.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="size-4" /> Quay lại
          </button>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-sm transition-colors"
          >
            <Gauge className="size-4" /> Về Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
};

export default UnauthorizedPage;
