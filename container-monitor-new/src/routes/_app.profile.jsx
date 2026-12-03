import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/profile/ProfilePage.jsx"), ["Admin", "Manager", "Driver"]);
export const Route = createFileRoute("/_app/profile")({
  head: () => ({ meta: [{ title: "Hồ sơ cá nhân — Container Monitor" }, { name: "description", content: "Xem thông tin tài khoản và quyền truy cập của bạn." }, { property: "og:title", content: "Hồ sơ cá nhân — Container Monitor" }, { property: "og:description", content: "Xem thông tin tài khoản và quyền truy cập của bạn." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
