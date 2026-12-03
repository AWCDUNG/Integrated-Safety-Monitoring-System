import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";

const Page = createRoutePage(() => import("@/pages/schedule/SchedulePage.jsx"), ["Admin", "Manager", "Driver"]);

export const Route = createFileRoute("/_app/schedule")({
  head: () => ({
    meta: [
      { title: "Lịch trình vận chuyển — Container Monitor" },
      { name: "description", content: "Điều phối lịch trình và hàng hóa nguy hiểm theo container." },
    ],
  }),
  component: Page,
});
