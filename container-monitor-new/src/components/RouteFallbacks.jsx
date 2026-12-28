// src/components/RouteFallbacks.jsx
import { useEffect } from "react";
import { Link, Outlet, useRouter } from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { AlertTriangle, RotateCw, ArrowLeft } from "lucide-react";
import { queryClient } from "../lib/queryClient";
import { AuthProvider } from "../contexts/AuthContext";
import { SocketProvider } from "../contexts/SocketContext";

export function RootComponent() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SocketProvider>
          <Outlet />
          <Toaster position="top-right" toastOptions={{ className: "toast-surface" }} />
        </SocketProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export function NotFoundComponent() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-7xl font-extrabold text-slate-200">404</h1>
        <h2 className="mt-3 text-xl font-bold text-slate-900">Trang không tồn tại</h2>
        <p className="mt-2 text-sm text-slate-500">
          Trang bạn đang tìm kiếm không tồn tại hoặc đã được di chuyển.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 shadow-sm"
          >
            <ArrowLeft className="size-4" /> Quay về Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}

export function ErrorComponent({ error, reset }) {
  const router = useRouter();
  useEffect(() => { console.error(error); }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <AlertTriangle className="size-6" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Đã xảy ra lỗi
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {import.meta.env.DEV && error?.message
            ? error.message
            : "Không thể tải trang này. Bạn có thể thử lại hoặc quay về trang chủ."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 shadow-sm"
          >
            <RotateCw className="size-4" /> Thử lại
          </button>
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 shadow-sm"
          >
            Quay về Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
