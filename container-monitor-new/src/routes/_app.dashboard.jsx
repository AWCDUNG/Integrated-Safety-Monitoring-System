import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
import { prefetchRouteData } from "@/lib/queryClient";
const Page = createRoutePage(() => import("@/pages/dashboard/DashboardPage.jsx"), ["Admin", "Driver", "Guest"]);
export const Route = createFileRoute("/_app/dashboard")({
  loader: () => { prefetchRouteData("dashboard"); },
  head: () => ({ meta: [{ title: "Tổng quan vận hành — Container Monitor" }, { name: "description", content: "Theo dõi trạng thái container, cảm biến và vị trí đội xe." }, { property: "og:title", content: "Tổng quan vận hành — Container Monitor" }, { property: "og:description", content: "Theo dõi trạng thái container, cảm biến và vị trí đội xe." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
