import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/containers/ContainersPage.jsx"), ["Admin", "Manager"]);
export const Route = createFileRoute("/_app/containers")({
  head: () => ({ meta: [{ title: "Quản lý container — Container Monitor" }, { name: "description", content: "Theo dõi container và phân công tài xế." }, { property: "og:title", content: "Quản lý container — Container Monitor" }, { property: "og:description", content: "Theo dõi container và phân công tài xế." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
