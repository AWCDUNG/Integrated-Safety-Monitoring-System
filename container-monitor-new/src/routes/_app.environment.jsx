import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/environment/EnvironmentPage.jsx"), ["Admin", "Manager", "Driver"]);
export const Route = createFileRoute("/_app/environment")({
  head: () => ({ meta: [{ title: "Giám sát môi trường — Container Monitor" }, { name: "description", content: "Theo dõi nhiệt độ, độ ẩm và điểm sương container." }, { property: "og:title", content: "Giám sát môi trường — Container Monitor" }, { property: "og:description", content: "Theo dõi nhiệt độ, độ ẩm và điểm sương container." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
