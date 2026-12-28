import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Bell,
  BookOpen,
  Boxes,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  FileBarChart,
  Gauge,
  LocateFixed,
  LogOut,
  Menu,
  MessageCircle,
  Search,
  Settings,
  ShieldCheck,
  Truck,
  UserRound,
  UsersRound,
  Vibrate,
  X,
  Flame,
  Calendar,
  Wrench,
  Sun,
  Moon,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";
import useEscapeKey from "@/hooks/useEscapeKey";
import api from "@/services/api";
import Button from "@/components/ui/Button";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import ScreenState from "@/components/ui/ScreenState";
import CommandPalette from "@/components/layout/CommandPalette";

const ALL_ROLES = ["Admin", "Driver", "Guest"];
const ADMIN_ONLY = ["Admin"];

const ROLE_LABEL = {
  Admin: "Admin cao nhất",
  Driver: "Tài xế",
  Guest: "Khách (Chỉ xem)",
};

const items = [
  { to: "/dashboard", label: "Tổng quan", icon: Gauge, roles: ALL_ROLES, section: "Điều hành" },
  { to: "/profile", label: "Hồ sơ", icon: UserRound, roles: ALL_ROLES, section: "Tài khoản" },
  { to: "/messages", label: "Tin nhắn", icon: MessageCircle, roles: ALL_ROLES, section: "Liên lạc" },
  { group: "GIÁM SÁT", roles: ALL_ROLES },
  { to: "/environment", label: "Môi trường", icon: CloudSun, roles: ALL_ROLES, section: "Giám sát" },
  { to: "/gas-monitor", label: "Khí gas", icon: Flame, roles: ALL_ROLES, section: "Giám sát" },
  { to: "/security", label: "An ninh", icon: ShieldCheck, roles: ALL_ROLES, section: "Giám sát" },
  { to: "/motion", label: "Chuyển động", icon: Vibrate, roles: ALL_ROLES, section: "Giám sát" },
  { to: "/gps-tracking", label: "Theo dõi GPS", icon: LocateFixed, roles: ALL_ROLES, section: "Giám sát" },
  { group: "QUẢN TRỊ VẬN HÀNH", roles: ADMIN_ONLY },
  { to: "/alerts", label: "Cảnh báo", icon: Bell, roles: ADMIN_ONLY, section: "Quản trị" },
  { to: "/containers", label: "Container", icon: Boxes, roles: ADMIN_ONLY, section: "Quản trị" },
  { to: "/drivers", label: "Tài xế", icon: Truck, roles: ADMIN_ONLY, section: "Quản trị" },
  { to: "/reports", label: "Báo cáo", icon: FileBarChart, roles: ADMIN_ONLY, section: "Quản trị" },
  { to: "/schedule", label: "Lịch trình", icon: Calendar, roles: ADMIN_ONLY, section: "Quản trị" },
  { to: "/maintenance", label: "Bảo trì", icon: Wrench, roles: ADMIN_ONLY, section: "Quản trị" },
  { group: "HỆ THỐNG", roles: ADMIN_ONLY },
  { to: "/users", label: "Người dùng", icon: UsersRound, roles: ADMIN_ONLY, section: "Hệ thống" },
  { to: "/settings", label: "Cài đặt", icon: Settings, roles: ALL_ROLES, section: "Hệ thống" },
];

// Khớp /containers và /containers/abc, không khớp /containers-x
const matches = (path, to) => path === to || path.startsWith(`${to}/`);

