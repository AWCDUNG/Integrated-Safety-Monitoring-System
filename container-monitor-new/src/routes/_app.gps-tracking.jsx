import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
import { prefetchRouteData } from "@/lib/queryClient";
const Page = createRoutePage(() => import("@/pages/gps/GPSTrackingPage.jsx"), ["Admin", "Driver", "Guest"]);
export const Route = createFileRoute("/_app/gps-tracking")({
  loader: () => { prefetchRouteData("gps"); },
  head: () => ({ meta: [{ title: "Theo dõi GPS — Container Monitor" }, { name: "description", content: "Theo dõi vị trí và tốc độ container trên bản đồ." }, { property: "og:title", content: "Theo dõi GPS — Container Monitor" }, { property: "og:description", content: "Theo dõi vị trí và tốc độ container trên bản đồ." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
