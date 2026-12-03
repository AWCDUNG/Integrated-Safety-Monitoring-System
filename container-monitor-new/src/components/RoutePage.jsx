import { ClientOnly, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import ScreenState from "@/components/ui/ScreenState";

export function createRoutePage(importer, allowedRoles) {
  const Page = lazy(importer);
  return function RoutePage() {
    const { user, loading } = useAuth();
    const navigate = useNavigate();
    useEffect(() => {
      if (!loading && allowedRoles && !allowedRoles.includes(user?.role)) navigate({ to: "/unauthorized", replace: true });
    }, [loading, navigate, user?.role]);
    if (loading || (allowedRoles && !allowedRoles.includes(user?.role))) return <ScreenState type="loading" title="Đang kiểm tra quyền truy cập" />;
    return <ClientOnly fallback={<ScreenState type="loading" title="Đang tải dữ liệu" />}><Suspense fallback={<ScreenState type="loading" title="Đang tải dữ liệu" />}><Page /></Suspense></ClientOnly>;
  };
}