export default function AppShell() {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => window.localStorage.getItem("sidebar-collapsed") === "true");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [unreadMsg, setUnreadMsg] = useState(0);
  const [activeAlerts, setActiveAlerts] = useState(0);
  const [theme, setTheme] = useState(() => window.localStorage.getItem("theme") || "light");
  const { socket, connected } = useSocket();
  const mainScrollRef = useRef(null);

  useEscapeKey(mobileOpen, () => setMobileOpen(false));

  // Phím tắt toàn cục Ctrl+K / Cmd+K mở Command Palette
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setMobileOpen(false), 0);
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
    return () => clearTimeout(id);
  }, [location.pathname]);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate({ to: "/login", replace: true });
  }, [isAuthenticated, loading, navigate]);

  // Chặn truy cập trực tiếp URL không đủ quyền (không chỉ ẩn menu)
  const route = useMemo(
    () => items.find((i) => i.to && matches(location.pathname, i.to)),
    [location.pathname],
  );
  const forbidden = Boolean(user && route && !route.roles.includes(user.role));
  useEffect(() => {
    if (forbidden) navigate({ to: "/unauthorized", replace: true });
  }, [forbidden, navigate]);

  // Badge tin nhắn chưa đọc
  const refreshUnread = useCallback(() => {
    api.get("/chat/unread").then((res) => setUnreadMsg(res.data?.unread || 0)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      Promise.resolve().then(() => setUnreadMsg(0));
      return;
    }
    refreshUnread();
    if (!socket) return;
    let timer;
    const debounced = () => { clearTimeout(timer); timer = setTimeout(refreshUnread, 300); };
    socket.on("chat:newMessage", debounced);
    socket.on("chat:unreadUpdate", debounced);
    return () => {
      clearTimeout(timer);
      socket.off("chat:newMessage", debounced);
      socket.off("chat:unreadUpdate", debounced);
    };
  }, [isAuthenticated, socket, refreshUnread]);

  // Badge cảnh báo chưa xử lý (dành cho Admin)
  const isAdminRole = user?.role === "Admin";
  const refreshAlerts = useCallback(() => {
    if (!isAdminRole) return;
    api.get("/alerts/summary").then((res) => setActiveAlerts(res.data?.data?.active || 0)).catch(() => {});
  }, [isAdminRole]);

  useEffect(() => {
    if (!isAuthenticated || !isAdminRole) {
      Promise.resolve().then(() => setActiveAlerts(0));
      return;
    }
    refreshAlerts();
    if (!socket) return;
    let timer;
    const debounced = () => { clearTimeout(timer); timer = setTimeout(refreshAlerts, 300); };
    socket.on("alert:new", debounced);
    socket.on("alert:updated", debounced);
    return () => {
      clearTimeout(timer);
      socket.off("alert:new", debounced);
      socket.off("alert:updated", debounced);
    };
  }, [isAuthenticated, isAdminRole, socket, refreshAlerts]);

  const visible = useMemo(() => items.filter((item) => item.roles.includes(user?.role)), [user?.role]);
  const current = route?.label || "Container Monitor";
  const currentSection = route?.section || "Trung tâm vận hành";
  const toggle = () => setCollapsed((value) => {
    window.localStorage.setItem("sidebar-collapsed", String(!value));
    return !value;
  });
  const signOut = () => logout();

  if (loading || !isAuthenticated || forbidden) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <ScreenState type="loading" title="Đang kiểm tra phiên đăng nhập" />
      </main>
    );
  }

  const nav = (
    <aside
      className={`flex h-full flex-col overflow-hidden border-r border-white/[0.06] bg-slate-950 text-slate-300 transition-[width] duration-200 ${
        collapsed ? "lg:w-[74px]" : "lg:w-64"
      }`}
    >
      {/* Logo thương hiệu */}
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/[0.06] px-4">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-600/90 text-white ring-1 ring-blue-400/30 shadow-xs">
          <Activity className="size-4.5" />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <strong className="block truncate text-[13.5px] font-bold text-white tracking-tight">
              Container Monitor
            </strong>
            <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className={`size-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-amber-400"}`} />
              {connected ? "Hệ thống trực tuyến" : "Đang đồng bộ"}
            </span>
          </div>
        )}
        <Button
          variant="ghost"
          className="ml-auto size-9 px-0 lg:hidden text-slate-400 hover:text-white hover:bg-white/10"
          onClick={() => setMobileOpen(false)}
          aria-label="Đóng menu"
        >
          <X className="size-5" />
        </Button>
      </div>

      {/* Cây điều hướng chính */}
      <nav className="flex-1 min-h-0 space-y-0.5 overflow-y-auto scrollbar-thin px-2.5 py-3" aria-label="Điều hướng chính">
        {visible.map((item, index) =>
          item.group ? (
            !collapsed ? (
              <p
                key={`${item.group}-${index}`}
                className="px-3 pb-1 pt-4 text-[10px] font-bold tracking-[0.12em] text-slate-500 uppercase"
              >
                {item.group}
              </p>
            ) : (
              <div key={`${item.group}-${index}`} className="mx-3 my-2.5 h-px bg-white/[0.07]" />
            )
          ) : (
            <Link
              key={item.to}
              to={item.to}
              title={collapsed ? item.label : undefined}
              className="group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium text-slate-400 transition-all hover:bg-white/[0.06] hover:text-slate-100"
              activeProps={{
                className:
                  "!bg-blue-500/15 !text-white !font-semibold ring-1 ring-inset ring-blue-400/25 before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-full before:bg-blue-400 [&>div>svg]:text-blue-400",
              }}
            >
              <div className="relative">
                <item.icon className="size-[18px] shrink-0 transition-colors group-hover:text-slate-200" aria-hidden="true" />
                {item.to === "/messages" && unreadMsg > 0 && collapsed && (
                  <span className="absolute -top-1 -right-1 size-2 rounded-full bg-blue-400 ring-2 ring-slate-950" />
                )}
                {item.to === "/alerts" && activeAlerts > 0 && collapsed && (
                  <span className="absolute -top-1 -right-1 size-2 rounded-full bg-rose-500 ring-2 ring-slate-950" />
                )}
              </div>
              {!collapsed && (
                <>
                  <span className="truncate">{item.label}</span>
                  {item.to === "/messages" && unreadMsg > 0 && (
                    <span className="ml-auto rounded-full bg-blue-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {unreadMsg > 9 ? "9+" : unreadMsg}
                    </span>
                  )}
                  {item.to === "/alerts" && activeAlerts > 0 && (
                    <span className="ml-auto rounded-full bg-rose-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {activeAlerts > 99 ? "99+" : activeAlerts}
                    </span>
                  )}
                </>
              )}
            </Link>
          ),
        )}

        {/* Lối tắt Tài liệu OpenAPI dành riêng cho Admin */}
        {isAdminRole && (
          <a
            href="/api/docs"
            target="_blank"
            rel="noopener noreferrer"
            title={collapsed ? "Tài liệu API (OpenAPI 3.1)" : undefined}
            className="group flex h-10 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium text-slate-400 transition-all hover:bg-white/[0.06] hover:text-slate-100"
          >
            <BookOpen className="size-[18px] shrink-0 text-slate-500 transition-colors group-hover:text-slate-200" />
            {!collapsed && <span className="truncate">Tài liệu API</span>}
          </a>
        )}
      </nav>

      {/* Chân Sidebar: Hồ sơ nhanh + Thu gọn */}
      <div className="border-t border-white/[0.06] p-2.5 space-y-1">
        {!collapsed && (
          <Link
            to="/profile"
            className="flex items-center gap-2.5 rounded-xl p-2 hover:bg-white/[0.06] transition-colors"
          >
            <div className="grid size-8.5 shrink-0 place-items-center rounded-lg bg-blue-600/20 text-xs font-bold text-blue-300 ring-1 ring-inset ring-blue-400/25">
              {user?.name?.charAt(0)?.toUpperCase() || "?"}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-slate-100">{user?.name}</div>
              <div className="truncate text-[11px] text-slate-400">{ROLE_LABEL[user?.role] || user?.role}</div>
            </div>
          </Link>
        )}
        <div className="hidden lg:block">
          <button
            type="button"
            className="w-full flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-medium text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 transition-colors cursor-pointer"
            onClick={toggle}
            aria-label={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
          >
            {collapsed ? (
              <ChevronRight className="size-4" />
            ) : (
              <>
                <ChevronLeft className="size-4" />
                <span>Thu gọn thanh bên</span>
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="app-canvas flex min-h-screen lg:h-screen lg:overflow-hidden print:h-auto print:overflow-visible bg-[var(--background)] antialiased font-sans text-slate-900">
      <div className="hidden lg:block lg:h-full lg:shrink-0 no-print">{nav}</div>
      {mobileOpen && (
        <>
          <button
            className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden no-print"
            onClick={() => setMobileOpen(false)}
            aria-label="Đóng menu"
          />
          <div className="fixed inset-y-0 left-0 z-50 w-72 lg:hidden no-print">{nav}</div>
        </>
      )}

      <div className="min-w-0 flex-1 flex flex-col lg:h-full lg:overflow-hidden print:h-auto print:overflow-visible">
        {/* Topbar tinh gọn: Breadcrumb + Ô tìm kiếm nhanh Ctrl+K + Trạng thái + User */}
        <header className="no-print sticky top-0 lg:static shrink-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <Button
            variant="ghost"
            className="size-9 px-0 lg:hidden text-slate-600"
            onClick={() => setMobileOpen(true)}
            aria-label="Mở menu"
          >
            <Menu className="size-5" />
          </Button>

          <div className="min-w-0 flex items-center gap-2">
            <span className="hidden md:inline text-xs font-medium text-slate-400">{currentSection}</span>
            <span className="hidden md:inline text-slate-300">/</span>
            <h1 className="truncate text-[15px] sm:text-base font-bold text-slate-900 tracking-tight">
              {current}
            </h1>
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
            {/* Nút mở Command Palette (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              title="Tìm nhanh xe hoặc chuyển trang (Ctrl+K)"
            >
              <Search className="size-3.5 text-slate-400" />
              <span className="hidden sm:inline">Tìm nhanh...</span>
              <kbd className="hidden md:inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-400">
                Ctrl K
              </kbd>
            </button>

            {/* Trạng thái Socket.IO */}
            <div
              title={connected ? "Kết nối WebSocket real-time ổn định" : "Đang mất kết nối / thử kết nối lại real-time"}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                connected
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-700 dark:text-amber-300"
              }`}
            >
              <span className={`size-1.5 rounded-full ${connected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
              <span>{connected ? "Trực tuyến" : "Đang kết nối"}</span>
            </div>

            {/* Đổi Sáng / Tối */}
            <Button
              variant="ghost"
              className="size-9 px-0 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              title={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            >
              {theme === "dark" ? <Sun className="size-4 text-amber-400" /> : <Moon className="size-4 text-slate-500" />}
            </Button>

            {/* Ngăn cách nhẹ + Tài khoản */}
            <div className="hidden sm:block h-5 w-px bg-slate-200" />
            <Link
              to="/profile"
              className="hidden sm:flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-slate-100 transition-colors"
            >
              <div className="grid size-7 place-items-center rounded-lg bg-blue-600/10 text-xs font-bold text-blue-600 dark:text-blue-400">
                {user?.name?.charAt(0)?.toUpperCase() || "?"}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-semibold text-slate-800">{user?.name}</div>
                <div className="text-[10.5px] text-slate-500">{ROLE_LABEL[user?.role] || user?.role}</div>
              </div>
            </Link>

            <Button
              variant="ghost"
              className="size-9 px-0 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl"
              onClick={signOut}
              aria-label="Đăng xuất"
              title="Đăng xuất"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>

        <div ref={mainScrollRef} className="flex-1 lg:overflow-y-auto print:overflow-visible">
          <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-7">
            <div key={location.pathname} className="page-enter">
              <ErrorBoundary key={location.pathname} name={current}>
                <Outlet />
              </ErrorBoundary>
            </div>
          </main>
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        navItems={visible}
        userRole={user?.role}
        theme={theme}
        onToggleTheme={toggleTheme}
        onClose={() => setPaletteOpen(false)}
      />
    </div>
  );
}
