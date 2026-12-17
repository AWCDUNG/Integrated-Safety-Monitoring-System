import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Bell, Boxes, ChevronLeft, ChevronRight, CloudSun, FileBarChart, Gauge, LocateFixed, LogOut, Menu, MessageCircle, Settings, ShieldCheck, Truck, UserRound, UsersRound, Vibrate, X, Flame, Calendar, Wrench, Sun, Moon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";
import useEscapeKey from "@/hooks/useEscapeKey";
import api from "@/services/api";
import Button from "@/components/ui/Button";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import ScreenState from "@/components/ui/ScreenState";

const ALL_ROLES = ["Admin", "Driver", "Guest"];
const ADMIN_ONLY = ["Admin"];

const ROLE_LABEL = {
  Admin: "Admin cao nhất",
  Driver: "Tài xế",
  Guest: "Khách (Chỉ xem)",
};

const items = [
  { to: "/dashboard", label: "Tổng quan", icon: Gauge, roles: ALL_ROLES },
  { to: "/profile", label: "Hồ sơ", icon: UserRound, roles: ALL_ROLES },
  { to: "/messages", label: "Tin nhắn", icon: MessageCircle, roles: ALL_ROLES },
  { group: "GIÁM SÁT", roles: ALL_ROLES },
  { to: "/environment", label: "Môi trường", icon: CloudSun, roles: ALL_ROLES },
  { to: "/gas-monitor", label: "Khí gas", icon: Flame, roles: ALL_ROLES },
  { to: "/security", label: "An ninh", icon: ShieldCheck, roles: ALL_ROLES },
  { to: "/motion", label: "Chuyển động", icon: Vibrate, roles: ALL_ROLES },
  { to: "/gps-tracking", label: "Theo dõi GPS", icon: LocateFixed, roles: ALL_ROLES },
  { group: "QUẢN TRỊ VẬN HÀNH", roles: ADMIN_ONLY },
  { to: "/alerts", label: "Cảnh báo", icon: Bell, roles: ADMIN_ONLY },
  { to: "/containers", label: "Container", icon: Boxes, roles: ADMIN_ONLY },
  { to: "/drivers", label: "Tài xế", icon: Truck, roles: ADMIN_ONLY },
  { to: "/reports", label: "Báo cáo", icon: FileBarChart, roles: ADMIN_ONLY },
  { to: "/schedule", label: "Lịch trình", icon: Calendar, roles: ADMIN_ONLY },
  { to: "/maintenance", label: "Bảo trì", icon: Wrench, roles: ADMIN_ONLY },
  { group: "HỆ THỐNG", roles: ADMIN_ONLY },
  { to: "/users", label: "Người dùng", icon: UsersRound, roles: ADMIN_ONLY },
  { to: "/settings", label: "Cài đặt", icon: Settings, roles: ALL_ROLES },
];

// Khớp /containers và /containers/abc, không khớp /containers-x
const matches = (path, to) => path === to || path.startsWith(`${to}/`);

