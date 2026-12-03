import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/security/SecurityPage.jsx"), ["Admin", "Manager", "Driver"]);
export const Route = createFileRoute("/_app/security")({
  head: () => ({ meta: [{ title: "Giám sát an ninh — Container Monitor" }, { name: "description", content: "Theo dõi lửa, ánh sáng và trạng thái an toàn container." }, { property: "og:title", content: "Giám sát an ninh — Container Monitor" }, { property: "og:description", content: "Theo dõi lửa, ánh sáng và trạng thái an toàn container." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
