import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/reports/ReportsPage.jsx"), ["Admin", "Manager"]);
export const Route = createFileRoute("/_app/reports")({
  head: () => ({ meta: [{ title: "Báo cáo vận hành — Container Monitor" }, { name: "description", content: "Tổng hợp dữ liệu và báo cáo hệ thống." }, { property: "og:title", content: "Báo cáo vận hành — Container Monitor" }, { property: "og:description", content: "Tổng hợp dữ liệu và báo cáo hệ thống." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
