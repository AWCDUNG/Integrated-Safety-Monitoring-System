import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/UnauthorizedPage.jsx"));
export const Route = createFileRoute("/unauthorized")({ head: () => ({ meta: [{ title: "Không có quyền truy cập — Container Monitor" }, { name: "description", content: "Tài khoản không có quyền truy cập trang này." }, { property: "og:title", content: "Không có quyền truy cập — Container Monitor" }, { property: "og:description", content: "Tài khoản không có quyền truy cập trang này." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Page });
