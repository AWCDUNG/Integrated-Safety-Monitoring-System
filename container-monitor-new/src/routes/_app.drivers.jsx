import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/drivers/DriversPage.jsx"), ["Admin", "Manager"]);
export const Route = createFileRoute("/_app/drivers")({
  head: () => ({ meta: [{ title: "Quản lý tài xế — Container Monitor" }, { name: "description", content: "Quản lý danh sách tài xế vận hành." }, { property: "og:title", content: "Quản lý tài xế — Container Monitor" }, { property: "og:description", content: "Quản lý danh sách tài xế vận hành." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
