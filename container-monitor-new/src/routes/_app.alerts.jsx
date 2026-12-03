import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/alerts/AlertsPage.jsx"), ["Admin", "Manager"]);
export const Route = createFileRoute("/_app/alerts")({
  head: () => ({ meta: [{ title: "Cảnh báo vận hành — Container Monitor" }, { name: "description", content: "Xem các sự kiện cần chú ý trong hệ thống." }, { property: "og:title", content: "Cảnh báo vận hành — Container Monitor" }, { property: "og:description", content: "Xem các sự kiện cần chú ý trong hệ thống." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
