import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/users/UsersPage.jsx"), ["Admin"]);
export const Route = createFileRoute("/_app/users")({
  head: () => ({ meta: [{ title: "Quản lý người dùng — Container Monitor" }, { name: "description", content: "Quản lý tài khoản và quyền hệ thống." }, { property: "og:title", content: "Quản lý người dùng — Container Monitor" }, { property: "og:description", content: "Quản lý tài khoản và quyền hệ thống." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Page,
});
