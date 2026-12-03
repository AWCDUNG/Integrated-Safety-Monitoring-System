import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/settings/SettingsPage.jsx"), ["Admin", "Manager", "Driver"]);
export const Route = createFileRoute("/_app/settings")({
  head: () => ({ meta: [{ title: "Cài đặt hệ thống — Container Monitor" }, { name: "description", content: "Cấu hình hoạt động của hệ thống giám sát." }, { property: "og:title", content: "Cài đặt hệ thống — Container Monitor" }, { property: "og:description", content: "Cấu hình hoạt động của hệ thống giám sát." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