export default function AppShell() {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => window.localStorage.getItem("sidebar-collapsed") === "true");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadMsg, setUnreadMsg] = useState(0);
  const [activeAlerts, setActiveAlerts] = useState(0);
  const [theme, setTheme] = useState(() => window.localStorage.getItem("theme") || "light");
  const { socket, connected } = useSocket();
  const mainScrollRef = useRef(null);

  useEscapeKey(mobileOpen, () => setMobileOpen(false));

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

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
    // newMessage và unreadUpdate đến gần như cùng lúc → gộp thành 1 request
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
  const toggle = () => setCollapsed((value) => {
    window.localStorage.setItem("sidebar-collapsed", String(!value));
    return !value;
  });
  const signOut = () => logout(); // guard ở trên tự chuyển về /login

  if (loading || !isAuthenticated || forbidden) {
    return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><ScreenState type="loading" title="Đang kiểm tra phiên đăng nhập" /></main>;
  }

  const nav = (
    <aside className={`flex h-full flex-col overflow-hidden border-r border-slate-800 bg-slate-900 text-slate-300 ${collapsed ? "lg:w-20" : "lg:w-64"}`}>
      <div className="flex h-18 shrink-0 items-center gap-3 border-b border-slate-800 px-4">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm"><Activity className="size-5" /></div>
        {!collapsed && <div className="min-w-0"><strong className="block truncate text-sm font-bold text-white tracking-tight">Container Monitor</strong><span className="text-xs text-slate-400">Trung tâm vận hành</span></div>}
        <Button variant="ghost" className="ml-auto size-10 px-0 lg:hidden text-slate-400 hover:text-white hover:bg-slate-800" onClick={() => setMobileOpen(false)} aria-label="Đóng menu"><X className="size-5" /></Button>
      </div>
      <nav className="flex-1 min-h-0 space-y-1 overflow-y-auto scrollbar-thin p-3" aria-label="Điều hướng chính">
        {visible.map((item, index) => item.group ? (!collapsed && <p key={`${item.group}-${index}`} className="px-3 pb-1 pt-5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">{item.group}</p>) : (
          <Link
            key={item.to}
            to={item.to}
            title={collapsed ? item.label : undefined}
            className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-400 transition-all hover:bg-slate-800 hover:text-white"
            activeProps={{ className: "!bg-blue-600 !text-white !font-semibold shadow-sm" }}
          >
            <div className="relative">
              <item.icon className="size-5 shrink-0" aria-hidden="true" />
              {item.to === "/messages" && unreadMsg > 0 && collapsed && (
                <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-blue-500 ring-2 ring-slate-900" />
              )}
              {item.to === "/alerts" && activeAlerts > 0 && collapsed && (
                <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-rose-500 ring-2 ring-slate-900" />
              )}
            </div>
            {!collapsed && (
              <>
                <span className="truncate">{item.label}</span>
                {item.to === "/messages" && unreadMsg > 0 && (
                  <span className="ml-auto rounded-full bg-blue-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unreadMsg > 9 ? "9+" : unreadMsg}
                  </span>
                )}
                {item.to === "/alerts" && activeAlerts > 0 && (
                  <span className="ml-auto rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {activeAlerts > 99 ? "99+" : activeAlerts}
                  </span>
                )}
              </>
            )}
          </Link>
        ))}
      </nav>
      <div className="border-t border-slate-800 p-3">
        {!collapsed && (
          <Link to="/profile" className="mb-2 flex items-center gap-3 rounded-lg p-2 hover:bg-slate-800 transition-colors">
            <div className="grid size-9 place-items-center rounded-lg bg-blue-600 font-bold text-white shadow-xs">
              {user?.name?.charAt(0)?.toUpperCase() || "?"}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">{user?.name}</div>
              <div className="text-xs text-slate-400">{ROLE_LABEL[user?.role] || user?.role}</div>
            </div>
          </Link>
        )}
        <div className="hidden lg:block">
          <button
            className="w-full flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            onClick={toggle}
            aria-label={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
          >
            {collapsed ? <ChevronRight className="size-4" /> : <><ChevronLeft className="size-4" /><span>Thu gọn</span></>}
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen lg:h-screen lg:overflow-hidden print:h-auto print:overflow-visible bg-slate-50 antialiased font-sans text-slate-900">
      <div className="hidden lg:block lg:h-full lg:shrink-0 no-print">{nav}</div>
      {mobileOpen && (
        <>
          <button className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden no-print" onClick={() => setMobileOpen(false)} aria-label="Đóng menu" />
          <div className="fixed inset-y-0 left-0 z-50 w-72 lg:hidden no-print">{nav}</div>
        </>
      )}
      <div className="min-w-0 flex-1 flex flex-col lg:h-full lg:overflow-hidden print:h-auto print:overflow-visible">
        <header className="no-print sticky top-0 lg:static shrink-0 z-30 flex h-18 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 shadow-2xs">
          <Button variant="ghost" className="size-10 px-0 lg:hidden text-slate-600" onClick={() => setMobileOpen(true)} aria-label="Mở menu"><Menu className="size-5" /></Button>
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-wider uppercase text-slate-400">TRUNG TÂM VẬN HÀNH</p>
            <h1 className="truncate text-lg font-bold text-slate-900 tracking-tight">{current}</h1>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div
              title={connected ? "Kết nối WebSocket real-time ổn định" : "Đang mất kết nối / thử kết nối lại real-time"}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                connected
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-700"
              }`}
            >
              <span className={`size-1.5 rounded-full ${connected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
              <span>{connected ? "Trực tuyến" : "Đang kết nối"}</span>
            </div>
            <Button
              variant="ghost"
              className="size-9 px-0 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              title={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            >
              {theme === "dark" ? <Sun className="size-4.5 text-amber-500" /> : <Moon className="size-4.5 text-slate-500" />}
            </Button>
            <div className="hidden text-right sm:block">
              <div className="text-sm font-semibold text-slate-800">{user?.name}</div>
              <div className="text-xs text-slate-500">{ROLE_LABEL[user?.role] || user?.role}</div>
            </div>
            <Button variant="ghost" className="size-9 px-0 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg" onClick={signOut} aria-label="Đăng xuất" title="Đăng xuất">
              <LogOut className="size-4.5" />
            </Button>
          </div>
        </header>
        <div ref={mainScrollRef} className="flex-1 lg:overflow-y-auto print:overflow-visible">
          <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8"><ErrorBoundary key={location.pathname} name={current}><Outlet /></ErrorBoundary></main>
        </div>
      </div>
    </div>
  );
}