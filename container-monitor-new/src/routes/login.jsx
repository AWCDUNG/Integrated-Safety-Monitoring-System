import { createFileRoute } from "@tanstack/react-router";
import { createRoutePage } from "@/components/RoutePage";
const Page = createRoutePage(() => import("@/pages/auth/LoginPage.jsx"));
export const Route = createFileRoute("/login")({ head: () => ({ meta: [{ title: "Đăng nhập — Container Monitor" }, { name: "description", content: "Đăng nhập hệ thống giám sát container." }, { property: "og:title", content: "Đăng nhập — Container Monitor" }, { property: "og:description", content: "Đăng nhập hệ thống giám sát container." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Page });
