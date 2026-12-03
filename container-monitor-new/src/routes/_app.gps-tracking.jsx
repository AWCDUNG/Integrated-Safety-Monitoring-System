import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/gps/GPSTrackingPage.jsx"), ["Admin", "Manager", "Driver"]);
export const Route = createFileRoute("/_app/gps-tracking")({
  head: () => ({ meta: [{ title: "Theo dõi GPS — Container Monitor" }, { name: "description", content: "Theo dõi vị trí và tốc độ container trên bản đồ." }, { property: "og:title", content: "Theo dõi GPS — Container Monitor" }, { property: "og:description", content: "Theo dõi vị trí và tốc độ container trên bản đồ." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
