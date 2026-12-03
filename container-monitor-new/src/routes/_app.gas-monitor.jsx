import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/gas/GasMonitorPage.jsx"), ["Admin", "Manager", "Driver"]);
export const Route = createFileRoute("/_app/gas-monitor")({
  head: () => ({ meta: [{ title: "Giám sát khí gas — Container Monitor" }, { name: "description", content: "Theo dõi LPG, CO và cảnh báo khí nguy hiểm." }, { property: "og:title", content: "Giám sát khí gas — Container Monitor" }, { property: "og:description", content: "Theo dõi LPG, CO và cảnh báo khí nguy hiểm." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
