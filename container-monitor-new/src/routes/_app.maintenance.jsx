import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";

const Page = createRoutePage(() => import("@/pages/maintenance/MaintenancePage.jsx"), ["Admin", "Manager"]);

export const Route = createFileRoute("/_app/maintenance")({
  head: () => ({
    meta: [
      { title: "Bảo trì & Hiệu chuẩn — Container Monitor" },
      { name: "description", content: "Lịch bảo trì phương tiện và hiệu chuẩn cảm biến IoT." },
    ],
  }),
  component: Page,
});
